// 坐标约定：layout ENU 为 x 东、y 北；Three.js 右手系映射为 (x, elevation, -y)。
import { sliceClosedRange } from '../circuit-layouts/circuitLayoutMath.js'

export const TRACK_HALF_WIDTH_M = 7
export const KERB_WIDTH_M = 1.2
export const RUNOFF_WIDTH_M = 8
export const DEFAULT_EYE_SEATED_M = 1.15
export const DEFAULT_EYE_STANDING_M = 1.65
export const PITCH_LIMIT_RAD = (85 * Math.PI) / 180
export const CLASS_SPEED_KMH = {
  straight: 315,
  medium: 210,
  heavy: 95,
}

export function enuToThree(x, y, elevation = 0) {
  return [x, elevation, -y]
}

export function wrapIndex(index, length) {
  return ((index % length) + length) % length
}

export function tangentAt(points, index) {
  const count = points.length
  const prev = points[wrapIndex(index - 1, count)]
  const next = points[wrapIndex(index + 1, count)]
  const tx = next[0] - prev[0]
  const ty = next[1] - prev[1]
  const length = Math.hypot(tx, ty) || 1
  return [tx / length, ty / length]
}

// 顺时针前进时，左侧法线为切线逆时针旋转 90°。
export function leftNormalAt(points, index) {
  const [tx, ty] = tangentAt(points, index)
  return [-ty, tx]
}

export function sideNormalAt(points, index, side) {
  const [lx, ly] = leftNormalAt(points, index)
  return side === 'right' ? [-lx, -ly] : [lx, ly]
}

export function nearestTrackIndex(points, point) {
  let best = 0
  let bestD = Infinity
  for (let i = 0; i < points.length; i += 1) {
    const d = Math.hypot(points[i][0] - point[0], points[i][1] - point[1])
    if (d < bestD) {
      bestD = d
      best = i
    }
  }
  return { index: best, distance: bestD }
}

export function detectSide(points, point) {
  const { index } = nearestTrackIndex(points, point)
  const [nx, ny] = leftNormalAt(points, index)
  const vx = point[0] - points[index][0]
  const vy = point[1] - points[index][1]
  return vx * nx + vy * ny >= 0 ? 'left' : 'right'
}

function cosineLerp(a, b, t) {
  const smooth = 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, t)))
  return a + (b - a) * smooth
}

function rangeProgress(index, start, end, count) {
  const from = wrapIndex(start, count)
  const to = wrapIndex(end, count)
  const span = from <= to ? to - from : count - from + to
  if (span <= 0) return 0
  const delta = from <= index || from > to ? (index >= from ? index - from : count - from + index) : index - from
  return Math.min(1, Math.max(0, delta / span))
}

// 主直道低位 → T1 爬升 → T2 达峰 → T3–T4 回落，余弦平滑，限制相邻坡度。
export function buildTrackElevation(points, elevationProfile = {}) {
  const count = points.length
  const peak = elevationProfile.peakElevationM ?? 6.74
  const climbStart = elevationProfile.climbStartIndex ?? 0
  const peakIndex = elevationProfile.peakIndex ?? 34
  const fallEnd = elevationProfile.fallEndIndex ?? 69
  const maxUp = elevationProfile.maxUphillGrade ?? 0.03
  const maxDown = elevationProfile.maxDownhillGrade ?? 0.08

  const paint = (startIndex) => {
    const next = Array.from({ length: count }, () => elevationProfile.baseElevationM ?? 0)
    for (let i = 0; i < count; i += 1) {
      const climbing = indexInClosedRange(i, startIndex, peakIndex, count)
      const falling = indexInClosedRange(i, peakIndex, fallEnd, count)
      if (climbing) {
        next[i] = cosineLerp(0, peak, rangeProgress(i, startIndex, peakIndex, count))
      } else if (falling) {
        next[i] = cosineLerp(peak, 0, rangeProgress(i, peakIndex, fallEnd, count))
      }
    }
    return next
  }

  const clampGrades = (values) => {
    for (let pass = 0; pass < 8; pass += 1) {
      for (let i = 0; i < count; i += 1) {
        const next = wrapIndex(i + 1, count)
        const dist = Math.hypot(points[next][0] - points[i][0], points[next][1] - points[i][1]) || 10
        const delta = values[next] - values[i]
        const upLimit = dist * maxUp
        const downLimit = dist * maxDown
        if (delta > upLimit) values[next] = values[i] + upLimit
        if (delta < -downLimit) values[next] = values[i] - downLimit
      }
    }
  }

  // 余弦爬升中段可能超过 3%；先夹紧，不够峰高再向前拉长爬升段，避免事后放大坡度。
  let start = climbStart
  let elevation = paint(start)
  clampGrades(elevation)
  while (Math.max(...elevation) < peak - 0.02 && start !== peakIndex) {
    start = wrapIndex(start - 1, count)
    elevation = paint(start)
    clampGrades(elevation)
    if (start === 0 && climbStart !== 0) break
  }
  clampGrades(elevation)
  return elevation
}

