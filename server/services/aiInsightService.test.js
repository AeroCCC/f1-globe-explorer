import { afterEach, describe, expect, it, vi } from 'vitest'
import { circuitSeed } from '../../src/features/circuits/circuitSeed'
import { ApiError } from '../http/apiResponse'
import {
  buildAiInsightPrompt,
  createAiInsightService,
  parseAndValidateAiInsight,
  resetAiGenerationControl,
} from './aiInsightService'

const marinaBay = circuitSeed.find((circuit) => circuit.circuitId === 'marina_bay')

const validInsight = {
  summary: '滨海湾是一条低速街道赛道，比赛节奏受安全车和赛道位置影响明显。',
  trackFeature: '赛道弯道密集且贴墙行驶，低速牵引和重刹区域连续出现。',
  carSetup: '赛车需要机械抓地力、刹车稳定性和冷却效率之间取得平衡。',
  tyreAndBrakeLoad: '低速重刹和高温环境会提高刹车冷却压力，后胎牵引管理很关键。',
  overtakingAndRacePace: '超车窗口有限，长距离节奏更依赖赛道位置和安全车时机。',
  driverRequirement: '车手必须保持专注，控制贴墙距离，并在长距离比赛中管理体能。',
  strategyRisk: '进站窗口和安全车时机会显著改变排名，赛道位置价值很高。',
  dataConfidence: '高',
  dataNotes: '冠军和安全车判断来自输入历史数据，调校判断基于赛道属性推断。',
}

