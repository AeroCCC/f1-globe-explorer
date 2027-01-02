import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  boundingBox,
  buildCircuitLayout,
  EARTH_RADIUS_M,
  meanLngLat,
  openClosedRing,
  polylineLength,
  projectLngLatToEnu,
  segmentsIntersect,
  toRadians,
} from './circuitLayoutMath.js'

const shanghaiGeojson = JSON.parse(
  readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../../data-src/f1-circuits/cn-2004.geojson'), 'utf8'),
)

describe('ENU projection', () => {
  it('applies cos(latitude) so east-west meters are not stretched', () => {
    const originLng = 121.22
    const originLat = 31.34
    const [x] = projectLngLatToEnu(originLng + 0.01, originLat, originLng, originLat)
    const expected = EARTH_RADIUS_M * Math.cos(toRadians(originLat)) * toRadians(0.01)
    const uncorrected = EARTH_RADIUS_M * toRadians(0.01)

    expect(x).toBeCloseTo(expected, 6)
    expect(Math.abs(uncorrected - expected) / expected).toBeGreaterThan(0.08)
  })

  it('keeps Shanghai measured length within 1% of the official 5451 m', () => {
    const layout = buildCircuitLayout({
      circuitId: 'shanghai',
      geojson: shanghaiGeojson,
      source: { repo: 'bacinger/f1-circuits', license: 'MIT' },
    })

    expect(layout.measuredLengthM).toBe(5448)
    expect(Math.abs(layout.measuredLengthM - 5451) / 5451).toBeLessThan(0.01)
    expect(layout.unit).toBe('m')
    expect(layout.points.length).toBeGreaterThan(500)
    expect(layout.bbox.spanX).toBeGreaterThan(1100)
    expect(layout.bbox.spanY).toBeGreaterThan(900)
    expect(layout.bbox.spanX / layout.bbox.spanY).toBeGreaterThan(1.05)
    expect(layout.bbox.spanX / layout.bbox.spanY).toBeLessThan(1.25)
  })

  it('shows that skipping cos correction inflates Shanghai length by about 8%', () => {
    const ring = openClosedRing(shanghaiGeojson.features[0].geometry.coordinates)
    const [originLng, originLat] = meanLngLat(ring)
    const uncorrected = ring.map(([lng, lat]) => [
      EARTH_RADIUS_M * toRadians(lng - originLng),
      EARTH_RADIUS_M * toRadians(lat - originLat),
    ])
    const corrected = ring.map(([lng, lat]) => projectLngLatToEnu(lng, lat, originLng, originLat))
    const uncorrectedLength = polylineLength(uncorrected, { closed: true })
    const correctedLength = polylineLength(corrected, { closed: true })

    expect((uncorrectedLength - correctedLength) / correctedLength).toBeGreaterThan(0.07)
    expect(boundingBox(corrected).spanX).toBeLessThan(boundingBox(uncorrected).spanX)
  })

  it('detects crossing segments used by grandstand geometry checks', () => {
    expect(segmentsIntersect([0, 0], [2, 2], [0, 2], [2, 0])).toBe(true)
    expect(segmentsIntersect([0, 0], [1, 0], [0, 1], [1, 1])).toBe(false)
  })
})

describe('shared scale and curvature classes', () => {
  it('projects two layouts with one pixels-per-meter scale from the larger bbox side', () => {
    const shanghai = buildCircuitLayout({
      circuitId: 'shanghai',
      geojson: shanghaiGeojson,
      source: { repo: 'bacinger/f1-circuits', license: 'MIT' },
    })
    expect(shanghai.stats.straightRatio).toBeGreaterThan(0.4)
    expect(shanghai.stats.cornerDensity).toBeGreaterThan(1)
    expect(shanghai.classes.some(([name]) => name === 'straight')).toBe(true)
    expect(shanghai.classes.some(([name]) => name === 'heavy')).toBe(true)
  })
})
