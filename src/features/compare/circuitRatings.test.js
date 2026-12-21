import { describe, expect, it } from 'vitest'
import { circuitSeed } from '../circuits/circuitSeed'
import {
  OVERTAKING_DIFFICULTY_LABELS,
  SAFETY_CAR_PROBABILITY_LABELS,
  circuitRatings,
  getCircuitRating,
} from './circuitRatings'

const currentSeasonIds = circuitSeed.filter((circuit) => circuit.isCurrentSeason).map((circuit) => circuit.circuitId)

function expectRatingBlock(block, labels) {
  expect(Number.isInteger(block.level)).toBe(true)
  expect(block.level).toBeGreaterThanOrEqual(1)
  expect(block.level).toBeLessThanOrEqual(5)
  expect(block.label).toBe(labels[block.level])
  expect(block.label).toMatch(/[\u4e00-\u9fff]/)
  expect(block.reason).toMatch(/[\u4e00-\u9fff]/)
  expect(block.reason.length).toBeGreaterThan(8)
}

describe('circuitRatings', () => {
  it('covers every current-season circuitId in circuitSeed with no extras', () => {
    expect(currentSeasonIds).toHaveLength(23)
    expect(Object.keys(circuitRatings).sort()).toEqual([...currentSeasonIds].sort())
  })

  it('gives each circuit integer 1-5 ratings with Chinese labels and reasons', () => {
    for (const circuitId of currentSeasonIds) {
      const rating = getCircuitRating(circuitId)
      expect(rating, circuitId).toBeTruthy()
      expectRatingBlock(rating.overtakingDifficulty, OVERTAKING_DIFFICULTY_LABELS)
      expectRatingBlock(rating.safetyCarProbability, SAFETY_CAR_PROBABILITY_LABELS)
    }
  })

  it('keeps ratings consistent with known circuit characteristics', () => {
    expect(getCircuitRating('monaco').overtakingDifficulty.level).toBe(5)
    expect(getCircuitRating('hungaroring').overtakingDifficulty.level).toBeGreaterThanOrEqual(4)
    expect(getCircuitRating('marina_bay').overtakingDifficulty.level).toBeGreaterThanOrEqual(4)
    expect(getCircuitRating('shanghai').overtakingDifficulty.level).toBeLessThanOrEqual(2)
    expect(getCircuitRating('marina_bay').safetyCarProbability.level).toBe(5)
    expect(getCircuitRating('baku').safetyCarProbability.level).toBeGreaterThanOrEqual(4)
    expect(getCircuitRating('gilles_villeneuve').safetyCarProbability.level).toBeGreaterThanOrEqual(4)
  })

  it('returns null for unknown circuit ids', () => {
    expect(getCircuitRating('bahrain')).toBeNull()
    expect(getCircuitRating('')).toBeNull()
  })
})
