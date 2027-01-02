import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import shanghaiLayout from '../circuit-layouts/data/shanghai.json'
import shanghaiPack from '../grandstands/data/shanghai.json'
import { buildTrackElevation } from './grandstand3dMath.js'
import { QUALITY_TIERS, getInitialQualityPreset, resolveQualityTier } from './grandstand3dQuality.js'
import { createSceneResources } from './sceneResources.js'
import {
  GROUND_BOUNDS,
  PADDOCK_WATER,
  PLAZA,
  groundContainsPlazaSouth,
  groundElevationAt,
  listPaddockHuts,
  minDistanceToTrack,
  plazaSouthY,
  samplePolygonEdges,
  sampleRing,
  uniqueStandScreens,
} from './venueAnchors.js'
import {
  bridgeLayout,
  gantryLayout,
  listLotusCableSegments,
  listLotusPlacements,
  pitComplexLayout,
} from './shanghaiLandmarks.js'
import { DRAW_CALL_BUDGET, assembleShanghaiScene } from './sceneBudget.js'
import {
  PLAZA_BED_Y,
  PLAZA_PATH_Y,
  createPlazaAndPaddock,
  createTrackMarkings,
  createWhiteEdgeGeometries,
  geometryNormalStats,
  geometryTriangleCount,
  listGridSlots,
  ribbonAlong,
} from './venueTerrain.js'

const points = shanghaiLayout.points
const elevations = buildTrackElevation(points, shanghaiPack.view3dDefaults.elevationProfile)
const here = dirname(fileURLToPath(import.meta.url))

describe('shanghai 3D V2a layout constraints', () => {
  it('keeps plaza, paddock huts and water polygons off the racing surface', () => {
    const plazaOuter = sampleRing(PLAZA.cx, PLAZA.cy, PLAZA.outer, 96)
    expect(minDistanceToTrack(points, plazaOuter)).toBeGreaterThanOrEqual(150)
    const huts = listPaddockHuts(points)
    expect(huts.length).toBeGreaterThanOrEqual(18)
    expect(huts.length).toBeLessThanOrEqual(26)
    for (const hut of huts) {
      expect(minDistanceToTrack(points, [[hut.x, hut.y]])).toBeGreaterThanOrEqual(60)
    }
    expect(minDistanceToTrack(points, samplePolygonEdges(PADDOCK_WATER))).toBeGreaterThan(8)
  })

  it('extends the ground plane past the plaza southern rim', () => {
    expect(plazaSouthY()).toBeCloseTo(-976, 5)
    expect(GROUND_BOUNDS.minY).toBeLessThanOrEqual(plazaSouthY())
    expect(groundContainsPlazaSouth()).toBe(true)
    expect(GROUND_BOUNDS.minX).toBe(-1000)
    expect(GROUND_BOUNDS.maxX).toBe(1000)
    expect(GROUND_BOUNDS.maxY).toBe(900)
  })

  it('anchors gantry, bridge, lotus and columns to the required clearances', () => {
    const gantry = gantryLayout(points, elevations)
    expect(gantry.beamBottom).toBeGreaterThanOrEqual(7.5)
    for (const column of gantry.columns) {
      expect(column.bottom).toBeLessThanOrEqual(groundElevationAt() - 0.2)
    }
    const bridge = bridgeLayout(points, elevations)
    expect(bridge.deckBottom).toBeGreaterThanOrEqual(bridge.trackElev + 14)
    for (const pier of bridge.piers) {
      expect(pier.trackDistance).toBeGreaterThanOrEqual(25)
      expect(pier.bottom).toBeLessThanOrEqual(groundElevationAt() - 0.2)
    }
    const lotus = listLotusPlacements(points, elevations, shanghaiPack)
    expect(lotus.filter((item) => item.standId === 'shanghai-h').length).toBeGreaterThanOrEqual(8)
    expect(lotus.filter((item) => item.standId === 'shanghai-k').length).toBeGreaterThanOrEqual(5)
    for (const item of lotus) {
      expect(item.trackDistance).toBeGreaterThanOrEqual(45)
      expect(item.columnBottom).toBeLessThanOrEqual(groundElevationAt() - 0.2)
    }
  })

  it('keeps the five original screen anchors for HUD bearings', () => {
    const screens = uniqueStandScreens(shanghaiPack)
    expect(screens.map((item) => item.id).sort()).toEqual(
      ['e-screen-1', 'e-screen-2', 'pit-main', 't1-screen', 't14-screen'].sort(),
    )
  })
})

