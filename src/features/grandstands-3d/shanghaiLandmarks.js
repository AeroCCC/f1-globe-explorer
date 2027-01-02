import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  Vector2,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {
  enuToThree,
  interpolateStandSample,
  leftNormalAt,
  nearestTrackIndex,
  sideNormalAt,
  tangentAt,
} from './grandstand3dMath.js'
import {
  BRIDGE_INDEX,
  COLUMN_SINK_M,
  CONTROL_TOWER,
  LOTUS_STAND_IDS,
  PIT_NORTH,
  PIT_SOUTH,
  START_INDEX,
  groundElevationAt,
  uniqueStandScreens,
} from './venueAnchors.js'
import { createEventStripeTexture, createGarageNumberTexture, createScreenTexture } from './proceduralTextures.js'

export const LOTUS_UMBRELLA_Y = 15.2
export const LOTUS_CANOPY_RISE = 5.2
export const LOTUS_CANOPY_MAX_Y = LOTUS_UMBRELLA_Y + LOTUS_CANOPY_RISE

function mat(color, extras = {}) {
  return new MeshStandardMaterial({ color, roughness: 0.55, ...extras })
}

function add(group, resources, mesh, { cast = true, receive = true } = {}) {
  mesh.castShadow = cast
  mesh.receiveShadow = receive
  if (mesh.geometry) resources.track(mesh.geometry)
  if (mesh.material) resources.track(mesh.material)
  if (mesh.isInstancedMesh) resources.track(mesh)
  group.add(mesh)
  return mesh
}

function columnBottom() {
  return groundElevationAt() - COLUMN_SINK_M
}

function transformedBox(x, y, y0, sx, sy, sz, yaw = 0) {
  const geometry = new BoxGeometry(sx, sy, sz)
  geometry.rotateY(yaw)
  const three = enuToThree(x, y, y0 + sy / 2)
  geometry.translate(three[0], three[1], three[2])
  return geometry
}

function mergeOrEmpty(list) {
  if (!list.length) return new BufferGeometry()
  const merged = mergeGeometries(list, false)
  list.forEach((geometry) => geometry.dispose())
  return merged
}

function addMerged(group, resources, geometries, material, flags) {
  return add(group, resources, new Mesh(mergeOrEmpty(geometries), material), flags)
}

export function lotusRearDepth(stand) {
  const rows = stand.view3d.rows?.max ?? 12
  const tread = stand.view3d.treadDepth ?? 0.82
  return (stand.view3d.setbackMeters ?? 20) + rows * tread + 10
}

export function listLotusPlacements(points, elevations, pack) {
  const placements = []
  for (const stand of pack.grandstands.filter((item) => LOTUS_STAND_IDS.includes(item.id))) {
    const depth = lotusRearDepth(stand)
    const samples = 48
    let traveled = 0
    let nextAt = 0
    let prev = null
    for (let s = 0; s <= samples; s += 1) {
      const sample = interpolateStandSample(points, elevations, stand.view3d.anchorRange, s / samples)
      const normal = sideNormalAt(points, sample.index, stand.view3d.side)
      const point = [sample.point[0] + normal[0] * depth, sample.point[1] + normal[1] * depth]
      if (prev) traveled += Math.hypot(point[0] - prev[0], point[1] - prev[1])
      if (traveled + 1e-6 >= nextAt) {
        placements.push({
          standId: stand.id,
          x: point[0],
          y: point[1],
          trackDistance: nearestTrackIndex(points, point).distance,
          columnBottom: columnBottom(),
        })
        nextAt += 22
      }
      prev = point
    }
  }
  return placements
}

export function listLotusCableSegments(placements) {
  const cables = []
  for (const item of placements) {
    for (let c = 0; c < 6; c += 1) {
      const yaw = (c / 6) * Math.PI * 2
      cables.push({
        rim: [item.x + Math.cos(yaw) * 13.2, item.y + Math.sin(yaw) * 13.2, LOTUS_CANOPY_MAX_Y - 0.15],
        hub: [item.x, item.y, LOTUS_UMBRELLA_Y - 0.55],
        canopyMaxY: LOTUS_CANOPY_MAX_Y,
      })
    }
  }
  return cables
}

