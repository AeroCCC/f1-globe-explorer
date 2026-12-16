import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { circuitSeed } from '../../src/features/circuits/circuitSeed.js'
import { query } from './client.js'

export async function verifyDatabase(queryFn = query) {
  const rows = await queryFn(
    `SELECT circuit_id, season_round
     FROM circuits
     WHERE is_current_season = TRUE
     ORDER BY season_round ASC`,
  )
  const problems = []

  if (rows.length !== circuitSeed.length) {
    problems.push(`current-season count ${rows.length} !== circuitSeed length ${circuitSeed.length}`)
  }

  const roundsById = new Map(rows.map((row) => [row.circuit_id, Number(row.season_round)]))

  for (const circuit of circuitSeed) {
    if (!roundsById.has(circuit.circuitId)) {
      problems.push(`missing current-season circuit ${circuit.circuitId}`)
      continue
    }

    if (roundsById.get(circuit.circuitId) !== circuit.seasonRound) {
      problems.push(
        `season_round mismatch for ${circuit.circuitId}: database=${roundsById.get(circuit.circuitId)} seed=${circuit.seasonRound}`,
      )
    }
  }

  for (const circuitId of roundsById.keys()) {
    if (!circuitSeed.some((circuit) => circuit.circuitId === circuitId)) {
      problems.push(`unexpected current-season circuit ${circuitId}`)
    }
  }

  if (problems.length > 0) {
    throw new Error(problems.join('\n'))
  }

  return rows.length
}

if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const count = await verifyDatabase()
    console.log(`current-season circuits=${count}`)
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
