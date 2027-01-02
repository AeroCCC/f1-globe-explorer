import { createConfiguredAiProviderClient, resolveAiProviderConfig } from '../clients/aiProviderClient.js'
import { query } from '../db/client.js'
import { ApiError } from '../http/apiResponse.js'
import { createAiInsightRepository } from '../repositories/aiInsightRepository.js'
import { createAiInsightRateLimitRepository } from '../repositories/aiInsightRateLimitRepository.js'
import { authorizeUncachedGeneration, isPublicGenerationEnabled } from './aiInsightAccess.js'
import { getCircuitCalendar, getCircuitDetail, getCircuitHistory } from './circuitService.js'

const insightFields = [
  'summary',
  'trackFeature',
  'carSetup',
  'tyreAndBrakeLoad',
  'overtakingAndRacePace',
  'driverRequirement',
  'strategyRisk',
  'dataConfidence',
  'dataNotes',
]
const dataConfidenceValues = ['高', '中', '低']
const defaultInsightType = 'track_engineering_v1'
const defaultMaxConcurrentGenerations = 1
const defaultMaxQueuedGenerations = 3

// 单飞锁与全局并发队列必须放在模块级：API handler 每次请求都会新建 service 实例。
const inflightGenerations = new Map()
const generationQueue = []
let activeGenerationCount = 0

export function resetAiGenerationControl() {
  inflightGenerations.clear()
  activeGenerationCount = 0

  while (generationQueue.length > 0) {
    const waiter = generationQueue.shift()
    if (waiter.timer != null) {
      clearTimeout(waiter.timer)
    }
    waiter.reject(new ApiError(503, 'AI_BUSY', '本地模型正忙，请稍后再试'))
  }
}

export function createAiInsightService({
  repository = createDefaultAiInsightRepository(),
  rateLimitRepository = createDefaultRateLimitRepository(),
  aiProviderClient,
  deepseekClient,
  insightType,
  timeoutMs,
  maxConcurrentGenerations = defaultMaxConcurrentGenerations,
  maxQueuedGenerations = defaultMaxQueuedGenerations,
  getCircuitDetail: getDetail = getCircuitDetail,
  getCircuitHistory: getHistory = getCircuitHistory,
  getCircuitCalendar: getCalendar = getCircuitCalendar,
} = {}) {
  // 保留 deepseekClient 注入名，确保现有单测无需改调用方式。
  const completionClient = aiProviderClient ?? deepseekClient ?? createDefaultAiProviderClient()

  return {
    async getInsight(circuitId) {
      const resolvedInsightType = resolveInsightType(insightType)
      const cached = await repository.getInsight(circuitId, resolvedInsightType)

      if (cached) {
        return createInsightResult(circuitId, normalizeCachedAiInsight(cached.content), {
          cached: true,
          modelName: cached.modelName,
          generatedAt: cached.createdAt,
          source: 'ai_insights',
        })
      }

      const detail = await getDetail(circuitId)
      const preview = createFallbackAiInsight(detail.data)
      return createInsightResult(circuitId, preview, {
        cached: false,
        modelName: '静态预览',
        generatedAt: '等待生成',
        source: 'static-preview',
      })
    },

    async generateInsight(circuitId, access = {}) {
      const resolvedInsightType = resolveInsightType(insightType)
      const cached = await repository.getInsight(circuitId, resolvedInsightType)

      if (cached) {
        return createInsightResult(circuitId, normalizeCachedAiInsight(cached.content), {
          cached: true,
          modelName: cached.modelName,
          generatedAt: cached.createdAt,
          source: 'ai_insights',
        })
      }

      // 缓存未命中后才做鉴权/限流，避免已缓存站点的旧客户端被误伤。
      await authorizeUncachedGeneration({
        requestToken: access.adminToken,
        clientIp: access.clientIp,
        rateLimitRepository,
      })

      // 第 1 层：同一 circuitId 的并发 POST 合并为同一个 Promise，避免重复推理。
      const resolvedTimeoutMs = resolveTimeoutMs(timeoutMs)
      // 进入生成流程即记录总截止时间，后续读库、排队和推理都消耗同一预算。
      const deadline = resolvedTimeoutMs == null ? null : Date.now() + resolvedTimeoutMs

      return runSingleflight(circuitId, () =>
        generateInsightUncached({
          circuitId,
          insightType: resolvedInsightType,
          repository,
          completionClient,
          deadline,
          maxConcurrentGenerations,
          maxQueuedGenerations,
          getDetail,
          getHistory,
          getCalendar,
        }),
      )
    },
  }
}