export function gantryLayout(points, elevations) {
  const index = START_INDEX
  const [nx, ny] = leftNormalAt(points, index)
  const ground = groundElevationAt()
  const trackElev = elevations[index] ?? 0
  const columns = [1, -1].map((side) => ({
    x: points[index][0] + nx * side * 13,
    y: points[index][1] + ny * side * 13,
    bottom: columnBottom(),
  }))
  return {
    index,
    center: points[index],
    columns,
    beamBottom: Math.max(7.5, trackElev + 7.5),
    span: 28,
    ground,
  }
}

export function bridgeLayout(points, elevations) {
  const index = BRIDGE_INDEX
  const [nx, ny] = leftNormalAt(points, index)
  const trackElev = elevations[index] ?? 0
  const deckBottom = trackElev + 14
  const piers = [1, -1].map((side) => ({
    x: points[index][0] + nx * side * 35,
    y: points[index][1] + ny * side * 35,
    bottom: columnBottom(),
    trackDistance: 35,
  }))
  return { index, center: points[index], deckBottom, piers, span: 70, trackElev }
}

export function pitComplexLayout() {
  const southMid = [(PIT_SOUTH[0][0] + PIT_SOUTH[1][0]) / 2, (PIT_SOUTH[0][1] + PIT_SOUTH[1][1]) / 2]
  const northMid = [(PIT_NORTH[0][0] + PIT_NORTH[1][0]) / 2, (PIT_NORTH[0][1] + PIT_NORTH[1][1]) / 2]
  const cx = (southMid[0] + northMid[0]) / 2
  const cy = (southMid[1] + northMid[1]) / 2
  const dx = PIT_SOUTH[1][0] - PIT_SOUTH[0][0]
  const dy = PIT_SOUTH[1][1] - PIT_SOUTH[0][1]
  const length = Math.hypot(dx, dy)
  const yaw = Math.atan2(dx, -dy)
  const width = 30
  // 南立面朝向主直道，车库门贴在该外立面外侧。
  const outward = [dy / length, -dx / length]
  const southSign = outward[1] < 0 ? 1 : -1
  const faceX = cx + outward[0] * southSign * (width / 2)
  const faceY = cy + outward[1] * southSign * (width / 2)
  const doors = Array.from({ length: 24 }, (_, i) => {
    const t = (i + 0.5) / 24 - 0.5
    return {
      x: faceX + (dx / length) * t * length * 0.92,
      y: faceY + (dy / length) * t * length * 0.92,
      bay: i + 1,
    }
  })
  return { cx, cy, length, width, yaw, faceX, faceY, doors, southSign }
}

