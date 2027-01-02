import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// 线上剩余未预热的 13 站；按赛历顺序串行处理，避免并发打满生成队列。
export const DEFAULT_WARMUP_CIRCUIT_IDS = [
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
]

const DEFAULT_DELAY_MS = 1000
const GET_TIMEOUT_MS = 8000
const POST_TIMEOUT_MS = 125000

export function parseWarmupArgs(argv = process.argv.slice(2), env = process.env) {
  const options = {
    dryRun: false,
    verifyOnly: false,
    baseUrl: String(env.AI_WARMUP_BASE_URL ?? env.VITE_API_BASE_URL ?? '').trim(),
    delayMs: DEFAULT_DELAY_MS,
    adminToken: String(env.AI_INSIGHT_ADMIN_TOKEN ?? '').trim(),
  }

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--dry-run') {
      options.dryRun = true
      continue
    }
    if (arg === '--verify-only') {
      options.verifyOnly = true
      continue
    }
    if (arg === '--base-url') {
      // 缺值或把下一个 flag 当成 URL，都会让脚本误跑真实 POST。
      options.baseUrl = readFlagValue(argv, index, '--base-url')
      index += 1
      continue
    }
    if (arg === '--delay-ms') {
      options.delayMs = Number(readFlagValue(argv, index, '--delay-ms'))
      index += 1
      continue
    }
    if (arg === '--token') {
      // CLI 令牌只进入请求头，禁止写入日志。
      options.adminToken = readFlagValue(argv, index, '--token')
      index += 1
      continue
    }

    throw new Error(`未知参数：${arg}`)
  }

  if (!Number.isFinite(options.delayMs) || options.delayMs < 0) {
    throw new Error('--delay-ms 必须是大于等于 0 的数字')
  }

  return options
}

function readFlagValue(argv, index, flag) {
  const value = String(argv[index + 1] ?? '').trim()
  if (!value || value.startsWith('--')) {
    throw new Error(`${flag} 缺少有效参数值`)
  }
  return value
}

export async function warmupAiInsightCache({
  circuitIds = DEFAULT_WARMUP_CIRCUIT_IDS,
  baseUrl,
  dryRun = false,
  verifyOnly = false,
  fetchImpl = fetch,
  sleep = delay,
  delayMs = DEFAULT_DELAY_MS,
  adminToken = '',
  log = console.log,
} = {}) {
  const normalizedBaseUrl = normalizeBaseUrl(baseUrl)
  const resolvedAdminToken = String(adminToken ?? '').trim()
  const summary = {
    dryRun,
    verifyOnly,
    skippedCached: [],
    wouldGenerate: [],
    generated: [],
    verified: [],
    failed: [],
  }

  for (let index = 0; index < circuitIds.length; index += 1) {
    const circuitId = circuitIds[index]
    try {
      const preview = await requestInsight(fetchImpl, normalizedBaseUrl, circuitId, 'GET')
      if (preview.cached === true) {
        summary.skippedCached.push(circuitId)
        summary.verified.push(circuitId)
        log(`${circuitId}: cached`)
      } else if (dryRun || verifyOnly) {
        summary.wouldGenerate.push(circuitId)
        log(`${circuitId}: cached=false${dryRun ? ' (dry-run, skip POST)' : ''}`)
        if (verifyOnly) {
          summary.failed.push({ circuitId, message: 'cache miss' })
        }
      } else {
        if (!resolvedAdminToken) {
          throw new Error('缺少 AI_INSIGHT_ADMIN_TOKEN，无法预热未缓存站点')
        }
        // 仅对未命中缓存的站点顺序 POST，并附带管理令牌；日志不得打印令牌。
        await requestInsight(fetchImpl, normalizedBaseUrl, circuitId, 'POST', resolvedAdminToken)
        const verified = await requestInsight(fetchImpl, normalizedBaseUrl, circuitId, 'GET')
        if (verified.cached !== true) {
          throw new Error('POST 完成后 GET 仍未命中缓存')
        }
        summary.generated.push(circuitId)
        summary.verified.push(circuitId)
        log(`${circuitId}: generated and cached`)
      }
    } catch (error) {
      summary.failed.push({ circuitId, message: error.message })
      log(`${circuitId}: failed (${error.message})`)
    }

    if (index < circuitIds.length - 1 && delayMs > 0) {
      await sleep(delayMs)
    }
  }

  return summary
}

async function requestInsight(fetchImpl, baseUrl, circuitId, method, adminToken = '') {
  const timeoutMs = method === 'POST' ? POST_TIMEOUT_MS : GET_TIMEOUT_MS
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const headers = {}
  if (method === 'POST' && adminToken) {
    headers['X-AI-Insight-Token'] = adminToken
  }

  try {
    const response = await fetchImpl(`${baseUrl}/api/circuits/${encodeURIComponent(circuitId)}/ai-insight`, {
      method,
      headers,
      signal: controller.signal,
    })
    let body
    try {
      body = await response.json()
    } catch (error) {
      throw new Error(error.message || `HTTP ${response.status} 返回了非 JSON 响应`, { cause: error })
    }
    if (!response.ok || body?.ok === false) {
      throw new Error(body?.error?.message ?? `HTTP ${response.status}`)
    }
    return body.data ?? {}
  } finally {
    clearTimeout(timer)
  }
}

function normalizeBaseUrl(baseUrl) {
  const value = String(baseUrl ?? '').trim().replace(/\/+$/, '')
  if (!value) {
    throw new Error('请通过 --base-url 或 AI_WARMUP_BASE_URL 提供 API 根地址')
  }
  return value
}

function delay(ms) {
  return new Promise((resolveDelay) => {
    setTimeout(resolveDelay, ms)
  })
}

async function main() {
  try {
    const options = parseWarmupArgs()
    const summary = await warmupAiInsightCache(options)
    console.log(JSON.stringify(summary, null, 2))
    if (summary.failed.length > 0) {
      process.exitCode = 1
    }
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  await main()
}
