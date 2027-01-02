import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RingGeometry,
  Shape,
  ShapeGeometry,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { expandClasses } from './grandstand3dCars.js'
import { TRACK_HALF_WIDTH_M, enuToThree, leftNormalAt, wrapIndex } from './grandstand3dMath.js'
import { createCheckerTexture } from './proceduralTextures.js'
import {
  GRAVEL_RANGES,
  GROUND_BOUNDS,
  LAYER_Y,
  PADDOCK_ISLANDS,
  PADDOCK_WATER,
  PLAZA,
  START_INDEX,
  layerElevation,
  listPaddockHuts,
} from './venueAnchors.js'

function paint(color, extras = {}) {
  return new MeshStandardMaterial({ color, roughness: 0.92, ...extras })
}

function placeFlat(geometry, y) {
  geometry.rotateX(-Math.PI / 2)
  geometry.translate(0, y, 0)
  return geometry
}

function addMesh(group, resources, geometry, material, { receive = true, cast = false } = {}) {
  resources.track(geometry)
  resources.track(material)
  const mesh = new Mesh(geometry, material)
  mesh.receiveShadow = receive
  mesh.castShadow = cast
  group.add(mesh)
  return mesh
}

function rectGeometry(x0, y0, x1, y1, elev) {
  const positions = [
    ...enuToThree(x0, y0, elev),
    ...enuToThree(x1, y0, elev),
    ...enuToThree(x1, y1, elev),
    ...enuToThree(x0, y1, elev),
  ]
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  return geometry
}

function ribbonAlong(points, elevations, start, end, inner, outer, yLift) {
  const positions = []
  const indices = []
  const count = points.length
  const from = wrapIndex(start, count)
  const to = wrapIndex(end, count)
  const span = from <= to ? to - from : count - from + to
  for (let s = 0; s <= span; s += 1) {
    const index = wrapIndex(from + s, count)
    const [nx, ny] = leftNormalAt(points, index)
    const elev = (elevations[index] ?? 0) + yLift
    positions.push(
      ...enuToThree(points[index][0] + nx * inner, points[index][1] + ny * inner, elev),
      ...enuToThree(points[index][0] + nx * outer, points[index][1] + ny * outer, elev),
    )
  }
  for (let s = 0; s < span; s += 1) {
    const a = s * 2
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.computeVertexNormals()
  geometry.setIndex(indices)
  return geometry
}

function turnOutsideSign(points, index) {
  const prev = points[wrapIndex(index - 1, points.length)]
  const cur = points[index]
  const next = points[wrapIndex(index + 1, points.length)]
  const cross = (cur[0] - prev[0]) * (next[1] - cur[1]) - (cur[1] - prev[1]) * (next[0] - cur[0])
  return cross >= 0 ? -1 : 1
}

function shapeFromPolygon(polygon, elev) {
  const shape = new Shape()
  polygon.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)))
  shape.closePath()
  return placeFlat(new ShapeGeometry(shape), elev)
}

function ellipseGeometry(island, elev) {
  const shape = new Shape()
  shape.absellipse(island.cx, island.cy, island.rx, island.ry, 0, Math.PI * 2)
  return placeFlat(new ShapeGeometry(shape), elev)
}

function boxAt(x, y, zBottom, sx, sy, sz) {
  const geometry = new BufferGeometry()
  const hx = sx / 2
  const hz = sz / 2
  const y0 = zBottom
  const y1 = zBottom + sy
  const p = [
    [x - hx, y0, -(y - hz)],
    [x + hx, y0, -(y - hz)],
    [x + hx, y0, -(y + hz)],
    [x - hx, y0, -(y + hz)],
    [x - hx, y1, -(y - hz)],
    [x + hx, y1, -(y - hz)],
    [x + hx, y1, -(y + hz)],
    [x - hx, y1, -(y + hz)],
  ]
  const faces = [
    [0, 1, 2, 3],
    [4, 7, 6, 5],
    [0, 4, 5, 1],
    [1, 5, 6, 2],
    [2, 6, 7, 3],
    [3, 7, 4, 0],
  ]
  const positions = []
  const indices = []
  faces.forEach((face, fi) => {
    const base = fi * 4
    face.forEach((vi) => positions.push(...p[vi]))
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
  })
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.computeVertexNormals()
  geometry.setIndex(indices)
  return geometry
}

