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
  listLotusPlacements,
} from './shanghaiLandmarks.js'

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
