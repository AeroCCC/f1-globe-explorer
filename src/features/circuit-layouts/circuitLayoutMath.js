// 局部米制 ENU 投影与赛道轮廓预处理。运行时与离线脚本共用，不引入投影库。

export const EARTH_RADIUS_M = 6_371_008.8
export const RESAMPLE_SPACING_M = 10
export const CURVATURE_WINDOW_M = 30
export const STRAIGHT_RADIUS_M = 400
export const HEAVY_RADIUS_M = 120
export const MIN_LAYOUT_POINTS = 20

const DEG_TO_RAD = Math.PI / 180

export function toRadians(degrees) {
  return degrees * DEG_TO_RAD
}

// 以原点 (λ0, φ0) 做等距方位近似：x 向东为正，y 向北为正。
// 必须乘 cos(φ0)，否则高纬赛道会被经度差横向拉长。
export function projectLngLatToEnu(lng, lat, originLng, originLat) {
  const phi0 = toRadians(originLat)
  const x = EARTH_RADIUS_M * Math.cos(phi0) * toRadians(lng - originLng)
  const y = EARTH_RADIUS_M * toRadians(lat - originLat)
  return [x, y]
}

export function meanLngLat(coordinates) {
  let lngSum = 0
  let latSum = 0
  for (const [lng, lat] of coordinates) {
    lngSum += lng
    latSum += lat
  }
  const count = coordinates.length
  return [lngSum / count, latSum / count]
}

export function distance2d(a, b) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  return Math.hypot(dx, dy)
}

export function polylineLength(points, { closed = false } = {}) {
  if (!Array.isArray(points) || points.length < 2) return 0
  let length = 0
  for (let i = 1; i < points.length; i += 1) {
    length += distance2d(points[i - 1], points[i])
  }
  if (closed && distance2d(points[0], points[points.length - 1]) > 1e-6) {
    length += distance2d(points[points.length - 1], points[0])
  }
  return length
}

export function boundingBox(points) {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const [x, y] of points) {
    if (x < minX) minX = x
    if (y < minY) minY = y
    if (x > maxX) maxX = x
    if (y > maxY) maxY = y
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    spanX: maxX - minX,
    spanY: maxY - minY,
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
  }
}

export function translatePoints(points, dx, dy) {
  return points.map(([x, y]) => [x + dx, y + dy])
}

export function roundPoint(point, digits = 1) {
  const factor = 10 ** digits
  return [Math.round(point[0] * factor) / factor, Math.round(point[1] * factor) / factor]
}

function almostEqualPoint(a, b, epsilon = 1e-9) {
  return Math.abs(a[0] - b[0]) <= epsilon && Math.abs(a[1] - b[1]) <= epsilon
}

// 去掉首尾重复闭合点，后续按闭环处理。
export function openClosedRing(points) {
  if (points.length >= 2 && almostEqualPoint(points[0], points[points.length - 1])) {
    return points.slice(0, -1)
  }
  return points.slice()
}

function interpolatePoint(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
}

// 按弧长等距重采样。直道上原始点距可达数百米，必须先加密再算曲率。
export function resampleClosedPolyline(points, spacingM = RESAMPLE_SPACING_M) {
  const ring = openClosedRing(points)
  if (ring.length < 3) return ring.map((point) => point.slice())

  const closed = ring.concat([ring[0]])
  const total = polylineLength(closed)
  if (!(total > 0) || !(spacingM > 0)) return ring.map((point) => point.slice())

  const sampleCount = Math.max(MIN_LAYOUT_POINTS, Math.round(total / spacingM))
  const step = total / sampleCount
  const samples = []
  let segmentIndex = 0
  let segmentStart = 0
  let segmentLength = distance2d(closed[0], closed[1])

  for (let i = 0; i < sampleCount; i += 1) {
    const target = i * step
    while (segmentIndex < closed.length - 2 && segmentStart + segmentLength < target) {
      segmentStart += segmentLength
      segmentIndex += 1
      segmentLength = distance2d(closed[segmentIndex], closed[segmentIndex + 1])
    }
    const t = segmentLength > 0 ? (target - segmentStart) / segmentLength : 0
    samples.push(interpolatePoint(closed[segmentIndex], closed[segmentIndex + 1], Math.min(1, Math.max(0, t))))
  }

  return samples
}

