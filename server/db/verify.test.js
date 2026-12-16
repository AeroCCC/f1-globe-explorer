import { describe, expect, it } from 'vitest'
import { circuitSeed } from '../../src/features/circuits/circuitSeed.js'
import { verifyDatabase } from './verify.js'

describe('verifyDatabase', () => {
  it('accepts a current-season list that matches circuitSeed rounds', async () => {
    const query = async (text) => {
      expect(text).toMatch(/is_current_season = TRUE/i)
      return circuitSeed.map((circuit) => ({
        circuit_id: circuit.circuitId,
        season_round: circuit.seasonRound,
      }))
    }

    await expect(verifyDatabase(query)).resolves.toBe(circuitSeed.length)
  })

  it('fails when stale circuits are still marked current or rounds do not match', async () => {
    const query = async () => [
      ...circuitSeed.map((circuit) => ({
        circuit_id: circuit.circuitId,
        season_round: circuit.circuitId === 'marina_bay' ? 18 : circuit.seasonRound,
      })),
      { circuit_id: 'jeddah', season_round: 5 },
    ]

    await expect(verifyDatabase(query)).rejects.toThrow(/jeddah|marina_bay|current-season/)
  })
})
