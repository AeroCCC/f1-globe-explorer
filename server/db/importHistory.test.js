import { describe, expect, it, vi } from 'vitest'
import { createJolpicaClient } from '../clients/jolpicaClient.js'
import { importCircuitHistories } from '../services/jolpicaHistoryImport.js'
import { executeHistoryImport, runHistoryImport } from './importHistory'

describe('history import CLI entry', () => {
  it('runs the Jolpica history import and returns its summary', async () => {
    const summary = {
      importedRaces: 1,
      circuits: [{ circuitId: 'marina_bay', jolpicaCircuitId: 'marina_bay', importedRaces: 1 }],
      skipped: [],
      errors: [],
    }
    const importHistories = async () => summary

    await expect(runHistoryImport({ importHistories })).resolves.toBe(summary)
  })

  it('exits non-zero when the import summary has errors and still prints the summary', async () => {
    const summary = {
      importedRaces: 0,
      circuits: [],
      skipped: [],
      errors: [{ circuitId: 'monaco', jolpicaCircuitId: 'monaco', message: 'Jolpica request failed: 403' }],
    }
    const lines = []
    const exitCodes = []

    const exitCode = await executeHistoryImport({
      importHistories: async () => summary,
      log: (line) => lines.push(line),
      setExitCode: (code) => exitCodes.push(code),
    })

    expect(exitCode).not.toBe(0)
    expect(exitCodes).toEqual([exitCode])
    expect(lines).toEqual([JSON.stringify(summary, null, 2)])
  })

  it('exits zero when the import summary has no errors and still prints the summary', async () => {
    const summary = {
      importedRaces: 2,
      circuits: [{ circuitId: 'monaco', jolpicaCircuitId: 'monaco', importedRaces: 2 }],
      skipped: [{ circuitId: 'example_unavailable', reason: 'explicit skip' }],
      errors: [],
    }
    const lines = []
    const exitCodes = []

    const exitCode = await executeHistoryImport({
      importHistories: async () => summary,
      log: (line) => lines.push(line),
      setExitCode: (code) => exitCodes.push(code),
    })

    expect(exitCode).toBe(0)
    expect(exitCodes).toEqual([0])
    expect(lines).toEqual([JSON.stringify(summary, null, 2)])
  })

  it('exits non-zero when Jolpica 429 retries are exhausted', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: false,
      status: 429,
      headers: new Headers(),
      json: async () => ({}),
    }))
    const lines = []

    const exitCode = await executeHistoryImport({
      importHistories: () =>
        importCircuitHistories({
          circuits: [{ circuitId: 'lusail' }],
          circuitMap: { lusail: 'losail' },
          unavailableCircuitReasons: {},
          jolpicaClient: createJolpicaClient({
            fetchImpl,
            sleep: async () => {},
            maxRetries: 2,
            baseDelayMs: 25,
            maxDelayMs: 30_000,
          }),
          raceRepository: { upsertRaceWinners: async () => {} },
          requestSpacingMs: 0,
        }),
      log: (line) => lines.push(line),
      setExitCode: () => {},
    })

    expect(fetchImpl).toHaveBeenCalledTimes(3)
    expect(exitCode).not.toBe(0)
    expect(JSON.parse(lines[0]).errors).toEqual([
      {
        circuitId: 'lusail',
        jolpicaCircuitId: 'losail',
        message: 'Jolpica request failed: 429',
      },
    ])
  })
})
