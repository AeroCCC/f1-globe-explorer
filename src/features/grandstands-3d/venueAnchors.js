import { nearestTrackIndex } from './grandstand3dMath.js'

// 场地地面与分层抬升（相对局部地面），避免共面闪烁。
export const GROUND_ELEVATION_M = 0
export const GROUND_MESH_Y = -0.04
export const GROUND_BOUNDS = { minX: -1000, maxX: 1000, minY: -1150, maxY: 900 }
export const LAYER_Y = {
  ground: 0,
  pave: 0.01,
  gravel: 0.012,
  plazaMid: 0.012,
  plazaCenter: 0.014,
  water: 0.015,
  road: 0.02,
  island: 0.02,
  kerb: 0.03,
  line: 0.036,
  grid: 0.04,
}

export const PLAZA = { cx: 24, cy: -754, inner: 85, mid: 144, outer: 222 }
export const PADDOCK_WATER = [
  [-250, -300],
  [-150, -285],
  [-40, -262],
  [40, -250],
  [30, -200],
  [-90, -175],
  [-210, -215],
  [-260, -270],
]
export const PADDOCK_ISLANDS = [
  { cx: -95, cy: -207, rx: 60, ry: 28 },
  { cx: -30, cy: -220, rx: 58, ry: 34 },
]
export const PADDOCK_BOX = { minX: -239, maxX: 63, minY: -319, maxY: -156 }
export const PIT_SOUTH = [
  [-222.6, -376.8],
  [91.1, -304.1],
]
export const PIT_NORTH = [
  [-229.6, -346.6],
  [84.1, -273.9],
]
export const BRIDGE_INDEX = 505
export const START_INDEX = 517
export const CONTROL_TOWER = { x: 105, y: -285 }
export const SUN_TARGET_ENU = [-15, -360]
export const SUN_DIR_ENU = [-0.22, -0.6, 0.77]
export const GRAVEL_RANGES = [
  [8, 69],
  [92, 154],
  [272, 320],
  [436, 451],
]
export const LOTUS_STAND_IDS = ['shanghai-h', 'shanghai-k']
export const COLUMN_SINK_M = 0.3
export const BASE_SINK_M = 0.2

export function groundElevationAt() {
  return GROUND_ELEVATION_M
}

export function layerElevation(layer) {
  return GROUND_ELEVATION_M + (LAYER_Y[layer] ?? 0)
}

export function plazaSouthY() {
  return PLAZA.cy - PLAZA.outer
}

export function pointInPolygon(point, polygon) {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const [xi, yi] = polygon[i]
    const [xj, yj] = polygon[j]
    const hit = yi > point[1] !== yj > point[1] && point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi || 1e-9) + xi
    if (hit) inside = !inside
  }
  return inside
}

export function minDistanceToTrack(points, samples) {
  let min = Infinity
  for (const sample of samples) {
    min = Math.min(min, nearestTrackIndex(points, sample).distance)
  }
  return min
}

export function sampleRing(cx, cy, radius, count = 72) {
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2
    return [cx + Math.cos(a) * radius, cy + Math.sin(a) * radius]
  })
}

export function samplePolygonEdges(polygon, step = 8) {
  const samples = []
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i]
    const b = polygon[(i + 1) % polygon.length]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const n = Math.max(1, Math.ceil(len / step))
    for (let s = 0; s <= n; s += 1) {
      const t = s / n
      samples.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
    }
  }
  return samples
}

function inIsland(x, y) {
  return PADDOCK_ISLANDS.some((island) => {
    const dx = (x - island.cx) / island.rx
    const dy = (y - island.cy) / island.ry
    return dx * dx + dy * dy <= 1.05
  })
}

// 围场小屋避开水面与湖心岛，并保证距赛道 ≥ 60 m。
export function listPaddockHuts(points) {
  const huts = []
  for (let x = PADDOCK_BOX.minX + 10; x <= PADDOCK_BOX.maxX - 10; x += 22) {
    for (let y = PADDOCK_BOX.minY + 8; y <= PADDOCK_BOX.maxY - 8; y += 18) {
      if (pointInPolygon([x, y], PADDOCK_WATER) || inIsland(x, y)) continue
      if (nearestTrackIndex(points, [x, y]).distance < 60) continue
      huts.push({ x, y, w: 14, d: 10, h: 5.5 })
      if (huts.length >= 24) return huts
    }
  }
  return huts
}

export function uniqueStandScreens(pack) {
  const screens = new Map()
  for (const stand of pack?.grandstands ?? []) {
    for (const screen of stand.view3d?.screens ?? []) screens.set(screen.id, screen)
  }
  return [...screens.values()]
}

export function groundContainsPlazaSouth() {
  return plazaSouthY() >= GROUND_BOUNDS.minY && plazaSouthY() <= GROUND_BOUNDS.maxY
}