export function createPlazaAndPaddock(points, quality, resources) {
  const root = new Group()
  const pave = layerElevation('pave')
  addMesh(root, resources, placeFlat(new RingGeometry(PLAZA.mid, PLAZA.outer, 96), pave).translate(PLAZA.cx, 0, -PLAZA.cy), paint('#D6D2C6'))
  addMesh(
    root,
    resources,
    placeFlat(new RingGeometry(PLAZA.inner, PLAZA.mid, 96), layerElevation('plazaMid')).translate(PLAZA.cx, 0, -PLAZA.cy),
    paint('#C9C5B9'),
  )
  addMesh(
    root,
    resources,
    placeFlat(new CircleGeometry(PLAZA.inner, 96), layerElevation('plazaCenter')).translate(PLAZA.cx, 0, -PLAZA.cy),
    paint('#E3E1D9'),
  )

  for (let i = 0; i < 4; i += 1) {
    const angle = (i * Math.PI) / 2
    const width = 12
    const path = rectAlongRadial(PLAZA.cx, PLAZA.cy, angle, PLAZA.inner, PLAZA.outer, width, pave)
    addMesh(root, resources, path, paint('#E6E3DA'))
    addMesh(root, resources, rectAlongRadial(PLAZA.cx, PLAZA.cy, angle, PLAZA.inner, PLAZA.outer, 4, pave, width / 2 + 2.2), paint('#8FAE6E'))
    addMesh(root, resources, rectAlongRadial(PLAZA.cx, PLAZA.cy, angle, PLAZA.inner, PLAZA.outer, 4, pave, -(width / 2 + 2.2)), paint('#8FAE6E'))
  }

  addMesh(root, resources, shapeFromPolygon(PADDOCK_WATER, layerElevation('water')), paint('#7FA9BE', { roughness: 0.25 }))
  for (const island of PADDOCK_ISLANDS) {
    addMesh(root, resources, ellipseGeometry(island, layerElevation('island')), paint('#B4C795'))
  }

  const huts = listPaddockHuts(points)
  const walls = []
  const roofs = []
  for (const hut of huts) {
    walls.push(boxAt(hut.x, hut.y, -0.3, hut.w, hut.h, hut.d))
    roofs.push(boxAt(hut.x, hut.y, hut.h - 0.3, hut.w + 0.6, 0.35, hut.d + 0.6))
  }
  if (walls.length) {
    addMesh(root, resources, mergeGeometries(walls, false), paint('#E1E3E0'), { cast: true })
    addMesh(root, resources, mergeGeometries(roofs, false), paint('#B1B7CB'), { cast: true })
    walls.forEach((g) => g.dispose())
    roofs.forEach((g) => g.dispose())
  }

  const bridges = [
    boxAt(-160, -248, -0.3, 4, 0.55, 28),
    boxAt(-70, -228, -0.3, 26, 0.55, 4),
    boxAt(8, -226, -0.3, 4, 0.55, 24),
  ]
  addMesh(root, resources, mergeGeometries(bridges, false), paint('#C8C6BF'), { cast: true })
  bridges.forEach((g) => g.dispose())

  const roadY = layerElevation('road')
  const roads = [
    rectGeometry(GROUND_BOUNDS.minX + 40, -1030, GROUND_BOUNDS.maxX - 40, -1018, roadY),
    rectGeometry(GROUND_BOUNDS.minX + 40, 668, GROUND_BOUNDS.maxX - 40, 680, roadY),
    rectGeometry(-830, -1030, -818, 680, roadY),
    rectGeometry(818, -1030, 830, 680, roadY),
  ]
  addMesh(root, resources, mergeGeometries(roads, false), paint('#C8C6BF'))
  roads.forEach((g) => g.dispose())

  if (quality.parking) {
    addMesh(root, resources, rectGeometry(-960, -200, -860, 180, pave), paint('#D2CCBA'))
    addMesh(root, resources, rectGeometry(860, -200, 960, 180, pave), paint('#D2CCBA'))
  }
  return root
}

function rectAlongRadial(cx, cy, angle, r0, r1, width, elev, lateral = 0) {
  const dx = Math.cos(angle)
  const dy = Math.sin(angle)
  const px = -dy
  const py = dx
  const hw = width / 2
  const corners = [
    [cx + dx * r0 + px * (lateral - hw), cy + dy * r0 + py * (lateral - hw)],
    [cx + dx * r1 + px * (lateral - hw), cy + dy * r1 + py * (lateral - hw)],
    [cx + dx * r1 + px * (lateral + hw), cy + dy * r1 + py * (lateral + hw)],
    [cx + dx * r0 + px * (lateral + hw), cy + dy * r0 + py * (lateral + hw)],
  ]
  const positions = corners.flatMap(([x, y]) => enuToThree(x, y, elev))
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  return geometry
}

