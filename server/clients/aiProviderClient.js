import { loadLocalEnv } from '../db/env.js'
import { ApiError } from '../http/apiResponse.js'

const DEFAULT_AI_PROVIDER = 'deepseek'
const DEFAULT_AI_BASE_URL = 'https://api.deepseek.com'
const DEFAULT_DEEPSEEK_MODEL = 'deepseek-v4-flash'
const DEFAULT_LOCAL_AI_TIMEOUT_MS = 120000
const ALLOWED_AI_PROVIDERS = new Set(['deepseek', 'openai-compatible'])

export function normalizeAiProvider(value) {
  // 未设置或空白时回落 deepseek；其余值先 trim + 小写，再校验白名单。
  if (typeof value !== 'string' || value.trim() === '') {
    return DEFAULT_AI_PROVIDER
  }

  const normalized = value.trim().toLowerCase()
  if (!ALLOWED_AI_PROVIDERS.has(normalized)) {
    throw new ApiError(
      500,
      'AI_PROVIDER_INVALID',
      `AI_PROVIDER 仅支持 deepseek 或 openai-compatible，当前值为 ${normalized}`,
    )
  }

  return normalized
}

export function resolveAiTimeoutMs(env = process.env, provider = DEFAULT_AI_PROVIDER) {
  const parsed = Number(env.AI_TIMEOUT_MS)
  if (Number.isFinite(parsed) && parsed > 0) {
    return parsed
  }

  // 本地模型默认 120s；DeepSeek 未显式设置 AI_TIMEOUT_MS 时保持现网 main 的无额外超时行为。
  if (provider === 'openai-compatible') {
    return DEFAULT_LOCAL_AI_TIMEOUT_MS
  }

  return null
}

export function resolveAiProviderConfig(env = process.env) {
  // 未设置任何 AI_* 时，全部回落到现网 DeepSeek 配置，保证行为与 main 一致。
  const provider = normalizeAiProvider(env.AI_PROVIDER)
  const baseUrl = readNonEmpty(env.AI_BASE_URL) || DEFAULT_AI_BASE_URL
  const apiKey = readNonEmpty(env.AI_API_KEY) || readNonEmpty(env.DEEPSEEK_API_KEY) || ''
  const model = readNonEmpty(env.AI_MODEL) || readNonEmpty(env.DEEPSEEK_MODEL) || DEFAULT_DEEPSEEK_MODEL
  const timeoutMs = resolveAiTimeoutMs(env, provider)

  return { provider, baseUrl, apiKey, model, timeoutMs }
}

export function resolveChatCompletionsUrl(baseUrl = DEFAULT_AI_BASE_URL) {
  // 兼容 https://api.deepseek.com 与 http://127.0.0.1:8081/v1，避免拼出 /v1/v1 或双斜杠。
  const normalized = String(baseUrl ?? '')
    .trim()
    .replace(/\/+$/, '')

  if (!normalized) {
    return `${DEFAULT_AI_BASE_URL}/chat/completions`
  }

  if (normalized.endsWith('/chat/completions')) {
    return normalized
  }

  return `${normalized}/chat/completions`
}