async function generateInsightUncached({
  circuitId,
  insightType,
  repository,
  completionClient,
  deadline,
  maxConcurrentGenerations,
  maxQueuedGenerations,
  getDetail,
  getHistory,
  getCalendar,
}) {
  const cached = await repository.getInsight(circuitId, insightType)

  if (cached) {
    return createInsightResult(circuitId, normalizeCachedAiInsight(cached.content), {
      cached: true,
      modelName: cached.modelName,
      generatedAt: cached.createdAt,
      source: 'ai_insights',
    })
  }

  if (!completionClient) {
    throw new ApiError(503, 'DEEPSEEK_NOT_CONFIGURED', 'DeepSeek API key 未配置')
  }

  // 第 2 层：全局同时只跑 1 路推理；排队等待也消耗总截止时间，避免无限挂起。
  await acquireGenerationSlot({
    timeoutMs: remainingTimeoutMs(deadline),
    maxConcurrentGenerations,
    maxQueuedGenerations,
  })

  try {
    const [detail, history, calendar] = await Promise.all([getDetail(circuitId), getHistory(circuitId), getCalendar(circuitId)])
    // 读库完成后按总截止时间重算剩余超时；若已无剩余时间则直接失败，不再发起模型推理。
    const remainingAfterReadMs = remainingTimeoutMs(deadline)
    if (remainingAfterReadMs != null && remainingAfterReadMs <= 0) {
      throw new ApiError(504, 'AI_TIMEOUT', 'AI 推理超时，请稍后重试')
    }

    const messages = buildAiInsightPrompt({
      circuit: detail.data,
      history: history.data,
      calendar: calendar.data,
    })

    let completion

    try {
      completion = await withTimeout(
        Promise.resolve(
          completionClient.createJsonCompletion(
            messages,
            remainingAfterReadMs == null ? {} : { timeoutMs: remainingAfterReadMs },
          ),
        ),
        remainingAfterReadMs,
        new ApiError(504, 'AI_TIMEOUT', 'AI 推理超时，请稍后重试'),
      )
    } catch (error) {
      // 超时或本地服务不可用时只抛错，绝不写入缓存。
      throw mapGenerationError(error)
    }

    const insight = parseAndValidateAiInsight(completion.content)
    const cachedRecord = await repository.upsertInsight({
      circuitId,
      insightType,
      content: insight,
      modelName: completion.modelName,
    })

    return createInsightResult(circuitId, insight, {
      cached: false,
      modelName: cachedRecord?.modelName ?? completion.modelName,
      generatedAt: cachedRecord?.createdAt ?? new Date().toISOString(),
      source: resolveGenerationSource(),
    })
  } finally {
    releaseGenerationSlot()
  }
}

function runSingleflight(circuitId, task) {
  const existing = inflightGenerations.get(circuitId)
  if (existing) {
    return existing
  }

  const pending = Promise.resolve()
    .then(task)
    .finally(() => {
      // 无论成功或失败都必须释放单飞锁，否则后续请求会一直挂起。
      inflightGenerations.delete(circuitId)
    })

  inflightGenerations.set(circuitId, pending)
  return pending
}

