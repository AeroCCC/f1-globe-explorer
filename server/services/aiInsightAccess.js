import { createHash, timingSafeEqual } from 'node:crypto'
import { ApiError } from '../http/apiResponse.js'

const DEFAULT_RATE_LIMIT_PER_IP = 3
const DEFAULT_RATE_WINDOW_SECONDS = 3600
const DEFAULT_RATE_LIMIT_GLOBAL_DAILY = 30

export function isPublicGenerationEnabled(env = process.env) {
  return env.AI_INSIGHT_PUBLIC_GENERATE === 'true'
}

export function resolveAiInsightAccessConfig(env = process.env) {
  return {
    adminToken: String(env.AI_INSIGHT_ADMIN_TOKEN ?? '').trim(),
    publicGenerate: isPublicGenerationEnabled(env),
    rateSalt: String(env.AI_INSIGHT_RATE_SALT ?? '').trim(),
    perIpLimit: parsePositiveInt(env.AI_INSIGHT_RATE_LIMIT_PER_IP, DEFAULT_RATE_LIMIT_PER_IP),
    windowSeconds: parsePositiveInt(env.AI_INSIGHT_RATE_WINDOW_SECONDS, DEFAULT_RATE_WINDOW_SECONDS),
    globalDailyLimit: parsePositiveInt(env.AI_INSIGHT_RATE_LIMIT_GLOBAL_DAILY, DEFAULT_RATE_LIMIT_GLOBAL_DAILY),
  }
}

export function tokensMatch(providedToken, expectedToken) {
  const expected = String(expectedToken ?? '')
  if (!expected) {
    return false
  }

  // 先做 SHA-256，保证两侧长度一致，再用 timingSafeEqual 做常量时间比较。
  const providedDigest = createHash('sha256').update(String(providedToken ?? ''), 'utf8').digest()
  const expectedDigest = createHash('sha256').update(expected, 'utf8').digest()
  return timingSafeEqual(providedDigest, expectedDigest)
}

export function hashRateLimitKey(salt, clientIp) {
  return createHash('sha256').update(`${salt}:${clientIp}`, 'utf8').digest('hex')
}

export function resolveClientIp(req) {
  const forwarded = readHeader(req?.headers, 'x-forwarded-for')
  const forwardedValue = Array.isArray(forwarded) ? forwarded[0] : forwarded
  const firstForwarded = String(forwardedValue ?? '')
    .split(',')[0]
    .trim()
  if (firstForwarded) {
    return firstForwarded
  }

  const realIp = String(readHeader(req?.headers, 'x-real-ip') ?? '').trim()
  return realIp || 'unknown'
}

export function readAdminTokenHeader(req) {
  const header = readHeader(req?.headers, 'x-ai-insight-token')
  const value = Array.isArray(header) ? header[0] : header
  return String(value ?? '').trim()
}

export async function authorizeUncachedGeneration({
  requestToken,
  clientIp = 'unknown',
  env = process.env,
  rateLimitRepository,
} = {}) {
  const config = resolveAiInsightAccessConfig(env)
  const providedToken = String(requestToken ?? '').trim()

  // 正确 Admin Token 始终放行，不受公网开关和限流影响。
  if (config.adminToken && providedToken && tokensMatch(providedToken, config.adminToken)) {
    return { mode: 'admin' }
  }

  if (!config.publicGenerate) {
    // 未配置管理令牌时一律拒绝，避免“空令牌等于放行”。
    if (!config.adminToken || !providedToken) {
      throw new ApiError(403, 'AI_GENERATION_DISABLED', '当前未开放 AI 生成')
    }

    throw new ApiError(401, 'AI_ADMIN_TOKEN_INVALID', 'AI 生成管理令牌无效')
  }

  if (!config.rateSalt || !rateLimitRepository) {
    throw new ApiError(503, 'AI_RATE_LIMIT_UNAVAILABLE', '生成服务暂不可用')
  }

  let decision
  try {
    decision = await rateLimitRepository.consume({
      clientIp: clientIp || 'unknown',
      salt: config.rateSalt,
      perIpLimit: config.perIpLimit,
      windowSeconds: config.windowSeconds,
      globalDailyLimit: config.globalDailyLimit,
    })
  } catch (error) {
    if (error instanceof ApiError) {
      throw error
    }
    // 限流存储故障时拒绝生成，避免数据库异常时失去费用保护。
    throw new ApiError(503, 'AI_RATE_LIMIT_UNAVAILABLE', '生成服务暂不可用')
  }

  if (!decision?.allowed) {
    const retryAfterSeconds = Math.max(1, Number(decision?.retryAfterSeconds) || config.windowSeconds)
    throw new ApiError(429, 'AI_RATE_LIMITED', '当前生成请求较多，请稍后再试', undefined, {
      'Retry-After': String(retryAfterSeconds),
    })
  }

  return { mode: 'public' }
}

function parsePositiveInt(value, fallback) {
  const parsed = Number(value)
  if (Number.isInteger(parsed) && parsed > 0) {
    return parsed
  }
  return fallback
}

function readHeader(source, name) {
  if (!source) {
    return undefined
  }

  if (typeof source.getHeader === 'function') {
    return source.getHeader(name) ?? source.getHeader(name.toLowerCase())
  }

  return source[name] ?? source[name.toLowerCase()]
}