export function createAiProviderClient({
  provider = DEFAULT_AI_PROVIDER,
  apiKey = '',
  fetchImpl = fetch,
  baseUrl = DEFAULT_AI_BASE_URL,
  model = DEFAULT_DEEPSEEK_MODEL,
  timeoutMs,
} = {}) {
  const resolvedProvider = normalizeAiProvider(provider)
  const isDeepSeek = resolvedProvider === 'deepseek'
  const isLocalCompatible = resolvedProvider === 'openai-compatible'
  const resolvedTimeoutMs =
    timeoutMs === undefined ? resolveAiTimeoutMs(process.env, resolvedProvider) : parseExplicitTimeoutMs(timeoutMs)

  // DeepSeek 仍要求真实 API key；本地推理服务可不校验 key，因此允许省略。
  if (isDeepSeek && !readNonEmpty(apiKey)) {
    return null
  }

  return {
    provider: resolvedProvider,
    async createJsonCompletion(messages, options = {}) {
      const requestTimeoutMs =
        options.timeoutMs === undefined ? resolvedTimeoutMs : parseExplicitTimeoutMs(options.timeoutMs)
      const headers = {
        'Content-Type': 'application/json',
      }
      const resolvedApiKey = readNonEmpty(apiKey)

      if (resolvedApiKey) {
        headers.Authorization = `Bearer ${resolvedApiKey}`
      }

      const requestBody = {
        model,
        messages,
        response_format: { type: 'json_object' },
        stream: false,
        temperature: 0.3,
        max_tokens: 1200,
      }

      // thinking 是 DeepSeek 专有字段，openai-compatible / llama-server 下绝不能发送。
      if (isDeepSeek) {
        requestBody.thinking = { type: 'disabled' }
      }

      const abortSignal = requestTimeoutMs == null ? undefined : AbortSignal.timeout(requestTimeoutMs)
      let response

      try {
        response = await fetchImpl(resolveChatCompletionsUrl(baseUrl), {
          method: 'POST',
          headers,
          body: JSON.stringify(requestBody),
          ...(abortSignal ? { signal: abortSignal } : {}),
        })
      } catch (error) {
        throw mapProviderRequestError(error, { isLocalCompatible })
      }

      if (!response.ok) {
        if (isLocalCompatible) {
          throw new ApiError(503, 'AI_UNAVAILABLE', '本地模型服务不可用，请稍后重试')
        }

        throw new Error(`DeepSeek request failed: ${response.status}`)
      }

      let body

      try {
        // 超时信号需要覆盖到响应体解析，避免 headers 已返回但 body 一直挂起。
        body = await readJsonWithAbort(response, abortSignal)
      } catch (error) {
        throw mapProviderRequestError(error, { isLocalCompatible })
      }

      return {
        content: body.choices?.[0]?.message?.content ?? '',
        modelName: body.model ?? model,
        usage: body.usage,
      }
    },
  }
}

export function createConfiguredAiProviderClient(options = {}) {
  loadLocalEnv()
  return createAiProviderClient({
    ...resolveAiProviderConfig(),
    ...options,
  })
}

async function readJsonWithAbort(response, abortSignal) {
  if (!abortSignal) {
    return response.json()
  }

  if (abortSignal.aborted) {
    throw createAbortError()
  }

  return new Promise((resolve, reject) => {
    const onAbort = () => {
      reject(createAbortError())
    }

    abortSignal.addEventListener('abort', onAbort, { once: true })
    Promise.resolve()
      .then(() => response.json())
      .then(
        (body) => {
          abortSignal.removeEventListener('abort', onAbort)
          resolve(body)
        },
        (error) => {
          abortSignal.removeEventListener('abort', onAbort)
          reject(error)
        },
      )
  })
}

function createAbortError() {
  const error = new Error('The operation was aborted')
  error.name = 'TimeoutError'
  return error
}

function mapProviderRequestError(error, { isLocalCompatible }) {
  if (isTimeoutError(error)) {
    return new ApiError(504, 'AI_TIMEOUT', 'AI 推理超时，请稍后重试')
  }

  if (isLocalCompatible) {
    return new ApiError(503, 'AI_UNAVAILABLE', '本地模型服务不可用，请稍后重试')
  }

  return error
}

function isTimeoutError(error) {
  return error?.name === 'TimeoutError' || error?.name === 'AbortError' || error?.code === 'ABORT_ERR'
}

function parseExplicitTimeoutMs(value) {
  if (value == null) {
    return null
  }

  const parsed = Number(value)
  if (Number.isFinite(parsed) && parsed > 0) {
    return parsed
  }

  return null
}

function readNonEmpty(value) {
  if (typeof value !== 'string') {
    return ''
  }

  return value.trim()
}
