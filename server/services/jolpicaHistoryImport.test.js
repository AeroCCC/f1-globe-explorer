import { describe, expect, it } from 'vitest'
import { circuitSeed } from '../../src/features/circuits/circuitSeed'
import {
  JOLPICA_CIRCUIT_IDS,
  JOLPICA_UNAVAILABLE_CIRCUITS,
  buildHistoricalWinnerRecords,
  importCircuitHistories,
} from './jolpicaHistoryImport'

const racePayload = {
  season: '2025',
  round: '18',
  raceName: 'Singapore Grand Prix',
  date: '2025-10-05',
  Circuit: {
    Location: {
      locality: 'Singapore',
      country: 'Singapore',
    },
  },
  Results: [
    {
      position: '1',
      Driver: {
        givenName: 'George',
        familyName: 'Russell',
      },
      Constructor: {
        name: 'Mercedes',
      },
    },
  ],
}

describe('Jolpica history import service', () => {
  it('covers every current seed circuit and keeps Sepang history separate from Sakhir', () => {
    const seedIds = circuitSeed.map((circuit) => circuit.circuitId)
    const coveredCircuitIds = new Set([
      ...Object.keys(JOLPICA_CIRCUIT_IDS),
      ...Object.keys(JOLPICA_UNAVAILABLE_CIRCUITS),
    ])

    for (const circuitId of seedIds) {
      expect(coveredCircuitIds.has(circuitId), circuitId).toBe(true)
    }

    expect(JOLPICA_CIRCUIT_IDS.sepang).toBe('sepang')
    expect(JOLPICA_UNAVAILABLE_CIRCUITS).not.toHaveProperty('sepang')
    expect(JOLPICA_CIRCUIT_IDS.bahrain).toBe('bahrain')
    expect(JOLPICA_CIRCUIT_IDS.jeddah).toBe('jeddah')
    expect(seedIds).not.toContain('bahrain')
    expect(seedIds).not.toContain('jeddah')
    expect(JOLPICA_UNAVAILABLE_CIRCUITS.madring).toContain('2026 new venue')
  })

  it('builds normalized historical winner records from Jolpica races', () => {
    const records = buildHistoricalWinnerRecords('marina_bay', [racePayload])

    expect(records).toEqual([
      {
        circuitId: 'marina_bay',
        season: 2025,
        round: 18,
        raceName: 'Singapore Grand Prix',
        raceDate: '2025-10-05',
        location: 'Singapore, Singapore',
        raceStatus: 'completed',
        driverName: 'George Russell',
        constructorName: 'Mercedes',
        position: 1,
        source: 'jolpica',
      },
    ])
  })

  it('paginates Jolpica winner results and imports them without fabricating empty circuits', async () => {
    const requested = []
    const imported = []
    const jolpicaClient = {
      getCircuitWinnerResults: async (jolpicaCircuitId, { limit, offset }) => {
        requested.push({ jolpicaCircuitId, limit, offset })
        return {
          MRData: {
            total: '101',
            RaceTable: {
              Races: offset === 0 ? Array.from({ length: 100 }, () => racePayload) : [racePayload],
            },
          },
        }
      },
    }
    const raceRepository = {
      upsertRaceWinner: async (record) => {
        imported.push(record)
      },
    }

    const result = await importCircuitHistories({
      circuits: [{ circuitId: 'marina_bay' }, { circuitId: 'madring' }],
      circuitMap: { marina_bay: 'marina_bay', madring: 'madring' },
      unavailableCircuitReasons: {},
      jolpicaClient,
      raceRepository,
    })

    expect(requested).toEqual([
      { jolpicaCircuitId: 'marina_bay', limit: 100, offset: 0 },
      { jolpicaCircuitId: 'marina_bay', limit: 100, offset: 100 },
      { jolpicaCircuitId: 'madring', limit: 100, offset: 0 },
      { jolpicaCircuitId: 'madring', limit: 100, offset: 100 },
    ])
    expect(imported).toHaveLength(202)
    expect(result).toEqual({
      importedRaces: 202,
      circuits: [
        { circuitId: 'marina_bay', jolpicaCircuitId: 'marina_bay', importedRaces: 101 },
        { circuitId: 'madring', jolpicaCircuitId: 'madring', importedRaces: 101 },
      ],
      skipped: [],
      errors: [],
    })
  })

  it('skips circuits with explicit unavailable Jolpica history reasons', async () => {
    const requested = []
    const jolpicaClient = {
      getCircuitWinnerResults: async (jolpicaCircuitId) => {
        requested.push(jolpicaCircuitId)
        return { MRData: { total: '0', RaceTable: { Races: [] } } }
      },
    }
    const raceRepository = {
      upsertRaceWinner: async () => {},
    }

    const result = await importCircuitHistories({
      circuits: [{ circuitId: 'madring' }],
      jolpicaClient,
      raceRepository,
    })

    expect(requested).toEqual([])
    expect(result).toEqual({
      importedRaces: 0,
      circuits: [],
      skipped: [
        {
          circuitId: 'madring',
          reason: '2026 new venue; Jolpica/Ergast has no historical race winner results for this circuit yet',
        },
      ],
      errors: [],
    })
  })
})
