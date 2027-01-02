#!/usr/bin/env node
// 离线预处理：读取 MIT 开源 GeoJSON，写出米制归一化轮廓。运行时不访问 GitHub。
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildCircuitLayout } from '../src/features/circuit-layouts/circuitLayoutMath.js'
import { SHANGHAI_SEGMENT_RANGES } from '../src/features/circuit-layouts/shanghaiSegments.js'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE_META = {
  repo: 'bacinger/f1-circuits',
  commit: 'fda4a2f7',
  license: 'MIT',
}

function layoutSource(circuitId, file) {
  return {
    circuitId,
    file,
    source: {
      ...SOURCE_META,
      file: `circuits/${file}`,
    },
  }
}

// 2026 赛季 23 站与 bacinger/f1-circuits 文件一一对应，含马德里 es-2026。
export const CIRCUIT_LAYOUT_SOURCES = [
  layoutSource('albert_park', 'au-1953.geojson'),
  layoutSource('shanghai', 'cn-2004.geojson'),
  layoutSource('suzuka', 'jp-1962.geojson'),
  layoutSource('miami', 'us-2022.geojson'),
  layoutSource('gilles_villeneuve', 'ca-1978.geojson'),
  layoutSource('monaco', 'mc-1929.geojson'),
  layoutSource('barcelona_catalunya', 'es-1991.geojson'),
  layoutSource('red_bull_ring', 'at-1969.geojson'),
  layoutSource('silverstone', 'gb-1948.geojson'),
  layoutSource('spa', 'be-1925.geojson'),
  layoutSource('hungaroring', 'hu-1986.geojson'),
  layoutSource('zandvoort', 'nl-1948.geojson'),
  layoutSource('monza', 'it-1922.geojson'),
  layoutSource('madring', 'es-2026.geojson'),
  layoutSource('baku', 'az-2016.geojson'),
  layoutSource('sepang', 'my-1999.geojson'),
  layoutSource('marina_bay', 'sg-2008.geojson'),
  layoutSource('cota', 'us-2012.geojson'),
  layoutSource('hermanos_rodriguez', 'mx-1962.geojson'),
  layoutSource('interlagos', 'br-1940.geojson'),
  layoutSource('las_vegas', 'us-2023.geojson'),
  layoutSource('lusail', 'qa-2004.geojson'),
  layoutSource('yas_marina', 'ae-2009.geojson'),
]

export function renderCircuitLayoutRegistry(circuitIds = CIRCUIT_LAYOUT_SOURCES.map((item) => item.circuitId)) {
  const entries = circuitIds.map((circuitId) => `  ${circuitId}: () => import('./data/${circuitId}.json'),`).join('\n')
  return `// circuitId → 动态 import。按站懒加载，避免轮廓数据打入主包。
export const circuitLayoutRegistry = {
${entries}
}

export function hasCircuitLayout(circuitId) {
  return Boolean(circuitId) && Object.hasOwn(circuitLayoutRegistry, circuitId)
}

export function listRegisteredLayoutIds() {
  return Object.keys(circuitLayoutRegistry)
}
`
}

export function buildAndWriteLayouts({
  sourceDir = resolve(ROOT, 'data-src/f1-circuits'),
  outputDir = resolve(ROOT, 'src/features/circuit-layouts/data'),
  registryPath = resolve(ROOT, 'src/features/circuit-layouts/circuitLayoutRegistry.js'),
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
    written.push({
      circuitId: item.circuitId,
      outputPath,
      measuredLengthM: layout.measuredLengthM,
      points: layout.points.length,
    })
  }

  writeFileSync(registryPath, renderCircuitLayoutRegistry(sources.map((item) => item.circuitId)))
  return written
}

const isDirectRun = process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])
if (isDirectRun) {
  const written = buildAndWriteLayouts()
  for (const item of written) {
    console.log(`${item.circuitId}: ${item.measuredLengthM} m, ${item.points} pts -> ${item.outputPath}`)
  }
}
