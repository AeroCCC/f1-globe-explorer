import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  generateAiInsight,
  getAiInsight,
  loadCircuitCalendar,
  loadCircuitHistory,
  loadCircuits,
  resolveApiUrl,
} from './aiInsightClient'

describe('AI insight browser client', () => {
  it('loads the circuit list from the serverless API envelope', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        ok: true,
        data: [{ circuitId: 'monza' }],
        meta: { source: 'database', count: 23 },
      }),
    }))

    const result = await loadCircuits({ fetchImpl })

    expect(fetchImpl).toHaveBeenCalledWith('/api/circuits', {
      method: 'GET',
      signal: expect.any(AbortSignal),
    })
    expect(result).toEqual({
      data: [{ circuitId: 'monza' }],
      meta: { source: 'database', count: 23 },
    })
  })

  it('loads tab data from history, calendar, and cached AI GET endpoints', async () => {
    const fetchImpl = vi.fn(async (url) => ({
      ok: true,
      json: async () => ({
        ok: true,
        data: { circuitId: 'marina_bay', url },
        meta: { source: 'database' },
      }),
    }))

    await expect(loadCircuitHistory('marina_bay', { fetchImpl })).resolves.toMatchObject({
      data: { url: '/api/circuits/marina_bay/history' },
    })
    await expect(loadCircuitCalendar('marina_bay', { season: 2026, fetchImpl })).resolves.toMatchObject({
      data: { url: '/api/circuits/marina_bay/calendar?season=2026' },
    })
    await expect(getAiInsight('marina_bay', { fetchImpl })).resolves.toMatchObject({
      data: { url: '/api/circuits/marina_bay/ai-insight' },
    })
  })

  it('posts to the selected circuit AI endpoint and returns data', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        ok: true,
        data: {
          circuitId: 'marina_bay',
          status: 'ready',
          insight: { summary: '生成完成' },
        },
      }),
    }))

    const result = await generateAiInsight('marina_bay', { fetchImpl })

    expect(fetchImpl).toHaveBeenCalledWith('/api/circuits/marina_bay/ai-insight', {
      method: 'POST',
      signal: expect.any(AbortSignal),
    })
    expect(result.insight.summary).toBe('生成完成')
  })

  it('throws the server error message when generation fails', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: false,
      json: async () => ({
        ok: false,
        error: { message: 'DeepSeek API key 未配置' },
      }),
    }))

    await expect(generateAiInsight('marina_bay', { fetchImpl })).rejects.toThrow('DeepSeek API key 未配置')
  })

  it('copies the backend error code onto the thrown Error', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: false,
      json: async () => ({
        ok: false,
        error: { code: 'AI_BUSY', message: '本地模型正忙，请稍后再试' },
      }),
    }))

    await expect(generateAiInsight('marina_bay', { fetchImpl })).rejects.toMatchObject({
      message: '本地模型正忙，请稍后再试',
      code: 'AI_BUSY',
    })
  })

  it('throws a clear message when the API route is unavailable in plain Vite dev', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: false,
      json: async () => {
        throw new SyntaxError('Unexpected token <')
      },
    }))

    await expect(generateAiInsight('marina_bay', { fetchImpl })).rejects.toThrow(
      'AI API 服务不可用，请使用 Vercel Dev 或部署环境',
    )
  })
})

describe('resolveApiUrl', () => {
  it('returns the original relative path when the base URL is empty or blank', () => {
    expect(resolveApiUrl('/api/circuits', '')).toBe('/api/circuits')
    expect(resolveApiUrl('/api/circuits', '   ')).toBe('/api/circuits')
    expect(resolveApiUrl('/api/circuits')).toBe('/api/circuits')
  })

  it('joins a trimmed base URL and path, stripping trailing slashes from the base', () => {
    expect(resolveApiUrl('/api/circuits', 'https://f1-globe-zeta.vercel.app')).toBe(
      'https://f1-globe-zeta.vercel.app/api/circuits',
    )
    expect(resolveApiUrl('/api/circuits', 'https://f1-globe-zeta.vercel.app/')).toBe(
      'https://f1-globe-zeta.vercel.app/api/circuits',
    )
    expect(resolveApiUrl('/api/circuits', 'https://f1-globe-zeta.vercel.app///')).toBe(
      'https://f1-globe-zeta.vercel.app/api/circuits',
    )
  })
})

describe('API request timeout', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('aborts a hanging GET after the default timeout and throws a Chinese network error', async () => {
    vi.useFakeTimers()
    const fetchImpl = vi.fn((_url, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => {
        const error = new Error('Aborted')
        error.name = 'AbortError'
        reject(error)
      })
    }))

    const pending = loadCircuits({ fetchImpl })
    const expectation = expect(pending).rejects.toThrow('请求超时，请检查网络连接')
    pending.catch(() => {})

    await vi.advanceTimersByTimeAsync(8000)
    await expectation
    expect(fetchImpl.mock.calls[0][1].signal.aborted).toBe(true)
  })

  it('uses a longer default timeout for generateAiInsight POST requests', async () => {
    vi.useFakeTimers()
    const fetchImpl = vi.fn((_url, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => {
        const error = new Error('Aborted')
        error.name = 'AbortError'
        reject(error)
      })
    }))

    const pending = generateAiInsight('marina_bay', { fetchImpl })
    const expectation = expect(pending).rejects.toThrow('请求超时，请检查网络连接')
    pending.catch(() => {})

    await vi.advanceTimersByTimeAsync(8000)
    expect(fetchImpl.mock.calls[0][1].signal.aborted).toBe(false)

    await vi.advanceTimersByTimeAsync(117000)
    await expectation
    expect(fetchImpl.mock.calls[0][1].signal.aborted).toBe(true)
  })

  it('honors an injected timeout and clears the timer after success or abort', async () => {
    vi.useFakeTimers()
    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout')

    const successFetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        ok: true,
        data: [{ circuitId: 'monza' }],
        meta: {},
      }),
    }))

    await loadCircuits({ fetchImpl: successFetch, timeoutMs: 50 })
    expect(clearTimeoutSpy).toHaveBeenCalled()

    const hangingFetch = vi.fn((_url, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => {
        const error = new Error('Aborted')
        error.name = 'AbortError'
        reject(error)
      })
    }))

    const pending = loadCircuits({ fetchImpl: hangingFetch, timeoutMs: 25 })
    const expectation = expect(pending).rejects.toThrow('请求超时，请检查网络连接')
    pending.catch(() => {})
    await vi.advanceTimersByTimeAsync(25)
    await expectation
    expect(clearTimeoutSpy.mock.calls.length).toBeGreaterThanOrEqual(2)
  })

  it('aborts while the response body is still being parsed', async () => {
    vi.useFakeTimers()
    const fetchImpl = vi.fn(async (_url, { signal }) => ({
      ok: true,
      json: () =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            const error = new Error('Aborted')
            error.name = 'AbortError'
            reject(error)
          })
        }),
    }))

    const pending = generateAiInsight('marina_bay', { fetchImpl, timeoutMs: 40 })
    const expectation = expect(pending).rejects.toThrow('请求超时，请检查网络连接')
    pending.catch(() => {})

    await vi.advanceTimersByTimeAsync(40)
    await expectation
    expect(fetchImpl.mock.calls[0][1].signal.aborted).toBe(true)
  })
})
