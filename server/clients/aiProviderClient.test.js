import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../http/apiResponse'
import {
  createAiProviderClient,
  createConfiguredAiProviderClient,
  resolveAiProviderConfig,
  resolveChatCompletionsUrl,
} from './aiProviderClient'

const ORIGINAL_ENV = { ...process.env }

afterEach(() => {
  for (const key of Object.keys(process.env)) {
    if (!(key in ORIGINAL_ENV)) {
      delete process.env[key]
    }
  }
  Object.assign(process.env, ORIGINAL_ENV)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function createOkFetch(body = {}) {
  return vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      choices: [{ message: { content: '{"summary":"中文总结"}' } }],
      model: 'deepseek-v4-flash',
      usage: { total_tokens: 32 },
      ...body,
    }),
  }))
}

describe('AI provider client', () => {
  it('defaults to DeepSeek and track-compatible settings when no AI_* variables are set', () => {
    delete process.env.AI_PROVIDER
    delete process.env.AI_BASE_URL
    delete process.env.AI_API_KEY
    delete process.env.AI_MODEL
    delete process.env.AI_TIMEOUT_MS
    process.env.DEEPSEEK_API_KEY = 'deepseek-key'
    process.env.DEEPSEEK_MODEL = 'deepseek-v4-flash'

    expect(resolveAiProviderConfig()).toEqual({
      provider: 'deepseek',
      baseUrl: 'https://api.deepseek.com',
      apiKey: 'deepseek-key',
      model: 'deepseek-v4-flash',
      timeoutMs: 120000,
    })
  })

  it('sends thinking only when AI_PROVIDER is deepseek', async () => {
    const fetchImpl = createOkFetch()
    const client = createAiProviderClient({
      provider: 'deepseek',
      apiKey: 'test-key',
      fetchImpl,
      baseUrl: 'https://api.deepseek.com',
      model: 'deepseek-v4-flash',
    })

    await client.createJsonCompletion([{ role: 'user', content: 'json' }])

    const requestBody = JSON.parse(fetchImpl.mock.calls[0][1].body)
    expect(fetchImpl.mock.calls[0][0]).toBe('https://api.deepseek.com/chat/completions')
    expect(requestBody.thinking).toEqual({ type: 'disabled' })
  })

  it('does not send thinking when AI_PROVIDER is openai-compatible', async () => {
    const fetchImpl = createOkFetch({ model: 'f1-track-insight' })
    const client = createAiProviderClient({
      provider: 'openai-compatible',
      apiKey: 'local-placeholder',
      fetchImpl,
      baseUrl: 'http://127.0.0.1:8081/v1',
      model: 'f1-track-insight',
    })

    await client.createJsonCompletion([{ role: 'user', content: 'json' }])

    const requestBody = JSON.parse(fetchImpl.mock.calls[0][1].body)
    expect(fetchImpl.mock.calls[0][0]).toBe('http://127.0.0.1:8081/v1/chat/completions')
    expect(requestBody).not.toHaveProperty('thinking')
  })

  it('joins chat completions paths with or without a /v1 suffix', () => {
    expect(resolveChatCompletionsUrl('https://api.deepseek.com')).toBe('https://api.deepseek.com/chat/completions')
    expect(resolveChatCompletionsUrl('https://api.deepseek.com/')).toBe('https://api.deepseek.com/chat/completions')
    expect(resolveChatCompletionsUrl('https://api.deepseek.com/v1')).toBe('https://api.deepseek.com/v1/chat/completions')
    expect(resolveChatCompletionsUrl('http://127.0.0.1:8081/v1')).toBe('http://127.0.0.1:8081/v1/chat/completions')
    expect(resolveChatCompletionsUrl('http://127.0.0.1:8081/v1/')).toBe('http://127.0.0.1:8081/v1/chat/completions')
    expect(resolveChatCompletionsUrl('http://127.0.0.1:8081')).toBe('http://127.0.0.1:8081/chat/completions')
  })

  it('allows a placeholder or omitted API key in openai-compatible mode', async () => {
    const placeholderFetch = createOkFetch({ model: 'f1-track-insight' })
    const placeholderClient = createAiProviderClient({
      provider: 'openai-compatible',
      apiKey: 'local-placeholder',
      fetchImpl: placeholderFetch,
      baseUrl: 'http://127.0.0.1:8081/v1',
      model: 'f1-track-insight',
    })
    const omittedFetch = createOkFetch({ model: 'f1-track-insight' })
    const omittedClient = createAiProviderClient({
      provider: 'openai-compatible',
      apiKey: '',
      fetchImpl: omittedFetch,
      baseUrl: 'http://127.0.0.1:8081/v1',
      model: 'f1-track-insight',
    })

    await expect(placeholderClient.createJsonCompletion([{ role: 'user', content: 'json' }])).resolves.toMatchObject({
      modelName: 'f1-track-insight',
    })
    await expect(omittedClient.createJsonCompletion([{ role: 'user', content: 'json' }])).resolves.toMatchObject({
      modelName: 'f1-track-insight',
    })
    expect(placeholderFetch.mock.calls[0][1].headers.Authorization).toBe('Bearer local-placeholder')
    expect(omittedFetch.mock.calls[0][1].headers.Authorization).toBeUndefined()
  })

  it('returns null for DeepSeek when no API key is configured', () => {
    expect(createAiProviderClient({ provider: 'deepseek', apiKey: '' })).toBeNull()
  })

  it('maps local timeouts and unavailable services to explicit ApiError codes', async () => {
    const timeoutClient = createAiProviderClient({
      provider: 'openai-compatible',
      fetchImpl: vi.fn(async () => {
        const error = new Error('The operation was aborted')
        error.name = 'TimeoutError'
        throw error
      }),
      baseUrl: 'http://127.0.0.1:8081/v1',
      model: 'f1-track-insight',
    })
    const unavailableClient = createAiProviderClient({
      provider: 'openai-compatible',
      fetchImpl: vi.fn(async () => {
        throw new Error('connect ECONNREFUSED 127.0.0.1:8081')
      }),
      baseUrl: 'http://127.0.0.1:8081/v1',
      model: 'f1-track-insight',
    })

    await expect(timeoutClient.createJsonCompletion([{ role: 'user', content: 'json' }])).rejects.toMatchObject(
      new ApiError(504, 'AI_TIMEOUT', 'AI 推理超时，请稍后重试'),
    )
    await expect(unavailableClient.createJsonCompletion([{ role: 'user', content: 'json' }])).rejects.toMatchObject(
      new ApiError(503, 'AI_UNAVAILABLE', '本地模型服务不可用，请稍后重试'),
    )
  })

  it('creates a configured client from environment defaults', async () => {
    process.env.DEEPSEEK_API_KEY = 'env-deepseek-key'
    delete process.env.AI_PROVIDER
    const fetchImpl = createOkFetch()
    vi.stubGlobal('fetch', fetchImpl)

    const client = createConfiguredAiProviderClient({ fetchImpl })
    await client.createJsonCompletion([{ role: 'user', content: 'json' }])

    expect(client.provider).toBe('deepseek')
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body).thinking).toEqual({ type: 'disabled' })
  })
})
