import { describe, expect, it } from 'vitest'
import { circuitSeed } from '../circuits/circuitSeed'
import {
  MAX_COMPARE_CIRCUITS,
  buildCircuitCompareModel,
  clearCompareIds,
  getCompareEscapeAction,
  getNumericDelta,
  getRatingDelta,
  getRelativeBarRatios,
  getSharedAndUniqueTags,
  setSlotCircuit,
  shouldCollapseDrawerOnCompareOpen,
  swapCompareCircuits,
  toggleCompareCircuit,
} from './circuitCompare'

const monaco = circuitSeed.find((circuit) => circuit.circuitId === 'monaco')
const spa = circuitSeed.find((circuit) => circuit.circuitId === 'spa')
const marinaBay = circuitSeed.find((circuit) => circuit.circuitId === 'marina_bay')

describe('circuit compare state machine', () => {
  it('appends a circuit until two slots are filled', () => {
    expect(toggleCompareCircuit([], 'monaco')).toEqual(['monaco'])
    expect(toggleCompareCircuit(['monaco'], 'spa')).toEqual(['monaco', 'spa'])
    expect(MAX_COMPARE_CIRCUITS).toBe(2)
  })

  it('removes a circuit that is already in the compare list', () => {
    expect(toggleCompareCircuit(['monaco', 'spa'], 'monaco')).toEqual(['spa'])
    expect(toggleCompareCircuit(['monaco'], 'monaco')).toEqual([])
  })

  it('replaces the second slot when a third circuit is toggled in', () => {
    expect(toggleCompareCircuit(['monaco', 'spa'], 'marina_bay')).toEqual(['monaco', 'marina_bay'])
  })

  it('swaps slots when the chosen circuit already occupies the other slot', () => {
    expect(setSlotCircuit(['monaco', 'spa'], 0, 'spa')).toEqual(['spa', 'monaco'])
    expect(setSlotCircuit(['monaco', 'spa'], 1, 'monaco')).toEqual(['spa', 'monaco'])
  })

  it('fills or replaces a slot without duplicating a circuit', () => {
    expect(setSlotCircuit(['monaco'], 1, 'spa')).toEqual(['monaco', 'spa'])
    expect(setSlotCircuit(['monaco', 'spa'], 1, 'marina_bay')).toEqual(['monaco', 'marina_bay'])
    expect(setSlotCircuit(['monaco', 'spa'], 0, 'monaco')).toEqual(['monaco', 'spa'])
  })

  it('swaps and clears the compare pair', () => {
    expect(swapCompareCircuits(['monaco', 'spa'])).toEqual(['spa', 'monaco'])
    expect(swapCompareCircuits(['monaco'])).toEqual(['monaco'])
    expect(clearCompareIds()).toEqual([])
  })
})

describe('circuit compare calculations', () => {
  it('computes signed numeric deltas for length, turns, and first Grand Prix year', () => {
    expect(getNumericDelta(spa.lengthKm, monaco.lengthKm, 3)).toBeCloseTo(3.667, 3)
    expect(getNumericDelta(spa.turns, monaco.turns)).toBe(0)
    expect(getNumericDelta(spa.firstGrandPrix, monaco.firstGrandPrix)).toBe(0)
    expect(getNumericDelta(monaco.firstGrandPrix, spa.firstGrandPrix)).toBe(0)
    expect(getNumericDelta(monaco.lengthKm, spa.lengthKm, 3)).toBeCloseTo(-3.667, 3)
  })

  it('builds relative bar ratios against the larger value', () => {
    expect(getRelativeBarRatios(5, 10)).toEqual({ left: 0.5, right: 1 })
    expect(getRelativeBarRatios(0, 0)).toEqual({ left: 0, right: 0 })
    expect(getRelativeBarRatios(7, 7)).toEqual({ left: 1, right: 1 })
  })

  it('splits shared and unique tags without duplicates', () => {
    expect(getSharedAndUniqueTags(['街道赛道', '排位优先'], ['街道赛道', '夜赛'])).toEqual({
      shared: ['街道赛道'],
      leftOnly: ['排位优先'],
      rightOnly: ['夜赛'],
    })
  })

  it('computes rating level deltas', () => {
    expect(getRatingDelta(5, 2)).toBe(3)
    expect(getRatingDelta(2, 4)).toBe(-2)
    expect(getRatingDelta(3, 3)).toBe(0)
  })

  it('builds a 1v1 compare model from loaded circuit records', () => {
    const model = buildCircuitCompareModel(monaco, spa)

    expect(model.left.circuitId).toBe('monaco')
    expect(model.right.circuitId).toBe('spa')
    expect(model.length.delta).toBeCloseTo(monaco.lengthKm - spa.lengthKm, 3)
    expect(model.turns.delta).toBe(monaco.turns - spa.turns)
    expect(model.firstGrandPrix.delta).toBe(monaco.firstGrandPrix - spa.firstGrandPrix)
    expect(model.overtakingDifficulty.delta).toBe(
      model.left.rating.overtakingDifficulty.level - model.right.rating.overtakingDifficulty.level,
    )
    expect(model.tags.shared).toEqual(expect.any(Array))
    expect(model.length.bars.left).toBeGreaterThan(0)
    expect(model.length.bars.right).toBe(1)
  })

  it('returns a partial model when only one circuit is selected', () => {
    const model = buildCircuitCompareModel(marinaBay, null)

    expect(model.left.circuitId).toBe('marina_bay')
    expect(model.right).toBeNull()
    expect(model.length.delta).toBeNull()
    expect(model.tags.shared).toEqual([])
    expect(model.tags.leftOnly).toEqual(marinaBay.tags)
  })
})

describe('circuit compare overlay rules', () => {
  it('closes search first and only then the compare overlay', () => {
    expect(getCompareEscapeAction({ searchOpen: true, compareOpen: true })).toBe('ignore')
    expect(getCompareEscapeAction({ posterPreviewOpen: true, compareOpen: true })).toBe('close-poster-preview')
    expect(getCompareEscapeAction({ posterPreviewOpen: false, compareOpen: true })).toBe('close-compare')
    expect(getCompareEscapeAction({ searchOpen: false, compareOpen: true })).toBe('close-compare')
    expect(getCompareEscapeAction({ searchOpen: false, compareOpen: false })).toBe('none')
  })

  it('collapses the mobile circuit sheet when the compare overlay opens', () => {
    expect(shouldCollapseDrawerOnCompareOpen(true)).toBe(true)
    expect(shouldCollapseDrawerOnCompareOpen(false)).toBe(false)
  })
})
