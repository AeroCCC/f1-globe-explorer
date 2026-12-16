import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { importCircuitHistories } from '../services/jolpicaHistoryImport.js'

export async function runHistoryImport({ importHistories = importCircuitHistories } = {}) {
  return importHistories()
}

function historyImportExitCode(summary) {
  return Array.isArray(summary?.errors) && summary.errors.length > 0 ? 1 : 0
}

export async function executeHistoryImport({
  importHistories,
  log = console.log,
  setExitCode = (code) => {
    process.exitCode = code
  },
} = {}) {
  const summary = await runHistoryImport(importHistories ? { importHistories } : {})
  log(JSON.stringify(summary, null, 2))
  const exitCode = historyImportExitCode(summary)
  setExitCode(exitCode)
  return exitCode
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  await executeHistoryImport()
}