function circumradius(a, b, c) {
  const ab = distance2d(a, b)
  const bc = distance2d(b, c)
  const ca = distance2d(c, a)
  const area2 = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
  if (area2 < 1e-6) return Number.POSITIVE_INFINITY
  return (ab * bc * ca) / (2 * area2)
}

function wrapIndex(index, length) {
  return ((index % length) + length) % length
}

// 每点取前后约 30 m 的点，用三点外接圆半径得到曲率，再做滑动平均抑制噪声。
export function computeCurvatures(points, windowM = CURVATURE_WINDOW_M) {
  const count = points.length
  if (count < 3) return points.map(() => 0)

  const spacing = polylineLength(points, { closed: true }) / count
  const hop = Math.max(1, Math.round(windowM / Math.max(spacing, 1e-6)))
  const raw = points.map((_, index) => {
    const prev = points[wrapIndex(index - hop, count)]
    const curr = points[index]
    const next = points[wrapIndex(index + hop, count)]
    const radius = circumradius(prev, curr, next)
    return Number.isFinite(radius) && radius > 0 ? 1 / radius : 0
  })

  return raw.map((_, index) => {
    const prev = raw[wrapIndex(index - 1, count)]
    const curr = raw[index]
    const next = raw[wrapIndex(index + 1, count)]
    return (prev + curr + next) / 3
  })
}

export function classifyCurvature(kappa) {
  const radius = kappa > 1e-9 ? 1 / kappa : Number.POSITIVE_INFINITY
  if (radius >= STRAIGHT_RADIUS_M) return 'straight'
  if (radius >= HEAVY_RADIUS_M) return 'medium'
  return 'heavy'
}

export function classifyCurvatures(curvatures) {
  return curvatures.map((kappa) => classifyCurvature(kappa))
}

export function runLengthEncode(classes) {
  if (!classes.length) return []
  const runs = []
  let start = 0
  for (let i = 1; i <= classes.length; i += 1) {
    if (i === classes.length || classes[i] !== classes[start]) {
      runs.push([classes[start], start, i - 1])
      start = i
    }
  }
  return runs
}

export function estimateCornerCount(classes) {
  if (!classes.length) return 0
  let corners = 0
  let inCorner = false
  for (const item of classes) {
    const corner = item !== 'straight'
    if (corner && !inCorner) corners += 1
    inCorner = corner
  }
  if (classes[0] !== 'straight' && classes[classes.length - 1] !== 'straight' && corners > 0) {
    corners -= 1
  }
  return corners
}

export function readLineStringCoordinates(geojson) {
  const feature = geojson?.features?.[0] ?? geojson
  const geometry = feature?.geometry ?? feature
  if (geometry?.type !== 'LineString' || !Array.isArray(geometry.coordinates)) {
    throw new Error('GeoJSON 必须是单条 LineString')
  }
  return geometry.coordinates
}

export function validateLineStringCoordinates(coordinates) {
  if (!Array.isArray(coordinates) || coordinates.length < MIN_LAYOUT_POINTS) {
    throw new Error(`LineString 点数不足 ${MIN_LAYOUT_POINTS}`)
  }
  for (const coord of coordinates) {
    if (!Array.isArray(coord) || coord.length !== 2 || !coord.every(Number.isFinite)) {
      throw new Error('坐标必须是二维 [lng, lat]')
    }
  }
  const first = coordinates[0]
  const last = coordinates[coordinates.length - 1]
  if (!almostEqualPoint(first, last, 1e-7)) {
    throw new Error('LineString 必须首尾闭合')
  }
  return true
}