export function createLotusGrove(points, elevations, pack, quality, resources) {
  const group = new Group()
  const placements = listLotusPlacements(points, elevations, pack)
  if (!placements.length) return { group, placements }
  const profile = [
    [0.6, 0],
    [4, 0.9],
    [8, 2.3],
    [12, 4.0],
    [14, 5.2],
  ].map(([r, h]) => new Vector2(r, h))
  const canopyGeo = new LatheGeometry(profile, quality.lotusSegments)
  const canopyMat = mat('#E4E6E3', { side: DoubleSide, roughness: 0.4 })
  const canopy = new InstancedMesh(canopyGeo, canopyMat, placements.length)
  const columnGeo = new CylinderGeometry(0.28, 0.34, 1, 8)
  const columnMat = mat('#BFC4C7')
  const columns = new InstancedMesh(columnGeo, columnMat, placements.length)
  const ribCount = quality.lotusRibs
  const ribGeo = new BoxGeometry(13.2, 0.12, 0.16)
  const ribMat = mat('#BFC4C7')
  const ribs = new InstancedMesh(ribGeo, ribMat, placements.length * ribCount)
  const dummy = new Matrix4()
  placements.forEach((item, i) => {
    const three = enuToThree(item.x, item.y, LOTUS_UMBRELLA_Y)
    dummy.makeTranslation(three[0], three[1], three[2])
    canopy.setMatrixAt(i, dummy)
    const colH = LOTUS_UMBRELLA_Y - item.columnBottom
    const colThree = enuToThree(item.x, item.y, item.columnBottom + colH / 2)
    dummy.compose(
      new Vector3(colThree[0], colThree[1], colThree[2]),
      new Quaternion(),
      new Vector3(1, colH, 1),
    )
    columns.setMatrixAt(i, dummy)
    for (let r = 0; r < ribCount; r += 1) {
      dummy.makeRotationY((r / ribCount) * Math.PI * 2)
      dummy.setPosition(three[0], three[1] + 2.4, three[2])
      ribs.setMatrixAt(i * ribCount + r, dummy)
    }
  })
  canopy.instanceMatrix.needsUpdate = true
  columns.instanceMatrix.needsUpdate = true
  ribs.instanceMatrix.needsUpdate = true
  add(group, resources, canopy)
  add(group, resources, columns)
  add(group, resources, ribs)

  if (quality.lotusCables) {
    const cables = listLotusCableSegments(placements)
    const cableGeo = new CylinderGeometry(0.035, 0.035, 1, 5)
    const cableMat = mat('#6d7680')
    const cableMesh = new InstancedMesh(cableGeo, cableMat, cables.length)
    const up = new Vector3(0, 1, 0)
    const direction = new Vector3()
    const midpoint = new Vector3()
    const rotation = new Quaternion()
    cables.forEach((cable, index) => {
      const rim = enuToThree(cable.rim[0], cable.rim[1], cable.rim[2])
      const hub = enuToThree(cable.hub[0], cable.hub[1], cable.hub[2])
      direction.set(hub[0] - rim[0], hub[1] - rim[1], hub[2] - rim[2])
      const length = direction.length() || 1
      direction.multiplyScalar(1 / length)
      rotation.setFromUnitVectors(up, direction)
      midpoint.set((rim[0] + hub[0]) / 2, (rim[1] + hub[1]) / 2, (rim[2] + hub[2]) / 2)
      dummy.compose(midpoint, rotation, new Vector3(1, length, 1))
      cableMesh.setMatrixAt(index, dummy)
    })
    cableMesh.instanceMatrix.needsUpdate = true
    add(group, resources, cableMesh, { cast: false })
  }
  return { group, placements }
}

export function createBridgeAndTower(points, elevations, resources) {
  const group = new Group()
  const layout = bridgeLayout(points, elevations)
  const [tx, ty] = tangentAt(points, layout.index)
  const yaw = Math.atan2(tx, -ty)
  const deckMat = mat('#D9DDDF')
  const glassMat = mat('#3E5566', { transparent: true, opacity: 0.72, roughness: 0.2 })
  addMerged(
    group,
    resources,
    [
      transformedBox(layout.center[0], layout.center[1], layout.deckBottom, 9, 3.2, layout.span, yaw + Math.PI / 2),
      transformedBox(CONTROL_TOWER.x, CONTROL_TOWER.y, 28, 60, 1.4, 18),
    ],
    deckMat,
  )
  addMerged(
    group,
    resources,
    [transformedBox(layout.center[0], layout.center[1], layout.deckBottom + 0.6, 9.2, 1.4, layout.span - 2, yaw + Math.PI / 2)],
    glassMat,
    { cast: false },
  )
  const pierMat = mat('#C5CCD0')
  const piers = []
  for (const pier of layout.piers) {
    const h = layout.deckBottom - pier.bottom
    piers.push(transformedBox(pier.x - tx * 2.2, pier.y - ty * 2.2, pier.bottom, 1.6, h, 1.6))
    piers.push(transformedBox(pier.x + tx * 2.2, pier.y + ty * 2.2, pier.bottom, 1.6, h, 1.6))
  }
  addMerged(group, resources, piers, pierMat)

  const towerBottom = columnBottom()
  addMerged(group, resources, [transformedBox(CONTROL_TOWER.x, CONTROL_TOWER.y, towerBottom, 22, 28 + COLUMN_SINK_M, 16)], mat('#D9DDDF'))
  addMerged(
    group,
    resources,
    [transformedBox(CONTROL_TOWER.x, CONTROL_TOWER.y, 1.2, 22.2, 26, 16.2)],
    mat('#3E5566', { transparent: true, opacity: 0.7 }),
    { cast: false },
  )
  const floors = []
  for (let floor = 4; floor <= 24; floor += 4) {
    floors.push(transformedBox(CONTROL_TOWER.x, CONTROL_TOWER.y, floor, 22.4, 0.18, 16.4))
  }
  addMerged(group, resources, floors, mat('#8FA3B0'), { cast: false })
  return { group, layout }
}

