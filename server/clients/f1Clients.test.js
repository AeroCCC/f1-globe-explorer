import { createRequire } from 'node:module'
import { describe, expect, it, vi } from 'vitest'
import { createJolpicaClient } from './jolpicaClient'

const { name, version } = createRequire(import.meta.url)('../../package.json')
const expectedUserAgent = `${name}/${version}`

function createFetchMock(payload = {}) {
  return vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => payload,
  }))
}

function expectJolpicaRequest(fetchImpl, callIndex, url) {
  expect(fetchImpl).toHaveBeenNthCalledWith(callIndex, url, {
    headers: {
      'User-Agent': expectedUserAgent,
    },
  })
}

describe('F1 external API clients', () => {
  it('builds Jolpica schedule and winner-result URLs behind a server-side client', async () => {
    const fetchImpl = createFetchMock({ MRData: {} })
    const client = createJolpicaClient({ fetchImpl, baseUrl: 'https://example.test/f1' })

    await client.getRaceSchedule(2026)
    await client.getCircuitWinnerResults('marina_bay')

    expectJolpicaRequest(fetchImpl, 1, 'https://example.test/f1/2026.json')
    expectJolpicaRequest(
      fetchImpl,
      2,
      'https://example.test/f1/circuits/marina_bay/results/1.json?limit=100&offset=0',
    )
  })

  it('sends an identifiable custom User-Agent on every Jolpica request', async () => {
    const fetchImpl = createFetchMock({ MRData: {} })
    const client = createJolpicaClient({ fetchImpl, baseUrl: 'https://example.test/f1' })

    await client.getRaceSchedule(2025)
    await client.getCircuitWinnerResults('monaco', { limit: 1, offset: 7 })

    expect(expectedUserAgent).toBe('f1-globe-explorer/0.0.0')
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    for (const [url, init] of fetchImpl.mock.calls) {
      expect(url).toMatch(/^https:\/\/example\.test\/f1\//)
      expect(init).toEqual({
        headers: {
          'User-Agent': 'f1-globe-explorer/0.0.0',
        },
      })
    }
  })

  it('raises explicit errors when an upstream client receives a non-2xx response', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: false,
      status: 503,
      json: async () => ({}),
    }))

    await expect(createJolpicaClient({ fetchImpl }).getRaceSchedule(2026)).rejects.toThrow(
      'Jolpica request failed: 503',
    )
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('retries a 429 and succeeds, waiting for a numeric Retry-After', async () => {
    const payload = { MRData: { RaceTable: { Races: [] } } }
    const fetchImpl = createSequenceFetch([
      httpResponse({ status: 429, headers: { 'Retry-After': '2' } }),
      httpResponse({ payload }),
    ])
    const sleep = vi.fn(async () => {})
    const client = createJolpicaClient({
      fetchImpl,
      baseUrl: 'https://example.test/f1',
      sleep,
      maxRetries: 3,
      baseDelayMs: 100,
      maxDelayMs: 30_000,
    })

    await expect(client.getCircuitWinnerResults('losail')).resolves.toEqual(payload)

    expect(fetchImpl).toHaveBeenCalledTimes(2)
    expect(sleep).toHaveBeenCalledTimes(1)
    expect(sleep).toHaveBeenCalledWith(2000)
    expectUserAgentOnEveryCall(fetchImpl)
  })

  it('retries a 429 using an HTTP-date Retry-After relative to the injected clock', async () => {
    const nowMs = Date.parse('Thu, 17 Dec 2026 11:47:00 GMT')
    const fetchImpl = createSequenceFetch([
      httpResponse({
        status: 429,
        headers: { 'Retry-After': 'Thu, 17 Dec 2026 11:47:03 GMT' },
      }),
      httpResponse(),
    ])
    const sleep = vi.fn(async () => {})
    const client = createJolpicaClient({
      fetchImpl,
      baseUrl: 'https://example.test/f1',
      sleep,
      now: () => nowMs,
      maxRetries: 3,
      baseDelayMs: 100,
      maxDelayMs: 30_000,
    })

    await client.getRaceSchedule(2026)

    expect(fetchImpl).toHaveBeenCalledTimes(2)
    expect(sleep).toHaveBeenCalledWith(3000)
    expectUserAgentOnEveryCall(fetchImpl)
  })

  it('clamps a large Retry-After to the configured maximum delay', async () => {
    const fetchImpl = createSequenceFetch([
      httpResponse({ status: 429, headers: { 'Retry-After': '120' } }),
      httpResponse(),
    ])
    const sleep = vi.fn(async () => {})
    const client = createJolpicaClient({
      fetchImpl,
      sleep,
      maxRetries: 2,
      baseDelayMs: 100,
      maxDelayMs: 30_000,
    })

    await client.getCircuitWinnerResults('losail')

    expect(sleep).toHaveBeenCalledWith(30_000)
  })

  it('falls back to exponential backoff when a 429 has no usable Retry-After', async () => {
    const fetchImpl = createSequenceFetch([
      httpResponse({ status: 429, headers: { 'Retry-After': 'not-a-date' } }),
      httpResponse({ status: 429 }),
      httpResponse(),
    ])
    const sleep = vi.fn(async () => {})
    const client = createJolpicaClient({
      fetchImpl,
      sleep,
      maxRetries: 3,
      baseDelayMs: 100,
      maxDelayMs: 30_000,
    })

    await client.getCircuitWinnerResults('losail')

    expect(fetchImpl).toHaveBeenCalledTimes(3)
    expect(sleep.mock.calls.map(([delay]) => delay)).toEqual([100, 200])
  })

  it('uses bounded default exponential backoff when Retry-After is absent', async () => {
    const fetchImpl = vi.fn(async () => httpResponse({ status: 429 }))
    const sleep = vi.fn(async () => {})
    const client = createJolpicaClient({ fetchImpl, sleep })

    await expect(client.getCircuitWinnerResults('losail')).rejects.toThrow('Jolpica request failed: 429')

    expect(fetchImpl).toHaveBeenCalledTimes(4)
    expect(sleep.mock.calls.map(([delay]) => delay)).toEqual([500, 1000, 2000])
    expectUserAgentOnEveryCall(fetchImpl)
  })

  it('throws the 429 error after the maximum number of retries is exhausted', async () => {
    const fetchImpl = vi.fn(async () => httpResponse({ status: 429, headers: { 'Retry-After': '1' } }))
    const sleep = vi.fn(async () => {})
    const client = createJolpicaClient({
      fetchImpl,
      sleep,
      maxRetries: 2,
      baseDelayMs: 50,
      maxDelayMs: 30_000,
    })

    await expect(client.getCircuitWinnerResults('losail')).rejects.toThrow('Jolpica request failed: 429')

    expect(fetchImpl).toHaveBeenCalledTimes(3)
    expect(sleep.mock.calls.map(([delay]) => delay)).toEqual([1000, 1000])
  })

  it.each([403, 500])('does not retry HTTP %s responses', async (status) => {
    const fetchImpl = vi.fn(async () => httpResponse({ status, headers: { 'Retry-After': '5' } }))
    const sleep = vi.fn(async () => {})
    const client = createJolpicaClient({ fetchImpl, sleep, maxRetries: 3 })

    await expect(client.getCircuitWinnerResults('losail')).rejects.toThrow(
      `Jolpica request failed: ${status}`,
    )
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(sleep).not.toHaveBeenCalled()
  })

  it('retries immediately when Retry-After is zero or already in the past', async () => {
    const nowMs = Date.parse('Thu, 17 Dec 2026 11:47:00 GMT')
    const fetchImpl = createSequenceFetch([
      httpResponse({ status: 429, headers: { 'Retry-After': '0' } }),
      httpResponse({
        status: 429,
        headers: { 'Retry-After': 'Thu, 17 Dec 2026 11:46:50 GMT' },
      }),
      httpResponse(),
    ])
    const sleep = vi.fn(async () => {})
    const client = createJolpicaClient({
      fetchImpl,
      sleep,
      now: () => nowMs,
      maxRetries: 3,
      baseDelayMs: 100,
      maxDelayMs: 30_000,
    })

    await client.getCircuitWinnerResults('losail')

    expect(fetchImpl).toHaveBeenCalledTimes(3)
    expect(sleep).not.toHaveBeenCalled()
  })

  it('treats a fractional Retry-After as seconds', async () => {
    const fetchImpl = createSequenceFetch([
      httpResponse({ status: 429, headers: { 'Retry-After': '1.5' } }),
      httpResponse(),
    ])
    const sleep = vi.fn(async () => {})
    const client = createJolpicaClient({
      fetchImpl,
      sleep,
      maxRetries: 2,
      baseDelayMs: 100,
      maxDelayMs: 30_000,
    })

    await client.getCircuitWinnerResults('losail')

    expect(sleep).toHaveBeenCalledWith(1500)
  })

  it('treats a blank Retry-After as missing and uses exponential backoff', async () => {
    const fetchImpl = createSequenceFetch([
      httpResponse({ status: 429, headers: { 'Retry-After': '   ' } }),
      httpResponse(),
    ])
    const sleep = vi.fn(async () => {})
    const client = createJolpicaClient({
      fetchImpl,
      sleep,
      maxRetries: 2,
      baseDelayMs: 100,
      maxDelayMs: 30_000,
    })

    await client.getCircuitWinnerResults('losail')

    expect(sleep).toHaveBeenCalledWith(100)
  })

  it('caps exponential backoff at the configured maximum delay', async () => {
    const fetchImpl = createSequenceFetch([
      httpResponse({ status: 429 }),
      httpResponse({ status: 429 }),
      httpResponse({ status: 429 }),
      httpResponse(),
    ])
    const sleep = vi.fn(async () => {})
    const client = createJolpicaClient({
      fetchImpl,
      sleep,
      maxRetries: 3,
      baseDelayMs: 1000,
      maxDelayMs: 1500,
    })

    await client.getCircuitWinnerResults('losail')

    expect(sleep.mock.calls.map(([delay]) => delay)).toEqual([1000, 1500, 1500])
  })

  it('clamps an excessive Retry-After to the default maximum of 30 seconds', async () => {
    const fetchImpl = createSequenceFetch([
      httpResponse({ status: 429, headers: { 'Retry-After': '3600' } }),
      httpResponse(),
    ])
    const sleep = vi.fn(async () => {})
    const client = createJolpicaClient({ fetchImpl, sleep, maxRetries: 1 })

    await client.getCircuitWinnerResults('losail')

    expect(sleep).toHaveBeenCalledWith(30_000)
  })

  it('does not retry when the fetch itself throws', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('network down')
    })
    const sleep = vi.fn(async () => {})
    const client = createJolpicaClient({ fetchImpl, sleep, maxRetries: 3 })

    await expect(client.getRaceSchedule(2026)).rejects.toThrow('network down')
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(sleep).not.toHaveBeenCalled()
  })

  it('stops retrying when a later attempt fails with a non-429 status', async () => {
    const fetchImpl = createSequenceFetch([
      httpResponse({ status: 429 }),
      httpResponse({ status: 500 }),
    ])
    const sleep = vi.fn(async () => {})
    const client = createJolpicaClient({
      fetchImpl,
      sleep,
      maxRetries: 4,
      baseDelayMs: 100,
      maxDelayMs: 30_000,
    })

    await expect(client.getCircuitWinnerResults('losail')).rejects.toThrow('Jolpica request failed: 500')
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    expect(sleep).toHaveBeenCalledTimes(1)
  })
})

function httpResponse({ status = 200, payload = { MRData: {} }, headers = {} } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(headers),
    json: async () => payload,
  }
}

function createSequenceFetch(responses) {
  const queue = [...responses]
  return vi.fn(async () => {
    const next = queue.shift()
    if (!next) {
      throw new Error('unexpected extra Jolpica request')
    }
    return next
  })
}

function expectUserAgentOnEveryCall(fetchImpl) {
  expect(fetchImpl.mock.calls.length).toBeGreaterThan(0)
  for (const [url, init] of fetchImpl.mock.calls) {
    expect(url).toEqual(expect.any(String))
    expect(init).toEqual({
      headers: {
        'User-Agent': expectedUserAgent,
      },
    })
  }
}
