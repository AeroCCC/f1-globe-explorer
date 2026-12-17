import { createRequire } from 'node:module'

const JOLPICA_BASE_URL = 'https://api.jolpi.ca/ergast/f1'
const { name, version } = createRequire(import.meta.url)('../../package.json')
const JOLPICA_USER_AGENT = `${name}/${version}`

// Additional attempts after the first 429. Four total requests, then the error surfaces.
const DEFAULT_MAX_429_RETRIES = 3
const DEFAULT_RETRY_BASE_DELAY_MS = 500
const DEFAULT_RETRY_MAX_DELAY_MS = 30_000

export function createJolpicaClient({
  fetchImpl = fetch,
  baseUrl = JOLPICA_BASE_URL,
  sleep = delay,
  now = Date.now,
  maxRetries = DEFAULT_MAX_429_RETRIES,
  baseDelayMs = DEFAULT_RETRY_BASE_DELAY_MS,
  maxDelayMs = DEFAULT_RETRY_MAX_DELAY_MS,
} = {}) {
  const request = (url) =>
    fetchJson(fetchImpl, url, {
      sleep,
      now,
      maxRetries,
      baseDelayMs,
      maxDelayMs,
    })

  return {
    async getRaceSchedule(season) {
      return request(`${baseUrl}/${season}.json`)
    },
    async getCircuitWinnerResults(circuitId, { limit = 100, offset = 0 } = {}) {
      const params = new URLSearchParams({
        limit: String(limit),
        offset: String(offset),
      })
      return request(`${baseUrl}/circuits/${circuitId}/results/1.json?${params}`)
    },
  }
}

function delay(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

async function fetchJson(fetchImpl, url, { sleep, now, maxRetries, baseDelayMs, maxDelayMs }) {
  let retriesUsed = 0

  while (true) {
    // Jolpica's Cloudflare edge returns an empty 403 for Node's default User-Agent ("node").
    const response = await fetchImpl(url, {
      headers: {
        'User-Agent': JOLPICA_USER_AGENT,
      },
    })

    if (response.ok) {
      return response.json()
    }

    if (response.status !== 429 || retriesUsed >= maxRetries) {
      throw new Error(`Jolpica request failed: ${response.status}`)
    }

    const waitMs = retryDelayMs(response, {
      retryIndex: retriesUsed,
      now,
      baseDelayMs,
      maxDelayMs,
    })
    retriesUsed += 1
    if (waitMs > 0) {
      await sleep(waitMs)
    }
  }
}

function retryDelayMs(response, { retryIndex, now, baseDelayMs, maxDelayMs }) {
  const retryAfterMs = parseRetryAfterMs(readHeader(response, 'retry-after'), now())
  if (retryAfterMs == null) {
    return Math.min(baseDelayMs * 2 ** retryIndex, maxDelayMs)
  }

  return Math.min(Math.max(0, retryAfterMs), maxDelayMs)
}

function readHeader(response, name) {
  const headers = response?.headers
  if (!headers || typeof headers.get !== 'function') {
    return null
  }

  return headers.get(name)
}

// Retry-After is either delta-seconds or an HTTP-date (RFC 9110).
function parseRetryAfterMs(value, nowMs) {
  if (value == null) {
    return null
  }

  const text = String(value).trim()
  if (!text) {
    return null
  }

  if (/^\d+(\.\d+)?$/.test(text)) {
    return Number(text) * 1000
  }

  const dateMs = Date.parse(text)
  if (Number.isNaN(dateMs)) {
    return null
  }

  return Math.max(0, dateMs - nowMs)
}
