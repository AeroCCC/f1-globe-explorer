export const QUALITY_TIERS = {
  high: {
    id: 'high',
    label: '高',
    dpr: 1.5,
    carCount: 5,
    fence: 'texture',
    barriers: 'all',
    shadows: true,
    shadowMapSize: 2048,
    skyTextureSize: [1024, 512],
    lotusSegments: 24,
    lotusRibs: 12,
    lotusCables: true,
    parking: true,
    hutShadows: true,
  },
  medium: {
    id: 'medium',
    label: '中',
    dpr: 1.5,
    carCount: 4,
    fence: 'texture',
    barriers: 'visible',
    shadows: true,
    shadowMapSize: 1024,
    skyTextureSize: [1024, 512],
    lotusSegments: 16,
    lotusRibs: 12,
    lotusCables: false,
    parking: true,
    hutShadows: false,
  },
  low: {
    id: 'low',
    label: '低',
    dpr: 1,
    carCount: 3,
    fence: 'simple',
    barriers: 'simple',
    shadows: false,
    shadowMapSize: 0,
    skyTextureSize: [512, 256],
    lotusSegments: 10,
    lotusRibs: 8,
    lotusCables: false,
    parking: false,
    hutShadows: false,
  },
}

export function resolveQualityTier(tierId) {
  return QUALITY_TIERS[tierId] ?? QUALITY_TIERS.medium
}

export function nextLowerQuality(tierId) {
  if (tierId === 'high') return 'medium'
  if (tierId === 'medium') return 'low'
  return 'low'
}

// 移动端（粗指针或窄屏）从中档起步，桌面端从高档起步。
export function getInitialQualityPreset(media = typeof window === 'undefined' ? undefined : window) {
  const coarse = Boolean(media?.matchMedia?.('(pointer: coarse)')?.matches)
  const narrow = Number(media?.innerWidth) > 0 && media.innerWidth < 768
  return coarse || narrow ? 'medium' : 'high'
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
