import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
} from 'three'
import {
  KERB_WIDTH_M,
  RUNOFF_WIDTH_M,
  TRACK_HALF_WIDTH_M,
  enuToThree,
  interpolateStandSample,
  leftNormalAt,
  sideNormalAt,
  standPolyline,
  wrapIndex,
} from './grandstand3dMath.js'

function pushVertex(positions, normals, colors, point, normal, color) {
  positions.push(point[0], point[1], point[2])
  normals.push(normal[0], normal[1], normal[2])
  if (colors && color) colors.push(color.r, color.g, color.b)
}

function ribbonGeometry(points, elevations, innerOffset, outerOffset, yLift, color) {
  const positions = []
  const normals = []
  const colors = []
  const indices = []
  const count = points.length
  const paint = color ? new Color(color) : null

  for (let i = 0; i <= count; i += 1) {
    const index = i % count
    const [nx, ny] = leftNormalAt(points, index)
    const elev = (elevations[index] ?? 0) + yLift
    const inner = enuToThree(points[index][0] + nx * innerOffset, points[index][1] + ny * innerOffset, elev)
    const outer = enuToThree(points[index][0] + nx * outerOffset, points[index][1] + ny * outerOffset, elev)
    pushVertex(positions, normals, colors, inner, [0, 1, 0], paint)
    pushVertex(positions, normals, colors, outer, [0, 1, 0], paint)
  }

  for (let i = 0; i < count; i += 1) {
    const a = i * 2
    // 翻转绕序，保证路面法线朝上，避免从看台看过去被背面剔除。
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
  if (paint) geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3))
  geometry.setIndex(indices)
  return geometry
}

export const GROUND_EXTENT = { minX: -1000, maxX: 1000, minY: -1150, maxY: 900 }

export function createGroundGeometry() {
  const { minX, maxX, minY, maxY } = GROUND_EXTENT
  const corners = [
    enuToThree(minX, minY, -0.04),
    enuToThree(maxX, minY, -0.04),
    enuToThree(maxX, maxY, -0.04),
    enuToThree(minX, maxY, -0.04),
  ]
  const geometry = new BufferGeometry()
  const positions = corners.flat()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  return geometry
}

export function createTrackRibbon(points, elevations) {
  return ribbonGeometry(points, elevations, -TRACK_HALF_WIDTH_M, TRACK_HALF_WIDTH_M, 0.02, '#2b2f36')
}

function classKerbGeometry(points, elevations, classes, side) {
  const positions = []
  const normals = []
  const colors = []
  const indices = []
  const count = points.length
  const inner = side * TRACK_HALF_WIDTH_M
  const outer = side * (TRACK_HALF_WIDTH_M + KERB_WIDTH_M)
  for (let i = 0; i <= count; i += 1) {
    const index = i % count
    const [nx, ny] = leftNormalAt(points, index)
    const elev = (elevations[index] ?? 0) + 0.03
    const straight = !classes || classes[index] === 'straight'
    const stripe = straight ? '#F4F1EA' : i % 2 === 0 ? '#D7263D' : '#F4F1EA'
    const paint = new Color(stripe)
    const a = enuToThree(points[index][0] + nx * inner, points[index][1] + ny * inner, elev)
    const b = enuToThree(points[index][0] + nx * outer, points[index][1] + ny * outer, elev)
    pushVertex(positions, normals, colors, a, [0, 1, 0], paint)
    pushVertex(positions, normals, colors, b, [0, 1, 0], paint)
  }
  for (let i = 0; i < count; i += 1) {
    const a = i * 2
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3))
  geometry.setIndex(indices)
  return geometry
}

export function createKerbRibbons(points, elevations, classes) {
  return {
    left: classKerbGeometry(points, elevations, classes, 1),
    right: classKerbGeometry(points, elevations, classes, -1),
  }
}