export function buildCircuitLayout({
  circuitId,
  geojson,
  source,
  resampleSpacingM = RESAMPLE_SPACING_M,
} = {}) {
  const coordinates = readLineStringCoordinates(geojson)
  validateLineStringCoordinates(coordinates)

  const ring = openClosedRing(coordinates)
  const [originLng, originLat] = meanLngLat(ring)
  const projected = ring.map(([lng, lat]) => projectLngLatToEnu(lng, lat, originLng, originLat))
  const measuredLengthM = Math.round(polylineLength(projected, { closed: true }))

  const resampled = resampleClosedPolyline(projected, resampleSpacingM)
  const box = boundingBox(resampled)
  const centered = translatePoints(resampled, -box.centerX, -box.centerY).map((point) => roundPoint(point, 1))
  const centeredBox = boundingBox(centered)
  const curvatures = computeCurvatures(centered)
  const classes = classifyCurvatures(curvatures)
  const straightCount = classes.filter((item) => item === 'straight').length
  const cornerCountEstimate = estimateCornerCount(classes)
  const lengthKm = measuredLengthM / 1000

  return {
    circuitId,
    source,
    unit: 'm',
    measuredLengthM,
    bbox: {
      spanX: Math.round(centeredBox.spanX),
      spanY: Math.round(centeredBox.spanY),
    },
    points: centered,
    classes: runLengthEncode(classes),
    stats: {
      straightRatio: Number((straightCount / classes.length).toFixed(3)),
      cornerCountEstimate,
      // 弯角密度：估计弯角数 / 实测公里数，仅作轮廓统计，展示对比优先用 seed。
      cornerDensity: lengthKm > 0 ? Number((cornerCountEstimate / lengthKm).toFixed(3)) : 0,
    },
  }
}

// SVG 坐标系 y 向下，绘制时取 -y；只允许等比缩放，禁止按包围盒拉伸。
export function createEqualScaleProjector(points, { width, height, padding = 16 } = {}) {
  const box = boundingBox(points)
  const innerW = Math.max(1, width - padding * 2)
  const innerH = Math.max(1, height - padding * 2)
  const scale = Math.min(innerW / Math.max(box.spanX, 1e-6), innerH / Math.max(box.spanY, 1e-6))
  const originX = width / 2
  const originY = height / 2

  const project = ([x, y]) => [originX + x * scale, originY - y * scale]

  return { scale, project, box }
}

export function pointsToSvgPath(points, project, { close = true } = {}) {
  if (!points.length) return ''
  const commands = points.map((point, index) => {
    const [x, y] = project(point)
    return `${index === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`
  })
  if (close) commands.push('Z')
  return commands.join(' ')
}

export function expandClassRuns(runs, pointCount) {
  const classes = Array.from({ length: pointCount }, () => 'straight')
  for (const [name, start, end] of runs ?? []) {
    for (let i = start; i <= end && i < pointCount; i += 1) {
      classes[i] = name
    }
  }
  return classes
}

function orient(a, b, c) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
}

function onSegment(a, b, c) {
  return (
    Math.min(a[0], b[0]) - 1e-9 <= c[0] &&
    c[0] <= Math.max(a[0], b[0]) + 1e-9 &&
    Math.min(a[1], b[1]) - 1e-9 <= c[1] &&
    c[1] <= Math.max(a[1], b[1]) + 1e-9
  )
}

// 含端点接触也视为相交，避免看台贴着赛道却漏检。
export function segmentsIntersect(a, b, c, d) {
  const o1 = orient(a, b, c)
  const o2 = orient(a, b, d)
  const o3 = orient(c, d, a)
  const o4 = orient(c, d, b)
  if (o1 === 0 && onSegment(a, b, c)) return true
  if (o2 === 0 && onSegment(a, b, d)) return true
  if (o3 === 0 && onSegment(c, d, a)) return true
  if (o4 === 0 && onSegment(c, d, b)) return true
  return o1 * o2 < 0 && o3 * o4 < 0
}