describe('shanghai 3D V2a quality and resources', () => {
  it('exposes complete LOD fields and starts mobile sessions on medium', () => {
    for (const id of ['high', 'medium', 'low']) {
      const tier = resolveQualityTier(id)
      expect(tier.shadows).toBeTypeOf('boolean')
      expect(tier.shadowMapSize).toBeTypeOf('number')
      expect(tier.skyTextureSize).toHaveLength(2)
      expect(tier.lotusSegments).toBeGreaterThan(0)
    }
    expect(QUALITY_TIERS.high.shadowMapSize).toBe(2048)
    expect(QUALITY_TIERS.medium.shadowMapSize).toBe(1024)
    expect(QUALITY_TIERS.low.shadows).toBe(false)
    expect(QUALITY_TIERS.high.fence).toBe('texture')
    expect(QUALITY_TIERS.medium.fence).toBe('texture')
    expect(QUALITY_TIERS.low.fence).toBe('simple')
    expect(QUALITY_TIERS.medium.hutShadows).toBe(false)
    expect(QUALITY_TIERS.high.lotusSegments).toBe(24)
    expect(QUALITY_TIERS.medium.lotusSegments).toBe(16)
    expect(QUALITY_TIERS.low.lotusSegments).toBe(10)
    expect(getInitialQualityPreset({ matchMedia: () => ({ matches: true }), innerWidth: 1280 })).toBe('medium')
    expect(getInitialQualityPreset({ matchMedia: () => ({ matches: false }), innerWidth: 390 })).toBe('medium')
    expect(getInitialQualityPreset({ matchMedia: () => ({ matches: false }), innerWidth: 1280 })).toBe('high')
  })

  it('scans grandstands-3d sources for disallowed trademark tokens', () => {
    const banned = ['Heineken', 'Pirelli', 'Formula', 'FIA', 'DHL', 'Rolex']
    const files = readdirSync(here).filter((name) => /\.(js|jsx|css)$/.test(name) && !name.endsWith('.test.js'))
    for (const name of files) {
      const text = readFileSync(join(here, name), 'utf8')
      for (const token of banned) {
        expect(text.includes(token), `${name} contains ${token}`).toBe(false)
      }
    }
  })

  it('tracks imperative resources and disposes them completely', () => {
    const bag = createSceneResources()
    const geometry = { dispose: vi.fn() }
    const texture = { isTexture: true, dispose: vi.fn() }
    const material = { isMaterial: true, map: texture, dispose: vi.fn() }
    const instanced = {
      isInstancedMesh: true,
      geometry: { dispose: vi.fn() },
      material: { isMaterial: true, dispose: vi.fn() },
      dispose: vi.fn(),
    }
    const light = {
      shadow: { map: { dispose: vi.fn() }, dispose: vi.fn() },
      dispose: vi.fn(),
    }
    bag.track(geometry)
    bag.track(material)
    bag.track(instanced)
    bag.track(light)
    bag.disposeAll()
    expect(geometry.dispose).toHaveBeenCalledTimes(1)
    expect(material.dispose).toHaveBeenCalledTimes(1)
    expect(texture.dispose).toHaveBeenCalledTimes(1)
    expect(instanced.geometry.dispose).toHaveBeenCalledTimes(1)
    expect(instanced.material.dispose).toHaveBeenCalledTimes(1)
    expect(instanced.dispose).toHaveBeenCalledTimes(1)
    expect(light.shadow.map.dispose).toHaveBeenCalledTimes(1)
    expect(light.dispose).toHaveBeenCalledTimes(1)
    expect(bag.items).toHaveLength(0)
  })
})