export function indexInClosedRange(index, start, end, count) {
  const from = wrapIndex(start, count)
  const to = wrapIndex(end, count)
  if (from <= to) return index >= from && index <= to
  return index >= from || index <= to
}

export function maxAdjacentGrade(points, elevation) {
  let max = 0
  for (let i = 0; i < points.length; i += 1) {
    const next = wrapIndex(i + 1, points.length)
    const dist = Math.hypot(points[next][0] - points[i][0], points[next][1] - points[i][1]) || 1
    max = Math.max(max, Math.abs(elevation[next] - elevation[i]) / dist)
  }
  return max
}

export function maxUphillGrade(points, elevation) {
  let max = 0
  for (let i = 0; i < points.length; i += 1) {
    const next = wrapIndex(i + 1, points.length)
    const dist = Math.hypot(points[next][0] - points[i][0], points[next][1] - points[i][1]) || 1
    max = Math.max(max, (elevation[next] - elevation[i]) / dist)
  }
  return max
}

export function maxDownhillGrade(points, elevation) {
  let max = 0
  for (let i = 0; i < points.length; i += 1) {
    const next = wrapIndex(i + 1, points.length)
    const dist = Math.hypot(points[next][0] - points[i][0], points[next][1] - points[i][1]) || 1
    max = Math.max(max, (elevation[i] - elevation[next]) / dist)
  }
  return max
}

export function grassLevelLabel(level) {
  if (level === 'bottom') return '坡底'
  if (level === 'top') return '坡顶'
  return '坡中'
}

export function formatStandHudTitle(stand, section, row) {
  if (stand?.view3d?.kind === 'grass') {
    return `${stand.shortName} · ${grassLevelLabel(row)}`
  }
  return `${stand?.shortName ?? ''} · ${section} 区 · ${row} 排`
}

export function standPolyline(points, anchorRange) {
  return sliceClosedRange(points, anchorRange[0], anchorRange[1])
}

export function interpolateStandSample(points, elevations, anchorRange, t) {
  const slice = standPolyline(points, anchorRange)
  if (slice.length === 1) {
    const index = wrapIndex(anchorRange[0], points.length)
    return { point: slice[0], elevation: elevations[index] ?? 0, index, local: 0 }
  }
  const clamped = Math.min(1, Math.max(0, t))
  const scaled = clamped * (slice.length - 1)
  const local = Math.min(slice.length - 2, Math.floor(scaled))
  const frac = scaled - local
  const a = slice[local]
  const b = slice[local + 1]
  const point = [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac]
  const start = wrapIndex(anchorRange[0], points.length)
  const index = wrapIndex(start + local, points.length)
  const nextIndex = wrapIndex(index + 1, points.length)
  const elevation = (elevations[index] ?? 0) * (1 - frac) + (elevations[nextIndex] ?? 0) * frac
  return { point, elevation, index, local }
}

export function sectionT(view3d, sectionId) {
  const sections = view3d?.sections ?? []
  const found = sections.find((item) => String(item.id) === String(sectionId))
  if (found && Number.isFinite(found.t)) return found.t
  if (!sections.length) return 0.5
  const index = Math.max(0, sections.findIndex((item) => String(item.id) === String(sectionId)))
  return sections.length === 1 ? 0.5 : index / (sections.length - 1)
}

export function clampRow(view3d, row) {
  if (view3d?.kind === 'grass') {
    const levels = view3d.slopeLevels ?? ['bottom', 'middle', 'top']
    if (levels.includes(row)) return row
    return levels[1] ?? 'middle'
  }
  const min = view3d?.rows?.min ?? 1
  const max = view3d?.rows?.max ?? 1
  const numeric = Number(row)
  if (!Number.isFinite(numeric)) return min
  return Math.min(max, Math.max(min, Math.round(numeric)))
}

export function grassLevelOffset(level) {
  if (level === 'top') return 1
  if (level === 'bottom') return 0
  return 0.5
}

export function eyeHeightForStand(view3d, defaults, row, standing = false) {
  const seated = defaults?.eyeHeightSeatedM ?? DEFAULT_EYE_SEATED_M
  const standingH = defaults?.eyeHeightStandingM ?? DEFAULT_EYE_STANDING_M
  const eye = standing || view3d?.kind === 'grass' ? standingH : seated
  if (view3d?.kind === 'grass') {
    const rise = view3d.slopeRiseM ?? { bottom: 0.4, middle: 1.8, top: 3.2 }
    return (view3d.baseElevation ?? 0) + (rise[row] ?? rise.middle ?? 1.8) + eye
  }
  const resolvedRow = clampRow(view3d, row)
  return (view3d.baseElevation ?? 0) + (resolvedRow - 1) * (view3d.riserHeight ?? 0.45) + eye
}

