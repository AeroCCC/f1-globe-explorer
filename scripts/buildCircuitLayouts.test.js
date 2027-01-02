import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { circuitSeed } from '../src/features/circuits/circuitSeed.js'
import { buildAndWriteLayouts, CIRCUIT_LAYOUT_SOURCES } from './buildCircuitLayouts.js'

describe('buildCircuitLayouts', () => {
  it('registers all 23 current-season circuits and writes meter-based layout data', () => {
    expect(CIRCUIT_LAYOUT_SOURCES).toHaveLength(23)
    expect(CIRCUIT_LAYOUT_SOURCES.map((item) => item.circuitId)).toEqual(circuitSeed.map((circuit) => circuit.circuitId))
    expect(CIRCUIT_LAYOUT_SOURCES.find((item) => item.circuitId === 'madring')?.file).toBe('es-2026.geojson')

    const outputDir = mkdtempSync(resolve(tmpdir(), 'circuit-layouts-'))
    const registryPath = resolve(outputDir, 'circuitLayoutRegistry.js')
    const written = buildAndWriteLayouts({ outputDir, registryPath })
    const shanghai = JSON.parse(readFileSync(resolve(outputDir, 'shanghai.json'), 'utf8'))
    const marinaBay = JSON.parse(readFileSync(resolve(outputDir, 'marina_bay.json'), 'utf8'))
    const registry = readFileSync(registryPath, 'utf8')

    expect(written).toHaveLength(23)
    expect(shanghai.circuitId).toBe('shanghai')
    expect(shanghai.source.license).toBe('MIT')
    expect(shanghai.source.file).toBe('circuits/cn-2004.geojson')
    expect(shanghai.measuredLengthM).toBe(5448)
    expect(shanghai.segments.SEG_BACK_STRAIGHT).toEqual([[321, 435]])
    expect(shanghai.points[0]).toHaveLength(2)
    expect(shanghai.stats.cornerDensity).toBeGreaterThan(0)
    expect(marinaBay.measuredLengthM).toBe(4943)
    expect(registry).toContain("madring: () => import('./data/madring.json')")
    expect(registry).toContain("marina_bay: () => import('./data/marina_bay.json')")
  })
})
