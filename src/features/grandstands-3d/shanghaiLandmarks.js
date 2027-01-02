import {
  BoxGeometry,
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
  Vector2,
  Vector3,
} from 'three'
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

function placeBox(group, resources, x, y, y0, sx, sy, sz, material, yaw = 0) {
  const mesh = new Mesh(new BoxGeometry(sx, sy, sz), material)
  const three = enuToThree(x, y, y0 + sy / 2)
  mesh.position.set(...three)
  mesh.rotation.y = yaw
  return add(group, resources, mesh)
}

function latticeColumn(group, resources, x, y, height, material) {
  const bottom = columnBottom()
  placeBox(group, resources, x, y, bottom, 1.2, height + COLUMN_SINK_M, 1.2, material)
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
  const pos = new Vector3()
  placements.forEach((item, i) => {
    const umbrellaY = 15.2
    const three = enuToThree(item.x, item.y, umbrellaY)
    dummy.makeTranslation(three[0], three[1], three[2])
    canopy.setMatrixAt(i, dummy)
    const colH = umbrellaY - item.columnBottom
    const colThree = enuToThree(item.x, item.y, item.columnBottom + colH / 2)
    dummy.makeTranslation(colThree[0], colThree[1], colThree[2])
    dummy.scale(new Vector3(1, colH, 1))
    columns.setMatrixAt(i, dummy)
    for (let r = 0; r < ribCount; r += 1) {
      const yaw = (r / ribCount) * Math.PI * 2
      dummy.makeRotationY(yaw)
      dummy.setPosition(three[0], three[1] + 2.4, three[2])
      dummy.scale(new Vector3(1, 1, 1))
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
    const cableGeo = new CylinderGeometry(0.03, 0.03, 1, 4)
    const cableMat = mat('#9aa3ad')
    const cables = new InstancedMesh(cableGeo, cableMat, placements.length * 6)
    placements.forEach((item, i) => {
      for (let c = 0; c < 6; c += 1) {
        const yaw = (c / 6) * Math.PI * 2
        const rimX = item.x + Math.cos(yaw) * 13.2
        const rimY = item.y + Math.sin(yaw) * 13.2
        const top = enuToThree(rimX, rimY, 20.2)
        const bot = enuToThree(item.x, item.y, 15.4)
        pos.set((top[0] + bot[0]) / 2, (top[1] + bot[1]) / 2, (top[2] + bot[2]) / 2)
        const len = Math.hypot(top[0] - bot[0], top[1] - bot[1], top[2] - bot[2])
        dummy.identity()
        dummy.setPosition(pos)
        dummy.scale(new Vector3(1, len, 1))
        cables.setMatrixAt(i * 6 + c, dummy)
      }
    })
    cables.instanceMatrix.needsUpdate = true
    add(group, resources, cables)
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
  placeBox(group, resources, layout.center[0], layout.center[1], layout.deckBottom, 9, 3.2, layout.span, deckMat, yaw + Math.PI / 2)
  placeBox(group, resources, layout.center[0], layout.center[1], layout.deckBottom + 0.6, 9.2, 1.4, layout.span - 2, glassMat, yaw + Math.PI / 2)
  const pierMat = mat('#C5CCD0')
  for (const pier of layout.piers) {
    const h = layout.deckBottom - pier.bottom
    placeBox(group, resources, pier.x - tx * 2.2, pier.y - ty * 2.2, pier.bottom, 1.6, h, 1.6, pierMat)
    placeBox(group, resources, pier.x + tx * 2.2, pier.y + ty * 2.2, pier.bottom, 1.6, h, 1.6, pierMat)
  }

  const towerBottom = columnBottom()
  placeBox(group, resources, CONTROL_TOWER.x, CONTROL_TOWER.y, towerBottom, 22, 28 + COLUMN_SINK_M, 16, mat('#D9DDDF'))
  placeBox(
    group,
    resources,
    CONTROL_TOWER.x,
    CONTROL_TOWER.y,
    1.2,
    22.2,
    26,
    16.2,
    mat('#3E5566', { transparent: true, opacity: 0.7 }),
  )
  for (let floor = 4; floor <= 24; floor += 4) {
    placeBox(group, resources, CONTROL_TOWER.x, CONTROL_TOWER.y, floor, 22.4, 0.18, 16.4, mat('#8FA3B0'), 0)
  }
  placeBox(group, resources, CONTROL_TOWER.x, CONTROL_TOWER.y, 28, 60, 1.4, 18, deckMat)
  return { group, layout }
}

function pitBuilding(group, resources, a, b, garageMap) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const len = Math.hypot(dx, dy)
  const yaw = Math.atan2(dx, -dy)
  const cx = (a[0] + b[0]) / 2
  const cy = (a[1] + b[1]) / 2
  const bottom = columnBottom()
  placeBox(group, resources, cx, cy, bottom, 12, 5.5 + COLUMN_SINK_M, len, mat('#E1E3E0'), yaw)
  placeBox(group, resources, cx, cy, 5.5, 12.4, 5.5, len, mat('#4A6274', { transparent: true, opacity: 0.78 }), yaw)
  placeBox(group, resources, cx, cy, 11, 13, 5, len + 0.6, mat('#B1B7CB'), yaw)
  const bays = 24
  for (let i = 0; i < bays; i += 1) {
    const t = (i + 0.5) / bays
    const x = a[0] + dx * t
    const y = a[1] + dy * t
    placeBox(group, resources, x, y, 0.2, 0.3, 3.4, len / bays - 0.6, mat('#6F7479'), yaw)
  }
  if (garageMap) {
    const lintel = new Mesh(
      new BoxGeometry(0.12, 0.7, len * 0.92),
      mat('#ffffff', { map: garageMap }),
    )
    const three = enuToThree(cx, cy, 4.3)
    lintel.position.set(...three)
    lintel.rotation.y = yaw
    add(group, resources, lintel, { cast: false })
  }
}

export function createPitComplex(points, elevations, resources) {
  const group = new Group()
  const garageMap = resources.track(createGarageNumberTexture(CanvasTexture, 24))
  pitBuilding(group, resources, PIT_SOUTH[0], PIT_SOUTH[1], garageMap)
  pitBuilding(group, resources, PIT_NORTH[0], PIT_NORTH[1], garageMap)

  const wallMat = mat('#D8D8D4')
  const roofMat = mat('#E4E6E3')
  const postMat = mat('#BFC4C7')
  const start = 508
  const end = 522
  for (let i = start; i < end; i += 1) {
    const [nx, ny] = leftNormalAt(points, i)
    const side = -1
    const x = points[i][0] + nx * side * 17
    const y = points[i][1] + ny * side * 17
    const [tx, ty] = tangentAt(points, i)
    const yaw = Math.atan2(tx, -ty)
    const next = points[i + 1]
    const seg = Math.hypot(next[0] - points[i][0], next[1] - points[i][1])
    placeBox(group, resources, x, y, 0, 0.35, 1.1, seg, wallMat, yaw)
    placeBox(group, resources, x, y, 2.8, 2.4, 0.12, seg, roofMat, yaw)
    if ((i - start) % 1 === 0 && Math.round((i - start) * seg) % 6 < seg) {
      placeBox(group, resources, x, y, columnBottom(), 0.16, 2.8 + COLUMN_SINK_M, 0.16, postMat)
    }
  }
  return group
}

export function createStartGantry(points, elevations, resources) {
  const group = new Group()
  const layout = gantryLayout(points, elevations)
  const steel = mat('#C5CCD0')
  const stripeMap = resources.track(createEventStripeTexture(CanvasTexture))
  for (const column of layout.columns) {
    latticeColumn(group, resources, column.x, column.y, layout.beamBottom + 1.4, steel)
  }
  const [tx, ty] = tangentAt(points, layout.index)
  const yaw = Math.atan2(tx, -ty)
  placeBox(group, resources, layout.center[0], layout.center[1], layout.beamBottom, 1.4, 1.2, layout.span, steel, yaw + Math.PI / 2)
  const banner = new Mesh(
    new BoxGeometry(0.08, 0.9, layout.span - 1),
    stripeMap ? mat('#ffffff', { map: stripeMap }) : mat('#1F3A68'),
  )
  const bannerPos = enuToThree(layout.center[0], layout.center[1], layout.beamBottom + 0.6)
  banner.position.set(...bannerPos)
  banner.rotation.y = yaw + Math.PI / 2
  add(group, resources, banner, { cast: false })

  placeBox(group, resources, layout.center[0], layout.center[1], layout.beamBottom - 1.15, 0.2, 1.0, 3.2, mat('#15171A'), yaw)
  const lampMat = mat('#E1262F', { emissive: '#FF2A2A', emissiveIntensity: 1.6 })
  for (let i = 0; i < 5; i += 1) {
    const offset = (i - 2) * 0.55
    for (const row of [0.22, -0.22]) {
      const lamp = new Mesh(new CylinderGeometry(0.12, 0.12, 0.08, 10), lampMat)
      const three = enuToThree(
        layout.center[0] + tx * offset,
        layout.center[1] + ty * offset,
        layout.beamBottom - 1.15 + 0.5 + row,
      )
      lamp.position.set(...three)
      lamp.rotation.x = Math.PI / 2
      add(group, resources, lamp, { cast: false })
    }
  }
  resources.track(lampMat)
  return { group, layout }
}

export function createVenueScreens(points, pack, resources) {
  const group = new Group()
  const map = resources.track(createScreenTexture(CanvasTexture))
  const screenMat = map
    ? new MeshBasicMaterial({ map, side: DoubleSide })
    : new MeshBasicMaterial({ color: '#1b2836', side: DoubleSide })
  const steel = mat('#BFC4C7')
  for (const screen of uniqueStandScreens(pack)) {
    const [x, y] = screen.point
    const hit = nearestTrackIndex(points, [x, y])
    const yaw = Math.atan2(points[hit.index][0] - x, -(points[hit.index][1] - y))
    placeBox(group, resources, x, y, 6, 14, 8, 0.8, screenMat, yaw)
    placeBox(group, resources, x, y, 5.85, 14.4, 8.3, 0.28, steel, yaw)
    placeBox(group, resources, x - 5.2, y, columnBottom(), 0.7, 10 + COLUMN_SINK_M, 0.7, steel)
    placeBox(group, resources, x + 5.2, y, columnBottom(), 0.7, 10 + COLUMN_SINK_M, 0.7, steel)
    placeBox(group, resources, x, y + 1.6, 3.2, 0.18, 7.2, 0.18, steel)
  }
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
