import { loadLocalEnv } from '../db/env.js'
import { ApiError } from '../http/apiResponse.js'

const DEFAULT_AI_PROVIDER = 'deepseek'
const DEFAULT_AI_BASE_URL = 'https://api.deepseek.com'
const DEFAULT_DEEPSEEK_MODEL = 'deepseek-v4-flash'
const DEFAULT_AI_TIMEOUT_MS = 120000

export function resolveAiProviderConfig(env = process.env) {
  // 未设置任何 AI_* 时，全部回落到现网 DeepSeek 配置，保证行为与 main 一致。
  const provider = readNonEmpty(env.AI_PROVIDER) || DEFAULT_AI_PROVIDER
  const baseUrl = readNonEmpty(env.AI_BASE_URL) || DEFAULT_AI_BASE_URL
  const apiKey = readNonEmpty(env.AI_API_KEY) || readNonEmpty(env.DEEPSEEK_API_KEY) || ''
  const model = readNonEmpty(env.AI_MODEL) || readNonEmpty(env.DEEPSEEK_MODEL) || DEFAULT_DEEPSEEK_MODEL
  const timeoutMs = parseTimeoutMs(env.AI_TIMEOUT_MS)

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
  timeoutMs = DEFAULT_AI_TIMEOUT_MS,
} = {}) {
  const resolvedProvider = readNonEmpty(provider) || DEFAULT_AI_PROVIDER
  const isDeepSeek = resolvedProvider === 'deepseek'
  const isLocalCompatible = resolvedProvider === 'openai-compatible'

  // DeepSeek 仍要求真实 API key；本地推理服务可不校验 key，因此允许省略。
  if (isDeepSeek && !readNonEmpty(apiKey)) {
    return null
  }

  return {
    provider: resolvedProvider,
    async createJsonCompletion(messages, options = {}) {
      const requestTimeoutMs = parseTimeoutMs(options.timeoutMs ?? timeoutMs)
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

      let response

      try {
        response = await fetchImpl(resolveChatCompletionsUrl(baseUrl), {
          method: 'POST',
          headers,
          body: JSON.stringify(requestBody),
          signal: AbortSignal.timeout(requestTimeoutMs),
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

      const body = await response.json()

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

function parseTimeoutMs(value) {
  const parsed = Number(value)
  if (Number.isFinite(parsed) && parsed > 0) {
    return parsed
  }

  return DEFAULT_AI_TIMEOUT_MS
}

function readNonEmpty(value) {
  if (typeof value !== 'string') {
    return ''
  }

  return value.trim()
}