export function createRunoffRibbons(points, elevations) {
  const inner = TRACK_HALF_WIDTH_M + KERB_WIDTH_M
  const outer = inner + RUNOFF_WIDTH_M
  return {
    left: ribbonGeometry(points, elevations, inner, outer, 0.01, '#6f8f4e'),
    right: ribbonGeometry(points, elevations, -outer, -inner, 0.01, '#c2b280'),
  }
}

export function createFenceRibbon(points, elevations, side = 1) {
  const offset = side * (TRACK_HALF_WIDTH_M + KERB_WIDTH_M + 0.4)
  const positions = []
  const normals = []
  const uvs = []
  const indices = []
  const count = points.length
  for (let i = 0; i <= count; i += 1) {
    const index = i % count
    const [nx, ny] = leftNormalAt(points, index)
    const elev = elevations[index] ?? 0
    const x = points[index][0] + nx * offset
    const y = points[index][1] + ny * offset
    const bottom = enuToThree(x, y, elev + 0.2)
    const top = enuToThree(x, y, elev + 2.4)
    positions.push(...bottom, ...top)
    normals.push(nx, 0, -ny, nx, 0, -ny)
    uvs.push(i / 8, 0, i / 8, 1)
  }
  for (let i = 0; i < count; i += 1) {
    const a = i * 2
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2))
  geometry.setIndex(indices)
  return geometry
}

export function createBarrierInstances(points, elevations, { stride = 4, side = 1 } = {}) {
  const geometry = new CylinderGeometry(0.06, 0.07, 1.3, 5)
  const material = new MeshStandardMaterial({ color: '#9aa3ad', roughness: 0.6 })
  const count = Math.ceil(points.length / stride)
  const mesh = new InstancedMesh(geometry, material, count)
  const matrix = new Matrix4()
  let cursor = 0
  for (let i = 0; i < points.length; i += stride) {
    const [nx, ny] = leftNormalAt(points, i)
    const offset = side * (TRACK_HALF_WIDTH_M + KERB_WIDTH_M + 0.35)
    const three = enuToThree(
      points[i][0] + nx * offset,
      points[i][1] + ny * offset,
      (elevations[i] ?? 0) + 0.65,
    )
    matrix.makeTranslation(three[0], three[1], three[2])
    mesh.setMatrixAt(cursor, matrix)
    cursor += 1
  }
  mesh.count = cursor
  mesh.instanceMatrix.needsUpdate = true
  return mesh
}

function addQuad(positions, normals, indices, a, b, c, d, normal) {
  const base = positions.length / 3
  positions.push(...a, ...b, ...c, ...d)
  for (let i = 0; i < 4; i += 1) normals.push(...normal)
  indices.push(base, base + 2, base + 1, base, base + 3, base + 2)
}

function standSampleCount(sliceLength) {
  // 长看台隔点采样，给基座和顶棚立柱留出三角面预算。
  return Math.max(4, Math.ceil(sliceLength / 2) + 1)
}

