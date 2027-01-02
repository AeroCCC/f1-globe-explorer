import { createHash, timingSafeEqual } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../http/apiResponse.js'
import {
  authorizeUncachedGeneration,
  hashRateLimitKey,
  isPublicGenerationEnabled,
  resolveClientIp,
  tokensMatch,
} from './aiInsightAccess.js'

const ADMIN_TOKEN = 'test-admin-token-value'

describe('AI insight access control', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('compares admin tokens in constant time after hashing both sides', () => {
    const digestA = createHash('sha256').update(ADMIN_TOKEN).digest()
    const digestB = createHash('sha256').update('other-token').digest()

    expect(digestA).toHaveLength(digestB.length)
    expect(timingSafeEqual(digestA, digestA)).toBe(true)
    expect(tokensMatch(ADMIN_TOKEN, ADMIN_TOKEN)).toBe(true)
    expect(tokensMatch('other-token', ADMIN_TOKEN)).toBe(false)
    expect(tokensMatch('', ADMIN_TOKEN)).toBe(false)
    expect(tokensMatch(ADMIN_TOKEN, '')).toBe(false)
  })

  it('allows a matching admin token without touching the rate limiter', async () => {
    const rateLimitRepository = { consume: vi.fn() }

    await expect(
      authorizeUncachedGeneration({
        requestToken: ADMIN_TOKEN,
        clientIp: '203.0.113.10',
        env: { AI_INSIGHT_ADMIN_TOKEN: ADMIN_TOKEN },
        rateLimitRepository,
      }),
    ).resolves.toEqual({ mode: 'admin' })
    expect(rateLimitRepository.consume).not.toHaveBeenCalled()
  })

  it('rejects a missing token with 403 when public generation is closed', async () => {
    await expect(
      authorizeUncachedGeneration({
        requestToken: '',
        env: { AI_INSIGHT_ADMIN_TOKEN: ADMIN_TOKEN },
      }),
    ).rejects.toMatchObject(new ApiError(403, 'AI_GENERATION_DISABLED', '当前未开放 AI 生成'))
  })

  it('rejects a wrong token with 401 when public generation is closed', async () => {
    await expect(
      authorizeUncachedGeneration({
        requestToken: 'wrong-token',
        env: { AI_INSIGHT_ADMIN_TOKEN: ADMIN_TOKEN },
      }),
    ).rejects.toMatchObject(new ApiError(401, 'AI_ADMIN_TOKEN_INVALID', 'AI 生成管理令牌无效'))
  })

  it('fails closed when AI_INSIGHT_ADMIN_TOKEN is not configured', async () => {
    await expect(
      authorizeUncachedGeneration({
        requestToken: '',
        env: {},
      }),
    ).rejects.toMatchObject(new ApiError(403, 'AI_GENERATION_DISABLED', '当前未开放 AI 生成'))

    await expect(
      authorizeUncachedGeneration({
        requestToken: ADMIN_TOKEN,
        env: {},
      }),
    ).rejects.toMatchObject(new ApiError(403, 'AI_GENERATION_DISABLED', '当前未开放 AI 生成'))
  })

  it('exposes public generation only when AI_INSIGHT_PUBLIC_GENERATE is exactly true', () => {
    expect(isPublicGenerationEnabled({})).toBe(false)
    expect(isPublicGenerationEnabled({ AI_INSIGHT_PUBLIC_GENERATE: 'false' })).toBe(false)
    expect(isPublicGenerationEnabled({ AI_INSIGHT_PUBLIC_GENERATE: 'true' })).toBe(true)
  })

  it('rate-limits public generation and returns 429 with Retry-After after the per-IP window is exceeded', async () => {
    const rateLimitRepository = {
      consume: vi
        .fn()
        .mockResolvedValueOnce({ allowed: true, retryAfterSeconds: 12 })
        .mockResolvedValueOnce({ allowed: false, retryAfterSeconds: 12, scope: 'ip' }),
    }
    const env = {
      AI_INSIGHT_PUBLIC_GENERATE: 'true',
      AI_INSIGHT_RATE_SALT: 'rate-salt',
      AI_INSIGHT_RATE_LIMIT_PER_IP: '1',
    }

    await expect(
      authorizeUncachedGeneration({
        requestToken: '',
        clientIp: '203.0.113.10',
        env,
        rateLimitRepository,
      }),
    ).resolves.toEqual({ mode: 'public' })

    await expect(
      authorizeUncachedGeneration({
        requestToken: '',
        clientIp: '203.0.113.10',
        env,
        rateLimitRepository,
      }),
    ).rejects.toMatchObject({
      statusCode: 429,
      code: 'AI_RATE_LIMITED',
      headers: { 'Retry-After': '12' },
    })
  })

  it('fails closed with 503 when the rate-limit store is unavailable', async () => {
    const rateLimitRepository = {
      consume: vi.fn(async () => {
        throw new Error('neon unavailable')
      }),
    }

    await expect(
      authorizeUncachedGeneration({
        requestToken: '',
        clientIp: '203.0.113.10',
        env: {
          AI_INSIGHT_PUBLIC_GENERATE: 'true',
          AI_INSIGHT_RATE_SALT: 'rate-salt',
        },
        rateLimitRepository,
      }),
    ).rejects.toMatchObject(new ApiError(503, 'AI_RATE_LIMIT_UNAVAILABLE', '生成服务暂不可用'))
  })

  it('hashes client IPs with the configured salt and never stores the raw address', () => {
    const hashed = hashRateLimitKey('rate-salt', '203.0.113.10')

    expect(hashed).toBe(createHash('sha256').update('rate-salt:203.0.113.10').digest('hex'))
    expect(hashed).not.toBe('203.0.113.10')
    expect(hashed).not.toContain('203.0.113.10')
  })

  it('reads the first forwarded IP, then x-real-ip, then falls back to unknown', () => {
    expect(resolveClientIp({ headers: { 'x-forwarded-for': '203.0.113.10, 10.0.0.1' } })).toBe('203.0.113.10')
    expect(resolveClientIp({ headers: { 'x-real-ip': '198.51.100.20' } })).toBe('198.51.100.20')
    expect(resolveClientIp({ headers: {} })).toBe('unknown')
  })
})