describe('shanghai 3D V2a review fixes', () => {
  it('keeps terrain ribbon normals finite and facing upward', () => {
    const gravel = ribbonAlong(points, elevations, 8, 20, 8.2, 22, 0.012)
    const yellow = ribbonAlong(points, elevations, 0, 7, 8.25, 8.4, 0.03)
    const edges = createWhiteEdgeGeometries(points, elevations)
    for (const geometry of [gravel, yellow, edges.left, edges.right]) {
      const stats = geometryNormalStats(geometry)
      expect(stats.nan).toBe(false)
      expect(stats.minNy).toBeGreaterThan(0.5)
    }
    const resources = createSceneResources()
    const markings = createTrackMarkings(shanghaiLayout, elevations, resources)
    const plaza = createPlazaAndPaddock(points, resolveQualityTier('high'), resources)
    markings.traverse((node) => {
      if (!node.geometry?.getAttribute('normal')) return
      const stats = geometryNormalStats(node.geometry)
      expect(stats.nan, node.uuid).toBe(false)
      expect(stats.minNy, node.uuid).toBeGreaterThan(0.5)
    })
    plaza.traverse((node) => {
      const geometry = node.geometry
      const normal = geometry?.getAttribute?.('normal')
      const position = geometry?.getAttribute?.('position')
      if (!normal || !position) return
      const stats = geometryNormalStats(geometry)
      expect(stats.nan, node.uuid).toBe(false)
      let minY = Infinity
      let maxY = -Infinity
      for (let i = 0; i < position.count; i += 1) {
        minY = Math.min(minY, position.getY(i))
        maxY = Math.max(maxY, position.getY(i))
      }
      if (maxY - minY < 0.05) expect(stats.minNy, node.uuid).toBeGreaterThan(0.5)
    })
    resources.disposeAll()
  })

  it('builds closed-loop white edge lines with triangles', () => {
    const edges = createWhiteEdgeGeometries(points, elevations)
    for (const geometry of [edges.left, edges.right]) {
      expect(geometry.getAttribute('position').count).toBeGreaterThan(0)
      expect(geometryTriangleCount(geometry)).toBeGreaterThan(0)
    }
  })

  it('layers plaza paths and flower beds above the rings', () => {
    expect(PLAZA_PATH_Y).toBeGreaterThanOrEqual(0.016)
    expect(PLAZA_BED_Y).toBeGreaterThanOrEqual(0.016)
    expect(PLAZA_PATH_Y).toBeGreaterThan(PLAZA_BED_Y)
    const resources = createSceneResources()
    const plaza = createPlazaAndPaddock(points, resolveQualityTier('high'), resources)
    const layerYs = []
    plaza.traverse((node) => {
      const position = node.geometry?.getAttribute?.('position')
      if (!position) return
      const ys = []
      for (let i = 0; i < position.count; i += 1) ys.push(position.getY(i))
      const minY = Math.min(...ys)
      const maxY = Math.max(...ys)
      if (minY >= 0.0155 && maxY <= 0.0185) layerYs.push(minY, maxY)
    })
    expect(layerYs.some((y) => Math.abs(y - PLAZA_BED_Y) < 1e-6)).toBe(true)
    expect(layerYs.some((y) => Math.abs(y - PLAZA_PATH_Y) < 1e-6)).toBe(true)
    expect(Math.min(...layerYs)).toBeGreaterThanOrEqual(0.016)
    resources.disposeAll()
  })

  it('keeps lotus cables below the canopy peak and anchored to rim and column', () => {
    const placements = listLotusPlacements(points, elevations, shanghaiPack)
    const cables = listLotusCableSegments(placements)
    expect(cables.length).toBe(placements.length * 6)
    for (const cable of cables) {
      expect(cable.rim[2]).toBeLessThan(cable.canopyMaxY)
      expect(cable.hub[2]).toBeLessThan(cable.canopyMaxY)
      expect(cable.hub[2]).toBeLessThan(cable.rim[2])
    }
  })

  it('places one 30 m pit hall with 24 numbered doors on the track-facing facade', () => {
    const pit = pitComplexLayout()
    expect(pit.width).toBe(30)
    expect(pit.doors).toHaveLength(24)
    expect(pit.faceY).toBeLessThan(pit.cy)
  })

  it('aligns twenty start grid slots to the local track tangent', () => {
    const slots = listGridSlots(points, elevations)
    expect(slots).toHaveLength(20)
    for (const slot of slots) {
      expect(Math.hypot(slot.tx, slot.ty)).toBeCloseTo(1, 5)
    }
    const resources = createSceneResources()
    const markings = createTrackMarkings(shanghaiLayout, elevations, resources)
    let gridMesh = null
    markings.traverse((node) => {
      if (node.geometry?.getAttribute('position')?.count === 320) gridMesh = node
    })
    expect(gridMesh).toBeTruthy()
    const position = gridMesh.geometry.getAttribute('position')
    const index = gridMesh.geometry.getIndex()
    let downward = 0
    for (let t = 0; t < index.count; t += 3) {
      const a = index.getX(t)
      const b = index.getX(t + 1)
      const c = index.getX(t + 2)
      const ny =
        (position.getZ(b) - position.getZ(a)) * (position.getX(c) - position.getX(a)) -
        (position.getX(b) - position.getX(a)) * (position.getZ(c) - position.getZ(a))
      if (ny <= 0) downward += 1
    }
    expect(downward).toBe(0)
    resources.disposeAll()
  })

  it('keeps high/medium/low drawables within the review budget', () => {
    for (const id of ['high', 'medium', 'low']) {
      const scene = assembleShanghaiScene({
        layout: shanghaiLayout,
        pack: shanghaiPack,
        elevations,
        qualityId: id,
      })
      expect(scene.drawables, id).toBeLessThanOrEqual(DRAW_CALL_BUDGET[id])
      scene.resources.disposeAll()
    }
  })
})