export function createTrackMarkings(layout, elevations, resources) {
  const points = layout.points
  const classes = expandClasses(layout)
  const group = new Group()
  const gravel = []
  for (const [start, end] of GRAVEL_RANGES) {
    const span = end - start
    for (let i = start; i < end; i += 1) {
      const side = turnOutsideSign(points, i)
      const t = (i - start) / Math.max(1, span)
      const width = 12 + 18 * Math.sin(Math.PI * t)
      gravel.push(ribbonAlong(points, elevations, i, i + 1, side * 8.2, side * (8.2 + width), LAYER_Y.gravel))
    }
  }
  if (gravel.length) {
    addMesh(group, resources, mergeGeometries(gravel, false), paint('#D8CBA8'))
    gravel.forEach((g) => g.dispose())
  }

  addMesh(group, resources, ribbonAlong(points, elevations, 0, points.length, 6.6, 6.8, LAYER_Y.line), paint('#F2F2EE'))
  addMesh(group, resources, ribbonAlong(points, elevations, 0, points.length, -6.8, -6.6, LAYER_Y.line), paint('#F2F2EE'))

  const yellow = []
  for (let i = 0; i < points.length; i += 1) {
    if (classes[i] !== 'straight') continue
    yellow.push(ribbonAlong(points, elevations, i, i + 1, TRACK_HALF_WIDTH_M + 1.25, TRACK_HALF_WIDTH_M + 1.4, LAYER_Y.kerb))
    yellow.push(ribbonAlong(points, elevations, i, i + 1, -(TRACK_HALF_WIDTH_M + 1.4), -(TRACK_HALF_WIDTH_M + 1.25), LAYER_Y.kerb))
  }
  if (yellow.length) {
    addMesh(group, resources, mergeGeometries(yellow, false), paint('#E6C84A'))
    yellow.forEach((g) => g.dispose())
  }

  const checker = createCheckerTexture(CanvasTexture)
  const start = startLineGeometry(points, elevations, START_INDEX)
  const startMat = checker
    ? new MeshBasicMaterial({ map: checker, side: DoubleSide })
    : new MeshBasicMaterial({ color: '#F4F1EA', side: DoubleSide })
  addMesh(group, resources, start, startMat)
  if (checker) resources.track(checker)

  const grids = []
  for (let col = 0; col < 2; col += 1) {
    for (let n = 0; n < 10; n += 1) {
      const dist = 8 + n * 8 + col * 4
      grids.push(gridSlotGeometry(points, elevations, START_INDEX, dist, col === 0 ? 2.4 : -2.4))
    }
  }
  addMesh(group, resources, mergeGeometries(grids, false), paint('#F4F1EA'))
  grids.forEach((g) => g.dispose())
  return group
}

function startLineGeometry(points, elevations, index) {
  const [nx, ny] = leftNormalAt(points, index)
  const [tx, ty] = [ny, -nx]
  const elev = (elevations[index] ?? 0) + LAYER_Y.grid
  const hw = 7
  const hd = 0.6
  const corners = [
    [points[index][0] + nx * hw + tx * hd, points[index][1] + ny * hw + ty * hd],
    [points[index][0] - nx * hw + tx * hd, points[index][1] - ny * hw + ty * hd],
    [points[index][0] - nx * hw - tx * hd, points[index][1] - ny * hw - ty * hd],
    [points[index][0] + nx * hw - tx * hd, points[index][1] + ny * hw - ty * hd],
  ]
  const positions = corners.flatMap(([x, y]) => enuToThree(x, y, elev))
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]), 2))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  return geometry
}

function gridSlotGeometry(points, elevations, startIndex, distBackM, lateral) {
  let remain = distBackM
  let index = startIndex
  while (remain > 0) {
    const prev = wrapIndex(index - 1, points.length)
    const step = Math.hypot(points[index][0] - points[prev][0], points[index][1] - points[prev][1]) || 1
    if (remain <= step) {
      const t = remain / step
      const x = points[index][0] + (points[prev][0] - points[index][0]) * t
      const y = points[index][1] + (points[prev][1] - points[index][1]) * t
      const [nx, ny] = leftNormalAt(points, index)
      const elev = (elevations[index] ?? 0) + LAYER_Y.grid
      return rectGeometry(x + nx * lateral - 1.1, y + ny * lateral - 0.7, x + nx * lateral + 1.1, y + ny * lateral + 0.7, elev)
    }
    remain -= step
    index = prev
  }
  return rectGeometry(0, 0, 1, 1, LAYER_Y.grid)
}

export { boxAt }
