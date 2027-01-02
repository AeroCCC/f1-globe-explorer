export const QUALITY_TIERS = {
  high: { id: 'high', label: '高', dpr: 1.5, carCount: 5, fence: 'texture', barriers: 'all' },
  medium: { id: 'medium', label: '中', dpr: 1.5, carCount: 4, fence: 'texture', barriers: 'visible' },
  low: { id: 'low', label: '低', dpr: 1, carCount: 3, fence: 'simple', barriers: 'simple' },
}

export function resolveQualityTier(tierId) {
  return QUALITY_TIERS[tierId] ?? QUALITY_TIERS.medium
}

export function nextLowerQuality(tierId) {
  if (tierId === 'high') return 'medium'
  if (tierId === 'medium') return 'low'
  return 'low'
}

// 连续掉帧时自动降一档；低档不再下降。
export function createFrameDropMonitor({ thresholdMs = 34, streak = 18, warmupFrames = 90 } = {}) {
  let slow = 0
  let seen = 0
  return {
    push(deltaMs) {
      seen += 1
      if (seen <= warmupFrames) return false
      if (deltaMs >= thresholdMs) slow += 1
      else slow = Math.max(0, slow - 1)
      if (slow >= streak) {
        slow = 0
        return true
      }
      return false
    },
    reset() {
      slow = 0
      seen = 0
    },
  }
}