export function createGrandstandGeometry(points, elevations, stand) {
  const view3d = stand.view3d
  const positions = []
  const normals = []
  const indices = []
  const slice = standPolyline(points, view3d.anchorRange)
  const samples = standSampleCount(slice.length)
  const rows = view3d.kind === 'grass' ? 3 : (view3d.rows?.max ?? 12)
  const tread = view3d.kind === 'grass' ? (view3d.slopeDepthM ?? 18) / 3 : (view3d.treadDepth ?? 0.82)
  const riser = view3d.kind === 'grass' ? 0.7 : (view3d.riserHeight ?? 0.45)
  const groundY = -0.2

  for (let s = 0; s < samples - 1; s += 1) {
    const t0 = s / (samples - 1)
    const t1 = (s + 1) / (samples - 1)
    const a = interpolateStandSample(points, elevations, view3d.anchorRange, t0)
    const b = interpolateStandSample(points, elevations, view3d.anchorRange, t1)
    const n0 = sideNormalAt(points, a.index, view3d.side)
    const n1 = sideNormalAt(points, b.index, view3d.side)

    for (let row = 0; row < rows; row += 1) {
      const depth0 = (view3d.setbackMeters ?? 20) + row * tread
      const depth1 = depth0 + tread
      const y0 = a.elevation + (view3d.baseElevation ?? 0) + row * riser
      const y1 = y0 + riser
      const p00 = enuToThree(a.point[0] + n0[0] * depth0, a.point[1] + n0[1] * depth0, y0)
      const p10 = enuToThree(b.point[0] + n1[0] * depth0, b.point[1] + n1[1] * depth0, y0)
      const p01 = enuToThree(a.point[0] + n0[0] * depth1, a.point[1] + n0[1] * depth1, y0)
      const p11 = enuToThree(b.point[0] + n1[0] * depth1, b.point[1] + n1[1] * depth1, y0)
      const r00 = enuToThree(a.point[0] + n0[0] * depth1, a.point[1] + n0[1] * depth1, y1)
      const r10 = enuToThree(b.point[0] + n1[0] * depth1, b.point[1] + n1[1] * depth1, y1)
      addQuad(positions, normals, indices, p01, p11, p10, p00, [0, 1, 0])
      addQuad(positions, normals, indices, p01, r00, r10, p11, [n0[0], 0.2, -n0[1]])
    }

    if (view3d.kind !== 'grass') {
      const front = view3d.setbackMeters ?? 20
      const back = front + rows * tread
      const yFrontA = a.elevation + (view3d.baseElevation ?? 0)
      const yFrontB = b.elevation + (view3d.baseElevation ?? 0)
      const yBackA = yFrontA + rows * riser
      const yBackB = yFrontB + rows * riser
      // 基座落在地面，避免 A 上 / 铂金从远处看成悬空薄板；前墙低于首排，不挡朝向赛道的视野。
      addQuad(
        positions,
        normals,
        indices,
        enuToThree(a.point[0] + n0[0] * front, a.point[1] + n0[1] * front, groundY),
        enuToThree(b.point[0] + n1[0] * front, b.point[1] + n1[1] * front, groundY),
        enuToThree(b.point[0] + n1[0] * front, b.point[1] + n1[1] * front, yFrontB),
        enuToThree(a.point[0] + n0[0] * front, a.point[1] + n0[1] * front, yFrontA),
        [-n0[0], 0, n0[1]],
      )
      addQuad(
        positions,
        normals,
        indices,
        enuToThree(a.point[0] + n0[0] * back, a.point[1] + n0[1] * back, groundY),
        enuToThree(a.point[0] + n0[0] * back, a.point[1] + n0[1] * back, yBackA),
        enuToThree(b.point[0] + n1[0] * back, b.point[1] + n1[1] * back, yBackB),
        enuToThree(b.point[0] + n1[0] * back, b.point[1] + n1[1] * back, groundY),
        [n0[0], 0, -n0[1]],
      )
    }
  }

  if (view3d.kind !== 'grass') {
    const rowsMax = rows
    const front = view3d.setbackMeters ?? 20
    const back = front + rowsMax * tread
    for (const t of [0, 1]) {
      const sample = interpolateStandSample(points, elevations, view3d.anchorRange, t)
      const normal = sideNormalAt(points, sample.index, view3d.side)
      const yFront = sample.elevation + (view3d.baseElevation ?? 0)
      const yBack = yFront + rowsMax * riser
      addQuad(
        positions,
        normals,
        indices,
        enuToThree(sample.point[0] + normal[0] * front, sample.point[1] + normal[1] * front, groundY),
        enuToThree(sample.point[0] + normal[0] * back, sample.point[1] + normal[1] * back, groundY),
        enuToThree(sample.point[0] + normal[0] * back, sample.point[1] + normal[1] * back, yBack),
        enuToThree(sample.point[0] + normal[0] * front, sample.point[1] + normal[1] * front, yFront),
        [0, 0, 1],
      )
    }
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
  geometry.setIndex(indices)
  return geometry
}

export function createRoofGeometry(points, elevations, stand) {
  if (!stand.view3d?.roof?.enabled) return null
  const view3d = stand.view3d
  const positions = []
  const normals = []
  const indices = []
  const slice = standPolyline(points, view3d.anchorRange)
  const samples = standSampleCount(slice.length)
  const rows = view3d.rows?.max ?? 12
  const depthFront = view3d.setbackMeters ?? 20
  const depthBack = depthFront + rows * (view3d.treadDepth ?? 0.82) + 1.2
  const standTop = (view3d.baseElevation ?? 0) + rows * (view3d.riserHeight ?? 0.45)
  const roofY = standTop + 4.2

  for (let s = 0; s < samples - 1; s += 1) {
    const a = interpolateStandSample(points, elevations, view3d.anchorRange, s / (samples - 1))
    const b = interpolateStandSample(points, elevations, view3d.anchorRange, (s + 1) / (samples - 1))
    const n0 = sideNormalAt(points, a.index, view3d.side)
    const n1 = sideNormalAt(points, b.index, view3d.side)
    const yA = a.elevation + roofY
    const yB = b.elevation + roofY
    addQuad(
      positions,
      normals,
      indices,
      enuToThree(a.point[0] + n0[0] * depthFront, a.point[1] + n0[1] * depthFront, yA),
      enuToThree(b.point[0] + n1[0] * depthFront, b.point[1] + n1[1] * depthFront, yB),
      enuToThree(b.point[0] + n1[0] * depthBack, b.point[1] + n1[1] * depthBack, yB + 0.6),
      enuToThree(a.point[0] + n0[0] * depthBack, a.point[1] + n0[1] * depthBack, yA + 0.6),
      [0, 1, 0],
    )
    // 顶棚后沿落到看台后墙，避免顶棚单独悬空；立面在座位后方，不挡朝向赛道的视野。
    addQuad(
      positions,
      normals,
      indices,
      enuToThree(a.point[0] + n0[0] * depthBack, a.point[1] + n0[1] * depthBack, a.elevation + standTop),
      enuToThree(b.point[0] + n1[0] * depthBack, b.point[1] + n1[1] * depthBack, b.elevation + standTop),
      enuToThree(b.point[0] + n1[0] * depthBack, b.point[1] + n1[1] * depthBack, yB + 0.6),
      enuToThree(a.point[0] + n0[0] * depthBack, a.point[1] + n0[1] * depthBack, yA + 0.6),
      [n0[0], 0, -n0[1]],
    )
  }

  for (let s = 0; s < samples; s += 3) {
    const sample = interpolateStandSample(points, elevations, view3d.anchorRange, s / (samples - 1))
    const normal = sideNormalAt(points, sample.index, view3d.side)
    const tangent = [-normal[1], normal[0]]
    const half = 0.18
    const x = sample.point[0] + normal[0] * depthBack
    const y = sample.point[1] + normal[1] * depthBack
    const y0 = sample.elevation + standTop
    const y1 = sample.elevation + roofY
    addQuad(
      positions,
      normals,
      indices,
      enuToThree(x + tangent[0] * half, y + tangent[1] * half, y0),
      enuToThree(x - tangent[0] * half, y - tangent[1] * half, y0),
      enuToThree(x - tangent[0] * half, y - tangent[1] * half, y1),
      enuToThree(x + tangent[0] * half, y + tangent[1] * half, y1),
      [normal[0], 0, -normal[1]],
    )
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
  geometry.setIndex(indices)
  return geometry
}

export function countTriangles(geometry) {
  if (!geometry) return 0
  if (geometry.index) return geometry.index.count / 3
  const position = geometry.getAttribute('position')
  return position ? position.count / 3 : 0
}

export function minGeometryY(geometry) {
  const position = geometry?.getAttribute?.('position')
  if (!position) return Infinity
  let minY = Infinity
  for (let i = 0; i < position.count; i += 1) minY = Math.min(minY, position.getY(i))
  return minY
}

export function pitBuildingBoxes() {
  // 主直道对面维修区体块，只表达遮挡，不还原官方建筑。
  return [
    { center: [40, -318], size: [220, 18, 16] },
    { center: [-160, -338], size: [140, 14, 12] },
  ]
}

export { wrapIndex }
