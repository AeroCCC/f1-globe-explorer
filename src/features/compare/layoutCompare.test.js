import { describe, expect, it } from 'vitest'
import { circuitSeed } from '../circuits/circuitSeed.js'
import { sharedScaleSpanM } from '../circuit-layouts/circuitLayoutMath.js'
import {
  buildLayoutCompareMetrics,
  formatSignedKmFromMeters,
  seedCornerDensity,
} from './layoutCompare.js'

const monaco = circuitSeed.find((circuit) => circuit.circuitId === 'monaco')
const spa = circuitSeed.find((circuit) => circuit.circuitId === 'spa')
const marinaBay = circuitSeed.find((circuit) => circuit.circuitId === 'marina_bay')

describe('layout compare metrics', () => {
  it('uses seed turns and length for corner density, and measured meters for length delta', () => {
    expect(marinaBay.lengthKm).toBe(4.94)
    expect(seedCornerDensity(marinaBay)).toBeCloseTo(19 / 4.94, 6)

    const metrics = buildLayoutCompareMetrics(
      monaco,
      spa,
      { measuredLengthM: 3324, stats: { straightRatio: 0.373 } },
      { measuredLengthM: 6978, stats: { straightRatio: 0.64 } },
    )

    expect(metrics.measuredLength.delta).toBe(3324 - 6978)
    expect(formatSignedKmFromMeters(metrics.measuredLength.delta)).toBe('-3.654 公里')
    expect(metrics.straightRatio.left).toBe(0.373)
    expect(metrics.cornerDensity.left).toBeCloseTo(monaco.turns / monaco.lengthKm, 6)
  })

  it('uses the larger bounding-box side as the shared 1:1 scale', () => {
    expect(
      sharedScaleSpanM([
        { bbox: { spanX: 735, spanY: 972 } },
        { bbox: { spanX: 1271, spanY: 2061 } },
      ]),
    ).toBe(2061)
  })
})