function acquireGenerationSlot({ timeoutMs, maxConcurrentGenerations, maxQueuedGenerations }) {
  if (timeoutMs != null && timeoutMs <= 0) {
    throw new ApiError(504, 'AI_TIMEOUT', 'AI 推理超时，请稍后重试')
  }

  if (activeGenerationCount < maxConcurrentGenerations) {
    activeGenerationCount += 1
    return Promise.resolve()
  }

  if (generationQueue.length >= maxQueuedGenerations) {
    throw new ApiError(503, 'AI_BUSY', '本地模型正忙，请稍后再试')
  }

  return new Promise((resolve, reject) => {
    const waiter = {
      resolve: () => {
        activeGenerationCount += 1
        resolve()
      },
      reject,
      timer:
        timeoutMs == null
          ? null
          : setTimeout(() => {
              const index = generationQueue.indexOf(waiter)
              if (index >= 0) {
                generationQueue.splice(index, 1)
              }
              reject(new ApiError(504, 'AI_TIMEOUT', 'AI 推理超时，请稍后重试'))
            }, timeoutMs),
    }

    generationQueue.push(waiter)
  })
}

function releaseGenerationSlot() {
  activeGenerationCount = Math.max(0, activeGenerationCount - 1)
  const nextWaiter = generationQueue.shift()

  if (!nextWaiter) {
    return
  }

  if (nextWaiter.timer != null) {
    clearTimeout(nextWaiter.timer)
  }
  nextWaiter.resolve()
}

function remainingTimeoutMs(deadline) {
  if (deadline == null) {
    return null
  }

  return deadline - Date.now()
}

function withTimeout(promise, timeoutMs, timeoutError) {
  if (timeoutMs == null) {
    return promise
  }

  let timer

  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(timeoutError)
    }, timeoutMs)
  })

  return Promise.race([promise, timeoutPromise]).finally(() => {
    clearTimeout(timer)
  })
}

function mapGenerationError(error) {
  if (error instanceof ApiError) {
    return error
  }

  if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
    return new ApiError(504, 'AI_TIMEOUT', 'AI 推理超时，请稍后重试')
  }

  if (resolveAiProviderConfig().provider === 'openai-compatible') {
    return new ApiError(503, 'AI_UNAVAILABLE', '本地模型服务不可用，请稍后重试')
  }

  return error
}

function resolveInsightType(override) {
  if (typeof override === 'string' && override.trim()) {
    return override.trim()
  }

  const fromEnv = process.env.AI_INSIGHT_TYPE
  if (typeof fromEnv === 'string' && fromEnv.trim()) {
    return fromEnv.trim()
  }

  return defaultInsightType
}

function resolveTimeoutMs(override) {
  const parsedOverride = Number(override)
  if (Number.isFinite(parsedOverride) && parsedOverride > 0) {
    return parsedOverride
  }

  // 与 Provider 客户端共用同一套默认超时规则：DeepSeek 默认不限时，本地模型默认 120s。
  return resolveAiProviderConfig().timeoutMs
}

function resolveGenerationSource() {
  return resolveAiProviderConfig().provider === 'openai-compatible' ? 'local-ai' : 'deepseek'
}

function createDefaultAiInsightRepository() {
  if (process.env.NODE_ENV === 'test') {
    return {
      getInsight: async () => null,
      upsertInsight: async (record) => ({
        ...record,
        insightType: record.insightType ?? resolveInsightType(),
        createdAt: new Date().toISOString(),
      }),
    }
  }

  return createAiInsightRepository(query)
}

function createDefaultRateLimitRepository() {
  if (process.env.NODE_ENV === 'test') {
    return {
      consume: async () => {
        throw new Error('rate limit repository is not configured in tests')
      },
    }
  }

  return createAiInsightRateLimitRepository(query)
}

function createDefaultAiProviderClient() {
  if (process.env.NODE_ENV === 'test') {
    return null
  }

  return createConfiguredAiProviderClient()
}

