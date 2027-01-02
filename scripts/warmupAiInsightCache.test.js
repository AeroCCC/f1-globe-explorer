import { describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_WARMUP_CIRCUIT_IDS,
  parseWarmupArgs,
  warmupAiInsightCache,
} from './warmupAiInsightCache.js'

function jsonResponse(body, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    json: async () => body,
  }
}

describe('warmupAiInsightCache', () => {
  it('covers the 13 remaining production circuits in calendar order', () => {
    expect(DEFAULT_WARMUP_CIRCUIT_IDS).toEqual([
      'suzuka',
      'miami',
      'monaco',
      'red_bull_ring',
      'silverstone',
      'spa',
      'zandvoort',
      'monza',
      'baku',
      'interlagos',
      'las_vegas',
      'lusail',
      'yas_marina',
    ])
  })

  it('parses dry-run, verify-only, and base URL flags without reading secrets', () => {
    expect(
      parseWarmupArgs(['--dry-run', '--base-url', 'https://example.test', '--delay-ms', '250'], {
        DEEPSEEK_API_KEY: 'sk-secret',
      }),
    ).toEqual({
      dryRun: true,
      verifyOnly: false,
      baseUrl: 'https://example.test',
      delayMs: 250,
      adminToken: '',
    })
    expect(parseWarmupArgs(['--verify-only', '--base-url', 'https://example.test'], {})).toMatchObject({
      dryRun: false,
      verifyOnly: true,
      baseUrl: 'https://example.test',
    })
  })

  it('rejects unknown flags so a typo cannot trigger a live production POST', () => {
    expect(() => parseWarmupArgs(['--dryrun', '--base-url', 'https://example.test'], {})).toThrow('未知参数：--dryrun')
  })

  it('rejects --base-url when the value is missing or looks like another flag', () => {
    expect(() => parseWarmupArgs(['--base-url'], {})).toThrow('--base-url 缺少有效参数值')
    expect(() => parseWarmupArgs(['--base-url', '--dry-run'], {})).toThrow('--base-url 缺少有效参数值')
  })

  it('skips cached circuits and only posts uncached ones sequentially', async () => {
    const calls = []
    const fetchImpl = vi.fn(async (url, options = {}) => {
      calls.push({ url, method: options.method ?? 'GET' })
      const circuitId = url.split('/').at(-2)

      if ((options.method ?? 'GET') === 'GET') {
        const cached = circuitId === 'suzuka' || calls.filter((call) => call.method === 'POST').length > 0
        return jsonResponse({
          ok: true,
          data: { circuitId, cached, insight: { summary: cached ? 'cached' : 'preview' } },
        })
      }

      return jsonResponse({
        ok: true,
        data: { circuitId, cached: false, insight: { summary: 'generated' } },
      })
    })
    const sleep = vi.fn(async () => {})
    const logs = []

    const summary = await warmupAiInsightCache({
      circuitIds: ['suzuka', 'miami'],
      baseUrl: 'https://example.test',
      fetchImpl,
      sleep,
      delayMs: 10,
      adminToken: 'warmup-admin-token',
      log: (line) => logs.push(line),
    })

    expect(calls).toEqual([
      { url: 'https://example.test/api/circuits/suzuka/ai-insight', method: 'GET' },
      { url: 'https://example.test/api/circuits/miami/ai-insight', method: 'GET' },
      { url: 'https://example.test/api/circuits/miami/ai-insight', method: 'POST' },
      { url: 'https://example.test/api/circuits/miami/ai-insight', method: 'GET' },
    ])
    expect(sleep).toHaveBeenCalledTimes(1)
    expect(summary).toMatchObject({
      dryRun: false,
      skippedCached: ['suzuka'],
      generated: ['miami'],
      verified: ['suzuka', 'miami'],
      failed: [],
    })
    expect(logs.join('\n')).not.toMatch(/sk-|DEEPSEEK|API_KEY/)
  })

  it('attaches X-AI-Insight-Token on POST from env or CLI and never logs the token', async () => {
    const token = 'warmup-admin-token'
    const fetchImpl = vi.fn(async (_url, options = {}) => {
      if ((options.method ?? 'GET') === 'GET') {
        const posted = fetchImpl.mock.calls.some(([, callOptions]) => callOptions?.method === 'POST')
        return jsonResponse({
          ok: true,
          data: { circuitId: 'monaco', cached: posted, insight: { summary: posted ? 'cached' : 'preview' } },
        })
      }

      return jsonResponse({
        ok: true,
        data: { circuitId: 'monaco', cached: false, insight: { summary: 'generated' } },
      })
    })
    const logs = []

    expect(parseWarmupArgs(['--base-url', 'https://example.test'], { AI_INSIGHT_ADMIN_TOKEN: token })).toMatchObject({
      adminToken: token,
    })
    expect(parseWarmupArgs(['--base-url', 'https://example.test', '--token', token], {})).toMatchObject({
      adminToken: token,
    })

    await warmupAiInsightCache({
      circuitIds: ['monaco'],
      baseUrl: 'https://example.test',
      adminToken: token,
      fetchImpl,
      sleep: async () => {},
      delayMs: 0,
      log: (line) => logs.push(line),
    })

    const postCall = fetchImpl.mock.calls.find(([, options]) => options?.method === 'POST')
    expect(postCall[1].headers['X-AI-Insight-Token']).toBe(token)
    expect(fetchImpl.mock.calls.filter(([, options]) => (options?.method ?? 'GET') === 'GET').every(([, options]) => !options?.headers?.['X-AI-Insight-Token'])).toBe(true)
    expect(logs.join('\n')).not.toContain(token)
  })

  it('does not attach a token during dry-run GET checks', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        ok: true,
        data: { circuitId: 'monaco', cached: false, insight: { summary: 'preview' } },
      }),
    )

    await warmupAiInsightCache({
      circuitIds: ['monaco'],
      baseUrl: 'https://example.test',
      dryRun: true,
      adminToken: 'warmup-admin-token',
      fetchImpl,
      sleep: async () => {},
      delayMs: 0,
      log: () => {},
    })

    expect(fetchImpl.mock.calls.every(([, options]) => (options?.method ?? 'GET') === 'GET')).toBe(true)
    expect(fetchImpl.mock.calls.every(([, options]) => !options?.headers?.['X-AI-Insight-Token'])).toBe(true)
  })

  it('does not POST during dry-run and reports which circuits still need generation', async () => {
    const fetchImpl = vi.fn(async (url) => {
      const circuitId = url.split('/').at(-2)
      return jsonResponse({
        ok: true,
        data: { circuitId, cached: circuitId === 'monaco', insight: { summary: 'preview' } },
      })
    })

    const summary = await warmupAiInsightCache({
      circuitIds: ['monaco', 'spa'],
      baseUrl: 'https://example.test/',
      dryRun: true,
      fetchImpl,
      sleep: async () => {},
      delayMs: 0,
      log: () => {},
    })

    expect(fetchImpl.mock.calls.every(([, options]) => (options?.method ?? 'GET') === 'GET')).toBe(true)
    expect(summary).toMatchObject({
      dryRun: true,
      skippedCached: ['monaco'],
      wouldGenerate: ['spa'],
      generated: [],
      failed: [],
    })
  })

  it('treats verify-only cache misses as failures and never POSTs', async () => {
    const fetchImpl = vi.fn(async (url) => {
      const circuitId = url.split('/').at(-2)
      return jsonResponse({
        ok: true,
        data: { circuitId, cached: circuitId === 'monaco', insight: { summary: 'preview' } },
      })
    })

    const summary = await warmupAiInsightCache({
      circuitIds: ['monaco', 'spa'],
      baseUrl: 'https://example.test',
      verifyOnly: true,
      fetchImpl,
      sleep: async () => {},
      delayMs: 0,
      log: () => {},
    })

    expect(fetchImpl.mock.calls.every(([, options]) => (options?.method ?? 'GET') === 'GET')).toBe(true)
    expect(summary).toMatchObject({
      verifyOnly: true,
      skippedCached: ['monaco'],
      wouldGenerate: ['spa'],
      generated: [],
      failed: [{ circuitId: 'spa', message: 'cache miss' }],
    })
  })

  it('records 503 and 504 generation errors without marking the circuit cached', async () => {
    const fetchImpl = vi.fn(async (url, options = {}) => {
      const circuitId = url.split('/').at(-2)
      if ((options.method ?? 'GET') === 'GET') {
        return jsonResponse({
          ok: true,
          data: { circuitId, cached: false, insight: { summary: 'preview' } },
        })
      }

      const status = circuitId === 'monaco' ? 503 : 504
      return jsonResponse(
        {
          ok: false,
          error: { message: status === 503 ? '本地模型正忙，请稍后再试' : 'AI 推理超时，请稍后重试' },
        },
        { ok: false, status },
      )
    })

    const summary = await warmupAiInsightCache({
      circuitIds: ['monaco', 'spa'],
      baseUrl: 'https://example.test',
      fetchImpl,
      sleep: async () => {},
      delayMs: 0,
      adminToken: 'warmup-admin-token',
      log: () => {},
    })

    expect(summary.generated).toEqual([])
    expect(summary.failed).toEqual([
      { circuitId: 'monaco', message: '本地模型正忙，请稍后再试' },
      { circuitId: 'spa', message: 'AI 推理超时，请稍后重试' },
    ])
  })

  it('records a non-JSON API response as a circuit failure', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => {
        throw new Error('Unexpected token < in JSON')
      },
    }))

    const summary = await warmupAiInsightCache({
      circuitIds: ['monaco'],
      baseUrl: 'https://example.test',
      fetchImpl,
      sleep: async () => {},
      delayMs: 0,
      adminToken: 'warmup-admin-token',
      log: () => {},
    })

    expect(summary.failed).toEqual([{ circuitId: 'monaco', message: 'Unexpected token < in JSON' }])
  })

  it('fails when POST succeeds but the follow-up GET still misses the cache', async () => {
    const fetchImpl = vi.fn(async (_url, options = {}) => {
      if ((options.method ?? 'GET') === 'POST') {
        return jsonResponse({
          ok: true,
          data: { circuitId: 'monaco', cached: false, insight: { summary: 'generated' } },
        })
      }

      return jsonResponse({
        ok: true,
        data: { circuitId: 'monaco', cached: false, insight: { summary: 'preview' } },
      })
    })

    const summary = await warmupAiInsightCache({
      circuitIds: ['monaco'],
      baseUrl: 'https://example.test',
      fetchImpl,
      sleep: async () => {},
      delayMs: 0,
      adminToken: 'warmup-admin-token',
      log: () => {},
    })

    expect(summary.generated).toEqual([])
    expect(summary.failed).toEqual([{ circuitId: 'monaco', message: 'POST 完成后 GET 仍未命中缓存' }])
  })
})
