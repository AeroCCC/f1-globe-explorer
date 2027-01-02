import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildAndWriteLayouts, CIRCUIT_LAYOUT_SOURCES } from './buildCircuitLayouts.js'

describe('buildCircuitLayouts', () => {
  it('only registers Shanghai in this PR and writes meter-based layout data', () => {
    expect(CIRCUIT_LAYOUT_SOURCES.map((item) => item.circuitId)).toEqual(['shanghai'])

    const outputDir = mkdtempSync(resolve(tmpdir(), 'circuit-layouts-'))
    const written = buildAndWriteLayouts({ outputDir })
    const layout = JSON.parse(readFileSync(resolve(outputDir, 'shanghai.json'), 'utf8'))

    expect(written).toHaveLength(1)
    expect(layout.circuitId).toBe('shanghai')
    expect(layout.source.license).toBe('MIT')
    expect(layout.source.file).toBe('circuits/cn-2004.geojson')
    expect(layout.measuredLengthM).toBe(5448)
    expect(layout.segments.SEG_BACK_STRAIGHT).toEqual([[321, 435]])
    expect(layout.points[0]).toHaveLength(2)
  })
})