export function createPitComplex(points, elevations, resources) {
  const group = new Group()
  const layout = pitComplexLayout()
  const garageMap = resources.track(createGarageNumberTexture(CanvasTexture, 24))
  const bottom = columnBottom()
  addMerged(
    group,
    resources,
    [transformedBox(layout.cx, layout.cy, bottom, layout.width, 5.5 + COLUMN_SINK_M, layout.length, layout.yaw)],
    mat('#E1E3E0'),
  )
  addMerged(
    group,
    resources,
    [transformedBox(layout.cx, layout.cy, 5.5, layout.width + 0.4, 5.5, layout.length, layout.yaw)],
    mat('#4A6274', { transparent: true, opacity: 0.78 }),
    { cast: false },
  )
  addMerged(
    group,
    resources,
    [transformedBox(layout.cx, layout.cy, 11, layout.width + 1, 5, layout.length + 0.6, layout.yaw)],
    mat('#B1B7CB'),
  )

  const doors = layout.doors.map((door) => transformedBox(door.x, door.y, 0.12, 0.55, 3.6, layout.length / 24 - 1.4, layout.yaw))
  addMerged(group, resources, doors, mat('#6F7479'), { cast: false })

  const plates = layout.doors.map((door, index) => {
    const geometry = new PlaneGeometry(4.4, 2.4)
    const u0 = index / 24
    const u1 = (index + 1) / 24
    const uv = geometry.getAttribute('uv')
    // 赛道侧看到的是背面，U 向对调后数字才正向可读。
    uv.setXY(0, u1, 1)
    uv.setXY(1, u0, 1)
    uv.setXY(2, u1, 0)
    uv.setXY(3, u0, 0)
    uv.needsUpdate = true
    geometry.rotateY(layout.yaw + Math.PI / 2)
    const outwardX = door.x - layout.cx
    const outwardY = door.y - layout.cy
    const outwardLen = Math.hypot(outwardX, outwardY) || 1
    const three = enuToThree(door.x + (outwardX / outwardLen) * 0.4, door.y + (outwardY / outwardLen) * 0.4, 4.7)
    geometry.translate(three[0], three[1], three[2])
    return geometry
  })
  addMerged(
    group,
    resources,
    plates,
    garageMap ? new MeshBasicMaterial({ map: garageMap, side: DoubleSide }) : new MeshBasicMaterial({ color: '#1F3A68', side: DoubleSide }),
    { cast: false },
  )

  const wallGeos = []
  const roofGeos = []
  const postGeos = []
  const start = 508
  const end = 522
  for (let i = start; i < end; i += 1) {
    const [nx, ny] = leftNormalAt(points, i)
    const x = points[i][0] - nx * 17
    const y = points[i][1] - ny * 17
    const [tx, ty] = tangentAt(points, i)
    const yaw = Math.atan2(tx, -ty)
    const next = points[i + 1]
    const seg = Math.hypot(next[0] - points[i][0], next[1] - points[i][1])
    wallGeos.push(transformedBox(x, y, 0, 0.35, 1.1, seg, yaw))
    roofGeos.push(transformedBox(x, y, 2.8, 2.4, 0.12, seg, yaw))
    if (i === start || i % 2 === 0) {
      postGeos.push(transformedBox(x, y, columnBottom(), 0.16, 2.8 + COLUMN_SINK_M, 0.16))
    }
  }
  addMerged(group, resources, wallGeos, mat('#D8D8D4'))
  addMerged(group, resources, roofGeos, mat('#E4E6E3'))
  addMerged(group, resources, postGeos, mat('#BFC4C7'))
  return group
}

