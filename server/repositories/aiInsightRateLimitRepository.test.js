import { describe, expect, it, vi } from 'vitest'
import { createAiInsightRateLimitRepository } from './aiInsightRateLimitRepository.js'

describe('AI insight rate limit repository', () => {
  it('increments a hashed IP window atomically and never writes the raw IP', async () => {
    const query = vi.fn(async () => [{ request_count: 1 }])
    const repository = createAiInsightRateLimitRepository(query)

    const result = await repository.consume({
      clientIp: '203.0.113.10',
      salt: 'rate-salt',
      perIpLimit: 3,
      windowSeconds: 3600,
      globalDailyLimit: 30,
      cleanupRandom: () => 1,
    })

    expect(result).toEqual({ allowed: true, retryAfterSeconds: expect.any(Number) })
    expect(query).toHaveBeenCalled()
    const serializedCalls = JSON.stringify(query.mock.calls)
    expect(serializedCalls).not.toContain('203.0.113.10')
    expect(query.mock.calls[0][1][0]).toBe('ip')
    expect(query.mock.calls[0][1][1]).toMatch(/^[a-f0-9]{64}$/)
    expect(query.mock.calls[1][1][0]).toBe('global')
    expect(query.mock.calls[1][1][1]).toBe('all')
  })

  it('returns a denied result when the IP or global window exceeds the limit', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce([{ request_count: 4 }])
    const repository = createAiInsightRateLimitRepository(query)

    await expect(
      repository.consume({
        clientIp: '203.0.113.10',
        salt: 'rate-salt',
        perIpLimit: 3,
        windowSeconds: 3600,
        globalDailyLimit: 30,
        cleanupRandom: () => 1,
      }),
    ).resolves.toMatchObject({ allowed: false, scope: 'ip' })
    expect(query).toHaveBeenCalledTimes(1)
  })

  it('denies the request when the global daily window exceeds the limit', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce([{ request_count: 1 }])
      .mockResolvedValueOnce([{ request_count: 31 }])
    const repository = createAiInsightRateLimitRepository(query)

    await expect(
      repository.consume({
        clientIp: '203.0.113.10',
        salt: 'rate-salt',
        perIpLimit: 3,
        windowSeconds: 3600,
        globalDailyLimit: 30,
        cleanupRandom: () => 1,
      }),
    ).resolves.toMatchObject({ allowed: false, scope: 'global' })
  })

  it('propagates storage failures so the caller can fail closed', async () => {
    const repository = createAiInsightRateLimitRepository(async () => {
      throw new Error('relation does not exist')
    })

    await expect(
      repository.consume({
        clientIp: '203.0.113.10',
        salt: 'rate-salt',
        perIpLimit: 3,
        windowSeconds: 3600,
        globalDailyLimit: 30,
      }),
    ).rejects.toThrow('relation does not exist')
  })
})
