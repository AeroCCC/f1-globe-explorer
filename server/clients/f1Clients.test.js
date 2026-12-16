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
  })
})
