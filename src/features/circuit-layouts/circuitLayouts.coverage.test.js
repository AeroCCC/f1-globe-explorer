import { readdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { circuitSeed } from '../circuits/circuitSeed.js'
import {
  boundingBox,
  classifyCurvature,
  EARTH_RADIUS_M,
  meanLngLat,
  openClosedRing,
  projectLngLatToEnu,
  toRadians,
} from './circuitLayoutMath.js'
import { hasCircuitLayout, listRegisteredLayoutIds } from './circuitLayoutRegistry.js'
import { loadCircuitLayout } from './loadCircuitLayout.js'

const DATA_DIR = resolve(dirname(fileURLToPath(import.meta.url)), 'data')
const SOURCE_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../../../data-src/f1-circuits')

function readLayout(circuitId) {
  return JSON.parse(readFileSync(resolve(DATA_DIR, `${circuitId}.json`), 'utf8'))
}

describe('circuit layout coverage', () => {
  it('registers exactly the current 23 season circuit ids', () => {
    const seasonIds = circuitSeed.map((circuit) => circuit.circuitId)
    expect(listRegisteredLayoutIds()).toEqual(seasonIds)
    expect(seasonIds).toHaveLength(23)
    expect(readdirSync(DATA_DIR).filter((name) => name.endsWith('.json')).sort()).toEqual(
      [...seasonIds].map((id) => `${id}.json`).sort(),
    )
    for (const circuitId of seasonIds) {
      expect(hasCircuitLayout(circuitId)).toBe(true)
    }
  })

  it('keeps every built layout within 1% of seed length, including Marina Bay 4.940 km', async () => {
    const marinaBay = circuitSeed.find((circuit) => circuit.circuitId === 'marina_bay')
    expect(marinaBay.lengthKm).toBe(4.94)

    for (const circuit of circuitSeed) {
      const layout = readLayout(circuit.circuitId)
      const loaded = await loadCircuitLayout(circuit.circuitId)
      expect(layout.circuitId).toBe(circuit.circuitId)
      expect(layout.unit).toBe('m')
      expect(layout.source.license).toBe('MIT')
      expect(layout.points.length).toBeGreaterThanOrEqual(20)
      expect(layout.stats.straightRatio).toBeGreaterThan(0)
      expect(layout.stats.straightRatio).toBeLessThan(1)
      expect(layout.stats.cornerCountEstimate).toBeGreaterThan(0)
      expect(layout.stats.cornerDensity).toBeGreaterThan(0)
      expect(loaded.measuredLengthM).toBe(layout.measuredLengthM)

      const seedM = circuit.lengthKm * 1000
      expect(Math.abs(layout.measuredLengthM - seedM) / seedM).toBeLessThanOrEqual(0.01)

      const classNames = new Set(layout.classes.map(([name]) => name))
      for (const name of classNames) {
        expect(['straight', 'medium', 'heavy']).toContain(name)
      }
    }
  })

  it('applies cos(latitude) so high-latitude Zandvoort is not stretched east-west', () => {
    const geojson = JSON.parse(readFileSync(resolve(SOURCE_DIR, 'nl-1948.geojson'), 'utf8'))
    const ring = openClosedRing(geojson.features[0].geometry.coordinates)
    const [originLng, originLat] = meanLngLat(ring)
    const uncorrected = ring.map(([lng, lat]) => [
      EARTH_RADIUS_M * toRadians(lng - originLng),
      EARTH_RADIUS_M * toRadians(lat - originLat),
    ])
    const corrected = ring.map(([lng, lat]) => projectLngLatToEnu(lng, lat, originLng, originLat))
    expect(boundingBox(corrected).spanX).toBeLessThan(boundingBox(uncorrected).spanX * 0.7)
    expect(readLayout('zandvoort').bbox.spanX).toBeLessThan(boundingBox(uncorrected).spanX)
  })

  it('classifies curvature radii into straight, medium, and heavy bands', () => {
    expect(classifyCurvature(1 / 800)).toBe('straight')
    expect(classifyCurvature(1 / 200)).toBe('medium')
    expect(classifyCurvature(1 / 80)).toBe('heavy')
  })
})
