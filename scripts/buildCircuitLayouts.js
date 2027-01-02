#!/usr/bin/env node
// 离线预处理：读取 MIT 开源 GeoJSON，写出米制归一化轮廓。运行时不访问 GitHub。
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildCircuitLayout } from '../src/features/circuit-layouts/circuitLayoutMath.js'
import { SHANGHAI_SEGMENT_RANGES } from '../src/features/circuit-layouts/shanghaiSegments.js'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

// 本 PR 只落地上海站；后续 PR-2 在此表追加其余 22 站即可。
export const CIRCUIT_LAYOUT_SOURCES = [
  {
    circuitId: 'shanghai',
    file: 'cn-2004.geojson',
    source: {
      repo: 'bacinger/f1-circuits',
      commit: 'fda4a2f7',
      file: 'circuits/cn-2004.geojson',
      license: 'MIT',
    },
  },
]

export function buildAndWriteLayouts({
  sourceDir = resolve(ROOT, 'data-src/f1-circuits'),
  outputDir = resolve(ROOT, 'src/features/circuit-layouts/data'),
  sources = CIRCUIT_LAYOUT_SOURCES,
} = {}) {
  mkdirSync(outputDir, { recursive: true })
  const written = []

  for (const item of sources) {
    const geojson = JSON.parse(readFileSync(resolve(sourceDir, item.file), 'utf8'))
    const layout = buildCircuitLayout({
      circuitId: item.circuitId,
      geojson,
      source: item.source,
    })
    // 上海站额外写入官方弯段索引，供看台可视范围对齐；其他站后续再补。
    if (item.circuitId === 'shanghai') {
      layout.segments = SHANGHAI_SEGMENT_RANGES
    }
    const outputPath = resolve(outputDir, `${item.circuitId}.json`)
    writeFileSync(outputPath, `${JSON.stringify(layout)}\n`)
    written.push({ circuitId: item.circuitId, outputPath, measuredLengthM: layout.measuredLengthM, points: layout.points.length })
  }

  return written
}

const isDirectRun = process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])
if (isDirectRun) {
  const written = buildAndWriteLayouts()
  for (const item of written) {
    console.log(`${item.circuitId}: ${item.measuredLengthM} m, ${item.points} pts -> ${item.outputPath}`)
  }
}
