import { circuitSeed } from '../../src/features/circuits/circuitSeed.js'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createCircuitRepository } from '../repositories/circuitRepository.js'
import { query } from './client.js'

export async function seedCircuits(repository = createCircuitRepository(query)) {
  await repository.upsertCircuits(circuitSeed)
  const demotedCircuitIds = await repository.demoteStaleCurrentSeasonCircuits(
    circuitSeed.map((circuit) => circuit.circuitId),
  )

  return {
    seeded: circuitSeed.length,
    demotedCircuitIds,
  }
}

if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { seeded, demotedCircuitIds } = await seedCircuits()
  console.log(`Seeded ${seeded} circuit(s).`)
  console.log(`Demoted ${demotedCircuitIds.length} stale current-season circuit(s).`)
}