describe('AI insight service', () => {
  it('validates required Chinese insight fields from JSON content', () => {
    expect(parseAndValidateAiInsight(JSON.stringify(validInsight))).toEqual(validInsight)
    expect(() => parseAndValidateAiInsight('not json')).toThrow('DeepSeek 返回的 JSON 无法解析')
    expect(() => parseAndValidateAiInsight(JSON.stringify({ ...validInsight, summary: '' }))).toThrow(
      'DeepSeek 返回缺少字段：summary',
    )
    expect(() => parseAndValidateAiInsight(JSON.stringify({ ...validInsight, dataConfidence: '' }))).toThrow(
      'DeepSeek 返回缺少字段：dataConfidence',
    )
    expect(() => parseAndValidateAiInsight(JSON.stringify({ ...validInsight, dataConfidence: '很高' }))).toThrow(
      'DeepSeek 返回的 dataConfidence 必须是 高 / 中 / 低',
    )
  })

  it('builds a prompt that includes only known circuit, history, and calendar facts', () => {
    const messages = buildAiInsightPrompt({
      circuit: marinaBay,
      history: {
        recentWinners: [['2025', '乔治·拉塞尔', '梅赛德斯']],
        records: [['安全车出动', '近年概率高']],
      },
      calendar: {
        season: 2026,
        raceName: '新加坡大奖赛',
        raceDate: '2026-10-11',
      },
    })

    expect(messages[0].role).toBe('system')
    expect(messages[0].content).toContain('必须输出合法 JSON')
    expect(messages[0].content).toContain('不要编造')
    expect(messages[0].content).toContain('如果历史数据为空，必须降低 dataConfidence')
    expect(messages[1].content).toContain('滨海湾街道赛道')
    expect(messages[1].content).toContain('乔治·拉塞尔')
    expect(messages[1].content).toContain('2026-10-11')
    expect(messages[1].content).toContain('tyreAndBrakeLoad')
    expect(messages[1].content).toContain('strategyRisk')
  })

  it('returns cached insight before calling DeepSeek', async () => {
    const repository = {
      getInsight: vi.fn(async () => ({
        circuitId: 'marina_bay',
        insightType: 'track_engineering_v1',
        content: validInsight,
        modelName: 'deepseek-v4-flash',
        createdAt: '2026-05-30T00:00:00.000Z',
      })),
      upsertInsight: vi.fn(),
    }
    const deepseekClient = { createJsonCompletion: vi.fn() }
    const service = createAiInsightService({
      repository,
      deepseekClient,
      getCircuitDetail: async () => ({ data: marinaBay }),
      getCircuitHistory: async () => ({ data: { recentWinners: [] } }),
      getCircuitCalendar: async () => ({ data: { season: 2026 } }),
    })

    const result = await service.generateInsight('marina_bay')

    expect(result.data.cached).toBe(true)
    expect(result.data.insight.summary).toContain('滨海湾')
    expect(deepseekClient.createJsonCompletion).not.toHaveBeenCalled()
  })

  it('returns cached GET insight with generationAvailable false', async () => {
    const service = createAiInsightService({
      repository: {
        getInsight: async () => ({
          circuitId: 'marina_bay',
          insightType: 'track_engineering_v1',
          content: validInsight,
          modelName: 'deepseek-v4-flash',
          createdAt: '2026-05-30T00:00:00.000Z',
        }),
      },
      deepseekClient: { createJsonCompletion: vi.fn() },
      getCircuitDetail: async () => ({ data: marinaBay }),
      getCircuitHistory: async () => ({ data: { recentWinners: [] } }),
      getCircuitCalendar: async () => ({ data: { season: 2026 } }),
    })

    const result = await service.getInsight('marina_bay')
    expect(result.data.cached).toBe(true)
    expect(result.meta.generationAvailable).toBe(false)
  })

  it('returns a static preview that describes on-demand generation instead of unfinished AI copy', async () => {
    const monaco = circuitSeed.find((circuit) => circuit.circuitId === 'monaco')
    const service = createAiInsightService({
      repository: { getInsight: async () => null },
      deepseekClient: { createJsonCompletion: vi.fn() },
      getCircuitDetail: async () => ({ data: monaco }),
      getCircuitHistory: async () => ({ data: { recentWinners: [] } }),
      getCircuitCalendar: async () => ({ data: { season: 2026 } }),
    })

    const result = await service.getInsight('monaco')
    const previewText = Object.values(result.data.insight).join('\n')

    expect(result.data).toMatchObject({
      cached: false,
      modelName: '静态预览',
      generatedAt: '等待生成',
    })
    expect(result.meta.source).toBe('static-preview')
    expect(result.meta.generationAvailable).toBe(false)
    expect(previewText).toContain('静态赛道资料')
    expect(previewText).toContain('工程解读准备中')
    expect(previewText).not.toContain('点击「生成 AI 解读」')
    expect(previewText).not.toContain('正式 AI 模块接入后')
    expect(previewText).not.toContain('接入后进一步细化')
    expect(previewText).not.toContain('等待后端接入')
  })

  it('returns cached insight on POST without requiring an admin token or calling the model', async () => {
    const repository = {
      getInsight: vi.fn(async () => ({
        circuitId: 'marina_bay',
        insightType: 'track_engineering_v1',
        content: validInsight,
        modelName: 'deepseek-v4-flash',
        createdAt: '2026-05-30T00:00:00.000Z',
      })),
      upsertInsight: vi.fn(),
    }
    const deepseekClient = { createJsonCompletion: vi.fn() }
    const service = createAiInsightService({
      repository,
      deepseekClient,
      getCircuitDetail: async () => ({ data: marinaBay }),
      getCircuitHistory: async () => ({ data: { recentWinners: [] } }),
      getCircuitCalendar: async () => ({ data: { season: 2026 } }),
    })

    const result = await service.generateInsight('marina_bay')

    expect(result.data.cached).toBe(true)
    expect(result.meta.generationAvailable).toBe(false)
    expect(deepseekClient.createJsonCompletion).not.toHaveBeenCalled()
  })

  it('rejects uncached generation without a token when public generation is closed', async () => {
    process.env.AI_INSIGHT_ADMIN_TOKEN = 'test-admin-token-value'
    const client = { createJsonCompletion: vi.fn() }
    const { service, repository } = createServiceWithClient(client)

    try {
      await expect(service.generateInsight('marina_bay')).rejects.toMatchObject({
        statusCode: 403,
        code: 'AI_GENERATION_DISABLED',
      })
      expect(client.createJsonCompletion).not.toHaveBeenCalled()
      expect(repository.upsertInsight).not.toHaveBeenCalled()
    } finally {
      delete process.env.AI_INSIGHT_ADMIN_TOKEN
    }
  })

  it('rejects uncached generation with a wrong admin token', async () => {
    process.env.AI_INSIGHT_ADMIN_TOKEN = 'test-admin-token-value'
    const client = { createJsonCompletion: vi.fn() }
    const { service } = createServiceWithClient(client)

    try {
      await expect(service.generateInsight('marina_bay', { adminToken: 'wrong-token' })).rejects.toMatchObject({
        statusCode: 401,
        code: 'AI_ADMIN_TOKEN_INVALID',
      })
      expect(client.createJsonCompletion).not.toHaveBeenCalled()
    } finally {
      delete process.env.AI_INSIGHT_ADMIN_TOKEN
    }
  })

  it('generates after a matching admin token is provided', async () => {
    const client = {
      createJsonCompletion: vi.fn(async () => ({
        content: JSON.stringify(validInsight),
        modelName: 'deepseek-v4-flash',
      })),
    }
    const { service } = createServiceWithClient(client)

    const result = await generateWithAdminToken(service, 'marina_bay')

    expect(result.data.cached).toBe(false)
    expect(client.createJsonCompletion).toHaveBeenCalledTimes(1)
  })

  it('fails closed with 503 when public generation is enabled but the rate-limit store throws', async () => {
    process.env.AI_INSIGHT_PUBLIC_GENERATE = 'true'
    process.env.AI_INSIGHT_RATE_SALT = 'rate-salt'
    const client = { createJsonCompletion: vi.fn() }
    const { service } = createServiceWithClient(client, {
      rateLimitRepository: {
        consume: vi.fn(async () => {
          throw new Error('neon unavailable')
        }),
      },
    })

    try {
      await expect(service.generateInsight('marina_bay', { clientIp: '203.0.113.10' })).rejects.toMatchObject({
        statusCode: 503,
        code: 'AI_RATE_LIMIT_UNAVAILABLE',
      })
      expect(client.createJsonCompletion).not.toHaveBeenCalled()
    } finally {
      delete process.env.AI_INSIGHT_PUBLIC_GENERATE
      delete process.env.AI_INSIGHT_RATE_SALT
    }
  })

  it('rejects uncached generation when no admin token is configured', async () => {
    const originalToken = process.env.AI_INSIGHT_ADMIN_TOKEN
    delete process.env.AI_INSIGHT_ADMIN_TOKEN
    const { service, repository } = createServiceWithClient()

    try {
      await expect(service.generateInsight('marina_bay')).rejects.toMatchObject({
        statusCode: 403,
        code: 'AI_GENERATION_DISABLED',
      })
      expect(repository.upsertInsight).not.toHaveBeenCalled()
    } finally {
      restoreEnv('AI_INSIGHT_ADMIN_TOKEN', originalToken)
    }
  })

  it('generates, validates, and caches a new insight when cache is empty', async () => {
    const repository = {
      getInsight: vi.fn(async () => null),
      upsertInsight: vi.fn(async (record) => record),
    }
    const deepseekClient = {
      createJsonCompletion: vi.fn(async () => ({
        content: JSON.stringify(validInsight),
        modelName: 'deepseek-v4-flash',
      })),
    }
    const service = createAiInsightService({
      repository,
      deepseekClient,
      getCircuitDetail: async () => ({ data: marinaBay }),
      getCircuitHistory: async () => ({ data: { recentWinners: [] } }),
      getCircuitCalendar: async () => ({ data: { season: 2026 } }),
    })

    const result = await generateWithAdminToken(service, 'marina_bay')

    expect(result.data.cached).toBe(false)
    expect(repository.upsertInsight).toHaveBeenCalledWith(
      expect.objectContaining({
        circuitId: 'marina_bay',
        insightType: 'track_engineering_v1',
        content: validInsight,
        modelName: 'deepseek-v4-flash',
      }),
    )
  })

  it('normalizes legacy cached insight content without crashing the response', async () => {
    const repository = {
      getInsight: vi.fn(async () => ({
        circuitId: 'marina_bay',
        insightType: 'track_engineering_v1',
        content: {
          summary: '旧总结',
          trackFeature: '旧特点',
          carSetup: '旧调校',
          driverRequirement: '旧车手',
          strategyImpact: '旧策略',
        },
        modelName: 'deepseek-v4-flash',
        createdAt: '2026-05-30T00:00:00.000Z',
      })),
    }
    const service = createAiInsightService({
      repository,
      deepseekClient: { createJsonCompletion: vi.fn() },
      getCircuitDetail: async () => ({ data: marinaBay }),
      getCircuitHistory: async () => ({ data: { recentWinners: [] } }),
      getCircuitCalendar: async () => ({ data: { season: 2026 } }),
    })

    const result = await service.getInsight('marina_bay')

    expect(result.data.insight).toMatchObject({
      summary: '旧总结',
      strategyRisk: '旧策略',
      dataConfidence: '低',
      dataNotes: expect.stringContaining('旧版 AI 解读结构'),
    })
  })

  it('returns a clear service error when DeepSeek is not configured', async () => {
    const service = createAiInsightService({
      repository: { getInsight: async () => null },
      deepseekClient: null,
      getCircuitDetail: async () => ({ data: marinaBay }),
      getCircuitHistory: async () => ({ data: {} }),
      getCircuitCalendar: async () => ({ data: {} }),
    })

    await expect(generateWithAdminToken(service, 'marina_bay')).rejects.toMatchObject(
      new ApiError(503, 'DEEPSEEK_NOT_CONFIGURED', 'DeepSeek API key 未配置'),
    )
  })
})