export function seatDepthOffset(view3d, row) {
  if (view3d?.kind === 'grass') {
    const extra = view3d.slopeDepthM ?? 18
    return extra * grassLevelOffset(row)
  }
  const resolvedRow = clampRow(view3d, row)
  return (resolvedRow - 1) * (view3d.treadDepth ?? 0.82)
}

// 由分区、区号、排出第一人称视点；面向最近赛道点。
export function resolveSeatPose({
  points,
  elevations,
  view3d,
  defaults,
  section,
  row,
  standing = false,
}) {
  const t = sectionT(view3d, section)
  const sample = interpolateStandSample(points, elevations, view3d.anchorRange, t)
  const normal = sideNormalAt(points, sample.index, view3d.side)
  const depth = (view3d.setbackMeters ?? 20) + seatDepthOffset(view3d, row)
  const x = sample.point[0] + normal[0] * depth
  const y = sample.point[1] + normal[1] * depth
  const trackElevation = sample.elevation
  const height = trackElevation + eyeHeightForStand(view3d, defaults, row, standing)
  const lookX = sample.point[0]
  const lookY = sample.point[1]
  // Three.js 前向为 -Z；用三维向量求 yaw，保证看台面向赛道。
  const threePos = enuToThree(x, y, height)
  const threeLook = enuToThree(lookX, lookY, trackElevation + 1.2)
  const dx = threeLook[0] - threePos[0]
  const dz = threeLook[2] - threePos[2]
  const lookYaw = Math.atan2(dx, dz)
  return {
    enu: [x, y],
    three: threePos,
    lookThree: threeLook,
    yaw: lookYaw,
    pitch: -0.08,
    height,
    trackDistance: Math.hypot(x - lookX, y - lookY),
    trackIndex: sample.index,
  }
}

export function nearestTrackDistanceM(points, enuPoint) {
  return nearestTrackIndex(points, enuPoint).distance
}

export function readSeatPose(layout, pack, standId, section, row) {
  const elevations = buildTrackElevation(layout.points, pack.view3dDefaults?.elevationProfile)
  const stand = pack.grandstands.find((item) => item.id === standId) ?? pack.grandstands[0]
  return resolveSeatPose({
    points: layout.points,
    elevations,
    view3d: stand.view3d,
    defaults: pack.view3dDefaults,
    section,
    row,
  })
}

export function relativeScreenBearing(cameraThree, lookYaw, screenThree) {
  const dx = screenThree[0] - cameraThree[0]
  const dz = screenThree[2] - cameraThree[2]
  const targetYaw = Math.atan2(dx, dz)
  let delta = targetYaw - lookYaw
  while (delta > Math.PI) delta -= Math.PI * 2
  while (delta < -Math.PI) delta += Math.PI * 2
  const deg = (delta * 180) / Math.PI
  if (deg >= -22 && deg <= 22) return '正前'
  if (deg > 22 && deg <= 67) return '右前'
  if (deg < -22 && deg >= -67) return '左前'
  if (deg > 67 && deg <= 112) return '右'
  if (deg < -67 && deg >= -112) return '左'
  if (deg > 112 && deg <= 157) return '右后'
  if (deg < -112 && deg >= -157) return '左后'
  return '后方'
}

export function visibleCornerLabels(stand) {
  const ids = stand?.visibleSegmentIds ?? []
  const labels = {
    SEG_MAIN_STRAIGHT: '主直道',
    SEG_T1_T4: 'T1–T4',
    SEG_T5_T7: 'T5–T7',
    SEG_T8_T10: 'T8–T10',
    SEG_T11_T13: 'T11–T13',
    SEG_BACK_STRAIGHT: '后直道',
    SEG_T14_T15: 'T14–T15',
    SEG_T16: 'T16',
  }
  return ids.map((id) => labels[id] ?? id)
}

export function classSpeedMps(className) {
  const kmh = CLASS_SPEED_KMH[className] ?? CLASS_SPEED_KMH.medium
  return kmh / 3.6
}

export function clampPitch(pitch) {
  return Math.min(PITCH_LIMIT_RAD, Math.max(-PITCH_LIMIT_RAD, pitch))
}

export function clampFov(fov) {
  return Math.min(80, Math.max(40, fov))
}

export function prefersReducedMotion(media = typeof window === 'undefined' ? undefined : window) {
  return Boolean(media?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)
}
