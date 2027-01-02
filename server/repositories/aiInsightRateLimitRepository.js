import { hashRateLimitKey } from '../services/aiInsightAccess.js'

const INCREMENT_SQL = `
INSERT INTO ai_insight_rate_limits (scope, key_hash, window_start, request_count)
VALUES ($1, $2, to_timestamp(floor(extract(epoch from now()) / $3) * $3), 1)
ON CONFLICT (scope, key_hash, window_start)
DO UPDATE SET request_count = ai_insight_rate_limits.request_count + 1, updated_at = NOW()
RETURNING request_count
`

export function createAiInsightRateLimitRepository(query) {
  return {
    async consume({
      clientIp,
      salt,
      perIpLimit,
      windowSeconds,
      globalDailyLimit,
      cleanupRandom = Math.random,
    }) {
      // IP 只以加盐哈希入库，不保存明文地址。
      const ipKeyHash = hashRateLimitKey(salt, clientIp || 'unknown')
      const ipCount = await incrementWindow(query, 'ip', ipKeyHash, windowSeconds)
      if (ipCount > perIpLimit) {
        return {
          allowed: false,
          scope: 'ip',
          retryAfterSeconds: remainingWindowSeconds(windowSeconds),
        }
      }

      const globalCount = await incrementWindow(query, 'global', 'all', 86400)
      if (globalCount > globalDailyLimit) {
        return {
          allowed: false,
          scope: 'global',
          retryAfterSeconds: remainingWindowSeconds(86400),
        }
      }

      if (cleanupRandom() < 0.01) {
        await query(`DELETE FROM ai_insight_rate_limits WHERE window_start < NOW() - INTERVAL '2 days'`)
      }

      return {
        allowed: true,
        retryAfterSeconds: remainingWindowSeconds(windowSeconds),
      }
    },
  }
}

async function incrementWindow(query, scope, keyHash, windowSeconds) {
  const rows = await query(INCREMENT_SQL, [scope, keyHash, windowSeconds])
  return Number(rows?.[0]?.request_count ?? 0)
}

function remainingWindowSeconds(windowSeconds) {
  const nowSeconds = Math.floor(Date.now() / 1000)
  const windowStart = Math.floor(nowSeconds / windowSeconds) * windowSeconds
  return Math.max(1, windowStart + windowSeconds - nowSeconds)
}