export function polygonSelfIntersects(points) {
  const count = points.length
  if (count < 4) return false
  for (let i = 0; i < count; i += 1) {
    const a = points[i]
    const b = points[(i + 1) % count]
    for (let j = i + 1; j < count; j += 1) {
      const adjacent = Math.abs(i - j) <= 1 || (i === 0 && j === count - 1)
      if (adjacent) continue
      const c = points[j]
      const d = points[(j + 1) % count]
      if (segmentsIntersect(a, b, c, d)) return true
    }
  }
  return false
}

export function countPolygonPolylineIntersections(polygon, polyline, { closedPolyline = true } = {}) {
  if (!polygon?.length || !polyline?.length) return 0
  let hits = 0
  const lineCount = closedPolyline ? polyline.length : polyline.length - 1
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i]
    const b = polygon[(i + 1) % polygon.length]
    for (let j = 0; j < lineCount; j += 1) {
      const c = polyline[j]
      const d = polyline[(j + 1) % polyline.length]
      if (segmentsIntersect(a, b, c, d)) hits += 1
    }
  }
  return hits
}

export function polygonArea(points) {
  let area = 0
  for (let i = 0; i < points.length; i += 1) {
    const [x1, y1] = points[i]
    const [x2, y2] = points[(i + 1) % points.length]
    area += x1 * y2 - x2 * y1
  }
  return Math.abs(area) / 2
}

// 两站共用同一米制比例尺：取双方包围盒最大边，保证大赛道占满画布、小赛道按真实比例缩小。
export function sharedScaleSpanM(layouts = []) {
  let span = 1
  for (const layout of layouts) {
    const spanX = Number(layout?.bbox?.spanX)
    const spanY = Number(layout?.bbox?.spanY)
    if (Number.isFinite(spanX)) span = Math.max(span, spanX)
    if (Number.isFinite(spanY)) span = Math.max(span, spanY)
  }
  return span
}

export function createSharedScaleProjector({ width, height, padding = 16, scaleSpanM } = {}) {
  const inner = Math.max(1, Math.min(width, height) - padding * 2)
  const scale = inner / Math.max(scaleSpanM ?? 1, 1e-6)
  const originX = width / 2
  const originY = height / 2
  const project = ([x, y]) => [originX + x * scale, originY - y * scale]
  return { scale, project }
}

// 把闭合轮廓按曲率分类切成连续折线；首尾同类时合并，避免接缝断开。
export function closedClassPolylines(points, runs) {
  if (!points?.length) return []
  const classes = expandClassRuns(runs, points.length)
  const polylines = []
  let start = 0

  for (let i = 1; i <= points.length; i += 1) {
    if (i === points.length || classes[i] !== classes[start]) {
      const slice = []
      for (let k = start; k <= i; k += 1) {
        slice.push(points[k % points.length])
      }
      polylines.push({ className: classes[start], points: slice })
      start = i
    }
  }

  if (polylines.length > 1 && polylines[0].className === polylines[polylines.length - 1].className) {
    const first = polylines.shift()
    const last = polylines.pop()
    polylines.unshift({
      className: first.className,
      points: last.points.concat(first.points.slice(1)),
    })
  }

  return polylines
}

export const CURVATURE_CLASS_COLORS = {
  straight: '#d7dce8',
  medium: '#f5c542',
  heavy: '#ff3b4a',
}

export function sliceClosedRange(points, start, end) {
  if (!points.length) return []
  const count = points.length
  const from = wrapIndex(start, count)
  const to = wrapIndex(end, count)
  const slice = []
  let index = from
  slice.push(points[index])
  while (index !== to) {
    index = wrapIndex(index + 1, count)
    slice.push(points[index])
    if (slice.length > count + 1) break
  }
  return slice
}