describe('AI insight generation control', () => {
  const originalInsightType = process.env.AI_INSIGHT_TYPE
  const originalTimeout = process.env.AI_TIMEOUT_MS
  const originalProvider = process.env.AI_PROVIDER
  const originalAdminToken = process.env.AI_INSIGHT_ADMIN_TOKEN

  afterEach(() => {
    resetAiGenerationControl()
    restoreEnv('AI_INSIGHT_TYPE', originalInsightType)
    restoreEnv('AI_TIMEOUT_MS', originalTimeout)
    restoreEnv('AI_PROVIDER', originalProvider)
    restoreEnv('AI_INSIGHT_ADMIN_TOKEN', originalAdminToken)
  })

  it('defaults to track_engineering_v1 when AI_INSIGHT_TYPE is unset', async () => {
    delete process.env.AI_INSIGHT_TYPE
    const { service, repository } = createServiceWithClient()

    await generateWithAdminToken(service, 'marina_bay')

    expect(repository.getInsight).toHaveBeenCalledWith('marina_bay', 'track_engineering_v1')
    expect(repository.upsertInsight).toHaveBeenCalledWith(
      expect.objectContaining({ insightType: 'track_engineering_v1' }),
    )
  })

  it('writes a separate cache type when AI_INSIGHT_TYPE is switched', async () => {
    process.env.AI_INSIGHT_TYPE = 'track_engineering_v2_local'
    const store = new Map()
    const repository = {
      getInsight: vi.fn(async (circuitId, insightType) => store.get(`${circuitId}:${insightType}`) ?? null),
      upsertInsight: vi.fn(async (record) => {
        store.set(`${record.circuitId}:${record.insightType}`, {
          ...record,
          createdAt: '2026-12-27T00:00:00.000Z',
        })
        return record
      }),
    }
    const localClient = {
      createJsonCompletion: vi.fn(async () => ({
        content: JSON.stringify({ ...validInsight, summary: '本地模型总结' }),
        modelName: 'f1-track-insight',
      })),
    }
    const deepseekClient = {
      createJsonCompletion: vi.fn(async () => ({
        content: JSON.stringify(validInsight),
        modelName: 'deepseek-v4-flash',
      })),
    }

    store.set('marina_bay:track_engineering_v1', {
      circuitId: 'marina_bay',
      insightType: 'track_engineering_v1',
      content: validInsight,
      modelName: 'deepseek-v4-flash',
      createdAt: '2026-05-30T00:00:00.000Z',
    })

    const localService = createAiInsightService({
      repository,
      aiProviderClient: localClient,
      getCircuitDetail: async () => ({ data: marinaBay }),
      getCircuitHistory: async () => ({ data: { recentWinners: [] } }),
      getCircuitCalendar: async () => ({ data: { season: 2026 } }),
    })

    const generated = await generateWithAdminToken(localService, 'marina_bay')
    expect(generated.data.insight.summary).toBe('本地模型总结')
    expect(repository.upsertInsight).toHaveBeenCalledWith(
      expect.objectContaining({ insightType: 'track_engineering_v2_local' }),
    )
    expect(store.get('marina_bay:track_engineering_v1').content.summary).toBe(validInsight.summary)

    process.env.AI_INSIGHT_TYPE = 'track_engineering_v1'
    const deepseekService = createAiInsightService({
      repository,
      deepseekClient,
      getCircuitDetail: async () => ({ data: marinaBay }),
      getCircuitHistory: async () => ({ data: { recentWinners: [] } }),
      getCircuitCalendar: async () => ({ data: { season: 2026 } }),
    })
    const cached = await deepseekService.generateInsight('marina_bay')
    expect(cached.data.cached).toBe(true)
    expect(cached.data.modelName).toBe('deepseek-v4-flash')
    expect(deepseekClient.createJsonCompletion).not.toHaveBeenCalled()
  })

  it('coalesces concurrent posts for the same circuit into one generation and releases the lock', async () => {
    let resolveCompletion
    const client = {
      createJsonCompletion: vi.fn(
        () =>
          new Promise((resolve) => {
            resolveCompletion = () =>
              resolve({
                content: JSON.stringify(validInsight),
                modelName: 'deepseek-v4-flash',
              })
          }),
      ),
    }
    const { service } = createServiceWithClient(client)

    const first = generateWithAdminToken(service, 'marina_bay')
    const second = generateWithAdminToken(service, 'marina_bay')
    await vi.waitFor(() => expect(client.createJsonCompletion).toHaveBeenCalledTimes(1))
    resolveCompletion()

    const [firstResult, secondResult] = await Promise.all([first, second])
    expect(firstResult.data.insight.summary).toBe(validInsight.summary)
    expect(secondResult.data.insight.summary).toBe(validInsight.summary)
    expect(client.createJsonCompletion).toHaveBeenCalledTimes(1)

    client.createJsonCompletion.mockImplementation(async () => ({
      content: JSON.stringify(validInsight),
      modelName: 'deepseek-v4-flash',
    }))
    await generateWithAdminToken(service, 'marina_bay')
    expect(client.createJsonCompletion).toHaveBeenCalledTimes(2)
  })

  it('releases the singleflight lock after a failed generation', async () => {
    const client = {
      createJsonCompletion: vi
        .fn()
        .mockRejectedValueOnce(new Error('temporary failure'))
        .mockResolvedValueOnce({
          content: JSON.stringify(validInsight),
          modelName: 'deepseek-v4-flash',
        }),
    }
    const { service } = createServiceWithClient(client)

    await expect(generateWithAdminToken(service, 'marina_bay')).rejects.toThrow('temporary failure')
    await expect(generateWithAdminToken(service, 'marina_bay')).resolves.toMatchObject({
      data: { insight: { summary: validInsight.summary } },
    })
    expect(client.createJsonCompletion).toHaveBeenCalledTimes(2)
  })

  it('runs only one generation at a time, queues the rest, and returns AI_BUSY when the queue is full', async () => {
    const pendingResolvers = []
    const client = {
      createJsonCompletion: vi.fn(
        () =>
          new Promise((resolve) => {
            pendingResolvers.push(() =>
              resolve({
                content: JSON.stringify(validInsight),
                modelName: 'deepseek-v4-flash',
              }),
            )
          }),
      ),
    }
    const { service } = createServiceWithClient(client, {
      maxConcurrentGenerations: 1,
      maxQueuedGenerations: 3,
    })
    const circuitIds = ['marina_bay', 'monaco', 'monza', 'suzuka', 'spa']

    const first = generateWithAdminToken(service, circuitIds[0])
    await vi.waitFor(() => expect(client.createJsonCompletion).toHaveBeenCalledTimes(1))

    const queued = circuitIds.slice(1, 4).map((circuitId) => generateWithAdminToken(service, circuitId))
    await vi.waitFor(() => expect(client.createJsonCompletion).toHaveBeenCalledTimes(1))
    await Promise.resolve()
    await Promise.resolve()

    await expect(generateWithAdminToken(service, circuitIds[4])).rejects.toMatchObject(
      new ApiError(503, 'AI_BUSY', '本地模型正忙，请稍后再试'),
    )

    pendingResolvers[0]()
    await vi.waitFor(() => expect(client.createJsonCompletion).toHaveBeenCalledTimes(2))
    pendingResolvers[1]()
    await vi.waitFor(() => expect(client.createJsonCompletion).toHaveBeenCalledTimes(3))
    pendingResolvers[2]()
    await vi.waitFor(() => expect(client.createJsonCompletion).toHaveBeenCalledTimes(4))
    pendingResolvers[3]()

    await Promise.all([first, ...queued])
    expect(client.createJsonCompletion).toHaveBeenCalledTimes(4)
  })

  it('returns AI_TIMEOUT and does not write cache when generation exceeds the timeout', async () => {
    const { service, repository } = createServiceWithClient(
      {
        createJsonCompletion: vi.fn(() => new Promise(() => {})),
      },
      { timeoutMs: 20 },
    )

    await expect(generateWithAdminToken(service, 'marina_bay')).rejects.toMatchObject(
      new ApiError(504, 'AI_TIMEOUT', 'AI 推理超时，请稍后重试'),
    )
    expect(repository.upsertInsight).not.toHaveBeenCalled()
  })

  it('recomputes remaining timeout after circuit reads and skips model inference when the deadline has passed', async () => {
    const client = {
      createJsonCompletion: vi.fn(async () => ({
        content: JSON.stringify(validInsight),
        modelName: 'deepseek-v4-flash',
      })),
    }
    const { service, repository } = createServiceWithClient(client, {
      timeoutMs: 30,
      getCircuitDetail: async () => {
        await new Promise((resolve) => setTimeout(resolve, 40))
        return { data: marinaBay }
      },
    })

    await expect(generateWithAdminToken(service, 'marina_bay')).rejects.toMatchObject(
      new ApiError(504, 'AI_TIMEOUT', 'AI 推理超时，请稍后重试'),
    )
    expect(client.createJsonCompletion).not.toHaveBeenCalled()
    expect(repository.upsertInsight).not.toHaveBeenCalled()
  })

  it('returns AI_UNAVAILABLE and does not write cache when the local provider is down', async () => {
    process.env.AI_PROVIDER = 'openai-compatible'
    const { service, repository } = createServiceWithClient({
      createJsonCompletion: vi.fn(async () => {
        throw new ApiError(503, 'AI_UNAVAILABLE', '本地模型服务不可用，请稍后重试')
      }),
    })

    await expect(generateWithAdminToken(service, 'marina_bay')).rejects.toMatchObject(
      new ApiError(503, 'AI_UNAVAILABLE', '本地模型服务不可用，请稍后重试'),
    )
    expect(repository.upsertInsight).not.toHaveBeenCalled()
  })
})

function createServiceWithClient(client, options = {}) {
  const repository = {
    getInsight: vi.fn(async () => null),
    upsertInsight: vi.fn(async (record) => record),
  }
  const service = createAiInsightService({
    repository,
    aiProviderClient: client ?? {
      createJsonCompletion: vi.fn(async () => ({
        content: JSON.stringify(validInsight),
        modelName: 'deepseek-v4-flash',
      })),
    },
    getCircuitDetail: async () => ({ data: marinaBay }),
    getCircuitHistory: async () => ({ data: { recentWinners: [] } }),
    getCircuitCalendar: async () => ({ data: { season: 2026 } }),
    ...options,
  })

  return { service, repository }
}

function generateWithAdminToken(service, circuitId) {
  process.env.AI_INSIGHT_ADMIN_TOKEN = 'test-admin-token-value'
  return service.generateInsight(circuitId, { adminToken: 'test-admin-token-value' })
}

function restoreEnv(key, value) {
  if (value == null) {
    delete process.env[key]
    return
  }

  process.env[key] = value
}