export function buildAiInsightPrompt({ circuit, history, calendar }) {
  return [
    {
      role: 'system',
      content:
        '你是 Formula 1 赛道工程分析助手。必须输出合法 JSON，不要输出 Markdown。输出语言必须为中文。不要编造输入数据中不存在的具体冠军、年份、纪录、赛历日期或天气结论。必须区分事实、历史数据和基于赛道属性的工程推断。如果历史数据为空，必须降低 dataConfidence。不要使用夸张营销语言。',
    },
    {
      role: 'user',
      content: JSON.stringify(
        {
          task: '生成中文 F1 赛道工程分析 json',
          outputSchema: {
            summary: '整体工程判断，80 字以内',
            trackFeature: '赛道结构特点，100 字以内',
            carSetup: '赛车调校重点，100 字以内',
            tyreAndBrakeLoad: '轮胎与刹车负荷，100 字以内',
            overtakingAndRacePace: '超车难度与比赛节奏，100 字以内',
            driverRequirement: '车手要求，100 字以内',
            strategyRisk: '进站、安全车、天气或赛道位置风险，100 字以内',
            dataConfidence: '只能输出 高 / 中 / 低',
            dataNotes: '说明哪些判断来自真实数据，哪些是基于赛道属性的推断',
          },
          circuit,
          history,
          calendar,
        },
        null,
        2,
      ),
    },
  ]
}

export function parseAndValidateAiInsight(content) {
  let parsed

  try {
    parsed = JSON.parse(content)
  } catch {
    throw new ApiError(502, 'DEEPSEEK_INVALID_JSON', 'DeepSeek 返回的 JSON 无法解析')
  }

  for (const field of insightFields) {
    if (typeof parsed[field] !== 'string' || parsed[field].trim().length === 0) {
      throw new ApiError(502, 'DEEPSEEK_INVALID_SCHEMA', `DeepSeek 返回缺少字段：${field}`)
    }
  }

  if (!dataConfidenceValues.includes(parsed.dataConfidence.trim())) {
    throw new ApiError(502, 'DEEPSEEK_INVALID_SCHEMA', 'DeepSeek 返回的 dataConfidence 必须是 高 / 中 / 低')
  }

  return Object.fromEntries(insightFields.map((field) => [field, parsed[field].trim()]))
}

function normalizeCachedAiInsight(insight = {}) {
  return Object.fromEntries(insightFields.map((field) => [field, normalizeCachedAiInsightField(insight, field)]))
}

function normalizeCachedAiInsightField(insight, field) {
  if (typeof insight[field] === 'string' && insight[field].trim()) {
    return insight[field].trim()
  }

  const legacyFallbacks = {
    tyreAndBrakeLoad: insight.carSetup,
    overtakingAndRacePace: insight.strategyImpact,
    strategyRisk: insight.strategyImpact,
    dataConfidence: '低',
    dataNotes: '该缓存来自旧版 AI 解读结构，缺少新版工程分析字段；请重新生成以获得完整数据说明。',
  }

  const fallback = legacyFallbacks[field]
  if (typeof fallback === 'string' && fallback.trim()) {
    return fallback.trim()
  }

  return '旧缓存缺少该工程分析字段，请重新生成。'
}

function createInsightResult(circuitId, insight, { cached, modelName, generatedAt, source }) {
  return {
    data: {
      circuitId,
      status: 'ready',
      cached,
      modelName,
      generatedAt,
      insight,
    },
    meta: {
      source,
      generationAvailable: cached ? false : isPublicGenerationEnabled(),
    },
  }
}

function createFallbackAiInsight(circuit) {
  // GET 未命中缓存时只返回静态预览；公网默认不引导用户触发生成。
  return {
    summary: `${circuit.displayName}是一条${circuit.trackTypeLabel}，当前展示基于静态赛道资料的基础预览。`,
    trackFeature: circuit.overview,
    carSetup: '工程解读准备中。完整调校分析将在缓存就绪后展示。',
    tyreAndBrakeLoad: '当前为基础预览。完整的轮胎与刹车负荷分析会在工程解读就绪后给出。',
    overtakingAndRacePace: '当前为基础预览。完整的超车难度与比赛节奏分析会在工程解读就绪后给出。',
    driverRequirement: '当前为基础预览。完整的车手要求分析会在工程解读就绪后给出。',
    strategyRisk: '当前为基础预览。完整的策略风险分析会在工程解读就绪后给出。',
    dataConfidence: '低',
    dataNotes: '当前为静态预览，主要来自赛道基础字段和本地种子数据。工程解读准备中，稍后回来查看。',
  }
}