export function createStartGantry(points, elevations, resources) {
  const group = new Group()
  const layout = gantryLayout(points, elevations)
  const steel = mat('#C5CCD0')
  const stripeMap = resources.track(createEventStripeTexture(CanvasTexture))
  const [tx, ty] = tangentAt(points, layout.index)
  const yaw = Math.atan2(tx, -ty)
  const steelParts = layout.columns.map((column) =>
    transformedBox(column.x, column.y, column.bottom, 1.2, layout.beamBottom + 1.4 + COLUMN_SINK_M, 1.2),
  )
  steelParts.push(transformedBox(layout.center[0], layout.center[1], layout.beamBottom, 1.4, 1.2, layout.span, yaw + Math.PI / 2))
  addMerged(group, resources, steelParts, steel)
  addMerged(
    group,
    resources,
    [transformedBox(layout.center[0], layout.center[1], layout.beamBottom, 0.08, 0.9, layout.span - 1, yaw + Math.PI / 2)],
    stripeMap ? mat('#ffffff', { map: stripeMap }) : mat('#1F3A68'),
    { cast: false },
  )
  addMerged(
    group,
    resources,
    [transformedBox(layout.center[0], layout.center[1], layout.beamBottom - 1.15, 0.2, 1.0, 3.2, yaw)],
    mat('#15171A'),
    { cast: false },
  )
  const lampMat = mat('#E1262F', { emissive: '#FF2A2A', emissiveIntensity: 1.6 })
  const lampGeo = new CylinderGeometry(0.12, 0.12, 0.08, 10)
  const lamps = new InstancedMesh(lampGeo, lampMat, 10)
  const dummy = new Matrix4()
  let cursor = 0
  for (let i = 0; i < 5; i += 1) {
    const offset = (i - 2) * 0.55
    for (const row of [0.22, -0.22]) {
      const three = enuToThree(
        layout.center[0] + tx * offset,
        layout.center[1] + ty * offset,
        layout.beamBottom - 1.15 + 0.5 + row,
      )
      dummy.makeRotationX(Math.PI / 2)
      dummy.setPosition(three[0], three[1], three[2])
      lamps.setMatrixAt(cursor, dummy)
      cursor += 1
    }
  }
  lamps.instanceMatrix.needsUpdate = true
  add(group, resources, lamps, { cast: false })
  return { group, layout }
}

export function createVenueScreens(points, pack, resources) {
  const group = new Group()
  const map = resources.track(createScreenTexture(CanvasTexture))
  const screenMat = map
    ? new MeshBasicMaterial({ map, side: DoubleSide })
    : new MeshBasicMaterial({ color: '#1b2836', side: DoubleSide })
  const steel = mat('#BFC4C7')
  const faces = []
  const backs = []
  const posts = []
  for (const screen of uniqueStandScreens(pack)) {
    const [x, y] = screen.point
    const hit = nearestTrackIndex(points, [x, y])
    const yaw = Math.atan2(points[hit.index][0] - x, -(points[hit.index][1] - y))
    faces.push(transformedBox(x, y, 6, 14, 8, 0.8, yaw))
    backs.push(transformedBox(x, y, 5.85, 14.4, 8.3, 0.28, yaw))
    posts.push(transformedBox(x - 5.2, y, columnBottom(), 0.7, 10 + COLUMN_SINK_M, 0.7))
    posts.push(transformedBox(x + 5.2, y, columnBottom(), 0.7, 10 + COLUMN_SINK_M, 0.7))
    posts.push(transformedBox(x, y + 1.6, 3.2, 0.18, 7.2, 0.18))
  }
  addMerged(group, resources, faces, screenMat, { cast: false })
  addMerged(group, resources, [...backs, ...posts], steel)
  return group
}

export function createShanghaiLandmarks({ points, elevations, pack, quality, resources }) {
  const group = new Group()
  const lotus = createLotusGrove(points, elevations, pack, quality, resources)
  const bridge = createBridgeAndTower(points, elevations, resources)
  const gantry = createStartGantry(points, elevations, resources)
  group.add(lotus.group)
  group.add(bridge.group)
  group.add(createPitComplex(points, elevations, resources))
  group.add(gantry.group)
  group.add(createVenueScreens(points, pack, resources))
  return { group, lotus, bridge, gantry }
}
