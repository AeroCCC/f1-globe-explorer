import { describe, expect, it } from 'vitest'
import { circuitSeed } from '../../src/features/circuits/circuitSeed.js'
import { seedCircuits } from './seed.js'

describe('seedCircuits', () => {
  it('upserts the current seed and demotes stale current-season rows', async () => {
    const calls = []
    const repository = {
      upsertCircuits: async (circuits) => {
        calls.push({ type: 'upsert', ids: circuits.map((circuit) => circuit.circuitId) })
      },
      demoteStaleCurrentSeasonCircuits: async (ids) => {
        calls.push({ type: 'demote', ids })
        return ['jeddah', 'bahrain']
      },
    }

    const result = await seedCircuits(repository)

    expect(result.seeded).toBe(circuitSeed.length)
    expect(result.demotedCircuitIds).toEqual(['jeddah', 'bahrain'])
    expect(calls).toEqual([
      { type: 'upsert', ids: circuitSeed.map((circuit) => circuit.circuitId) },
      { type: 'demote', ids: circuitSeed.map((circuit) => circuit.circuitId) },
    ])
  })
})
