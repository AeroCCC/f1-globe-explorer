import { describe, expect, it, vi } from 'vitest'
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
    // 马德里已有 2026 正赛冠军，必须走 Jolpica 映射，不能再默认跳过。
    expect(JOLPICA_CIRCUIT_IDS.madring).toBe('madring')
    expect(JOLPICA_UNAVAILABLE_CIRCUITS).not.toHaveProperty('madring')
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

    const sleep = vi.fn(async () => {})
    const result = await importCircuitHistories({
      circuits: [{ circuitId: 'marina_bay' }, { circuitId: 'madring' }],
      circuitMap: { marina_bay: 'marina_bay', madring: 'madring' },
      unavailableCircuitReasons: {},
      jolpicaClient,
      raceRepository,
      sleep,
      requestSpacingMs: 0,
    })

    expect(requested).toEqual([
      { jolpicaCircuitId: 'marina_bay', limit: 100, offset: 0 },
      { jolpicaCircuitId: 'marina_bay', limit: 100, offset: 100 },
      { jolpicaCircuitId: 'madring', limit: 100, offset: 0 },
      { jolpicaCircuitId: 'madring', limit: 100, offset: 100 },
    ])
    expect(imported).toHaveLength(202)
    expect(sleep).not.toHaveBeenCalled()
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

  it('imports the 2026 Spanish Grand Prix winner for madring through the default Jolpica path', async () => {
    const requested = []
    const imported = []
    const jolpicaClient = {
      getCircuitWinnerResults: async (jolpicaCircuitId) => {
        requested.push(jolpicaCircuitId)
        return {
          MRData: {
            total: '1',
            RaceTable: {
              Races: [
                {
                  season: '2026',
                  round: '14',
                  raceName: 'Spanish Grand Prix',
                  date: '2026-09-13',
                  Circuit: {
                    Location: {
                      locality: 'Madrid',
                      country: 'Spain',
                    },
                  },
                  Results: [
                    {
                      position: '1',
                      Driver: {
                        givenName: 'Andrea Kimi',
                        familyName: 'Antonelli',
                      },
                      Constructor: {
                        name: 'Mercedes',
                      },
                    },
                  ],
                },
              ],
            },
          },
        }
      },
    }

    const result = await importCircuitHistories({
      circuits: [{ circuitId: 'madring' }],
      jolpicaClient,
      raceRepository: {
        upsertRaceWinners: async (records) => {
          imported.push(...records)
        },
      },
      requestSpacingMs: 0,
    })

    expect(requested).toEqual(['madring'])
    expect(imported).toEqual([
      {
        circuitId: 'madring',
        season: 2026,
        round: 14,
        raceName: 'Spanish Grand Prix',
        raceDate: '2026-09-13',
        location: 'Madrid, Spain',
        raceStatus: 'completed',
        driverName: 'Andrea Kimi Antonelli',
        constructorName: 'Mercedes',
        position: 1,
        source: 'jolpica',
      },
    ])
    expect(result).toEqual({
      importedRaces: 1,
      circuits: [{ circuitId: 'madring', jolpicaCircuitId: 'madring', importedRaces: 1 }],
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
      unavailableCircuitReasons: {
        madring: 'explicit skip for test coverage',
      },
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
          reason: 'explicit skip for test coverage',
        },
      ],
      errors: [],
    })
  })

  it('waits between consecutive Jolpica requests, including paginated reads', async () => {
    const requested = []
    const jolpicaClient = {
      getCircuitWinnerResults: async (jolpicaCircuitId, { offset }) => {
        requested.push({ jolpicaCircuitId, offset })
        const firstPage = offset === 0 && jolpicaCircuitId === 'losail'
        return {
          MRData: {
            total: firstPage ? '101' : '1',
            RaceTable: {
              Races: firstPage ? Array.from({ length: 100 }, () => racePayload) : [racePayload],
            },
          },
        }
      },
    }
    const sleep = vi.fn(async () => {})

    await importCircuitHistories({
      circuits: [{ circuitId: 'lusail' }, { circuitId: 'madring' }, { circuitId: 'yas_marina' }],
      circuitMap: { lusail: 'losail', yas_marina: 'yas_marina' },
      unavailableCircuitReasons: {
        madring: '2026 new venue; Jolpica/Ergast has no historical race winner results for this circuit yet',
      },
      jolpicaClient,
      raceRepository: { upsertRaceWinners: async () => {} },
      sleep,
      requestSpacingMs: 300,
    })

    expect(requested).toEqual([
      { jolpicaCircuitId: 'losail', offset: 0 },
      { jolpicaCircuitId: 'losail', offset: 100 },
      { jolpicaCircuitId: 'yas_marina', offset: 0 },
    ])
    expect(sleep.mock.calls.map(([delay]) => delay)).toEqual([300, 300])
  })

  it('uses the default polite spacing when history import does not override it', async () => {
    const sleep = vi.fn(async () => {})

    await importCircuitHistories({
      circuits: [{ circuitId: 'lusail' }, { circuitId: 'yas_marina' }],
      circuitMap: { lusail: 'losail', yas_marina: 'yas_marina' },
      unavailableCircuitReasons: {},
      jolpicaClient: {
        getCircuitWinnerResults: async () => ({
          MRData: { total: '0', RaceTable: { Races: [] } },
        }),
      },
      raceRepository: { upsertRaceWinners: async () => {} },
      sleep,
    })

    expect(sleep.mock.calls.map(([delay]) => delay)).toEqual([300])
  })

  it('still spaces the next request after a Jolpica call fails', async () => {
    const requested = []
    const sleep = vi.fn(async () => {})

    const result = await importCircuitHistories({
      circuits: [{ circuitId: 'lusail' }, { circuitId: 'yas_marina' }],
      circuitMap: { lusail: 'losail', yas_marina: 'yas_marina' },
      unavailableCircuitReasons: {},
      jolpicaClient: {
        getCircuitWinnerResults: async (jolpicaCircuitId) => {
          requested.push(jolpicaCircuitId)
          if (jolpicaCircuitId === 'losail') {
            throw new Error('Jolpica request failed: 429')
          }
          return { MRData: { total: '0', RaceTable: { Races: [] } } }
        },
      },
      raceRepository: { upsertRaceWinners: async () => {} },
      sleep,
      requestSpacingMs: 300,
    })

    expect(requested).toEqual(['losail', 'yas_marina'])
    expect(sleep.mock.calls.map(([delay]) => delay)).toEqual([300])
    expect(result.errors).toEqual([
      {
        circuitId: 'lusail',
        jolpicaCircuitId: 'losail',
        message: 'Jolpica request failed: 429',
      },
    ])
    expect(result.circuits).toEqual([
      { circuitId: 'yas_marina', jolpicaCircuitId: 'yas_marina', importedRaces: 0 },
    ])
  })
})
