import { describe, expect, it } from 'vitest'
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
      skipped: [{ circuitId: 'madring', reason: '2026 new venue' }],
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
})
