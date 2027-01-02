import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { circuitSeed } from '../circuits/circuitSeed.js'
import { CircuitLayoutCompare } from './CircuitLayoutCompare.jsx'

const monaco = circuitSeed.find((circuit) => circuit.circuitId === 'monaco')
const spa = circuitSeed.find((circuit) => circuit.circuitId === 'spa')
const dataDir = resolve(dirname(fileURLToPath(import.meta.url)), '../circuit-layouts/data')
const monacoLayout = JSON.parse(readFileSync(resolve(dataDir, 'monaco.json'), 'utf8'))
const spaLayout = JSON.parse(readFileSync(resolve(dataDir, 'spa.json'), 'utf8'))

function renderCompare(props = {}) {
  return renderToStaticMarkup(
    <CircuitLayoutCompare
      leftCircuit={monaco}
      rightCircuit={spa}
      layouts={{ left: monacoLayout, right: spaLayout }}
      {...props}
    />,
  )
}

describe('CircuitLayoutCompare', () => {
  it('renders side-by-side layouts on a shared meter scale with compare metrics', () => {
    const html = renderCompare()
    expect(html).toContain('赛道轮廓')
    expect(html).toContain('并排')
    expect(html).toContain('1:1 叠放')
    expect(html).toContain('曲率着色')
    expect(html).toContain('实测长度差')
    expect(html).toContain('直道占比')
    expect(html).toContain('弯角密度')
    expect(html).toContain('摩纳哥赛道')
    expect(html).toContain('斯帕-弗朗科尔尚赛道')
    expect(html).toContain('生成对比长图')
    expect(html).toContain('非官方数据')
    expect(html.match(/<svg/g)?.length).toBe(2)
  })

  it('renders 1:1 overlay and curvature coloring when those modes are active', () => {
    const html = renderCompare({ defaultMode: 'overlay', defaultCurvature: true })
    expect(html).toContain('1:1 叠放轮廓')
    expect(html).toContain('实线')
    expect(html).toContain('虚线')
    expect(html).toContain('直道')
    expect(html).toContain('中速弯')
    expect(html).toContain('重刹弯')
    expect(html.match(/<svg/g)?.length).toBe(1)
  })

  it('keeps a single outline when only one circuit is selected', () => {
    const html = renderCompare({
      rightCircuit: null,
      layouts: { left: monacoLayout, right: null },
    })
    expect(html).toContain('摩纳哥赛道')
    expect(html).not.toContain('斯帕-弗朗科尔尚赛道')
    expect(html.match(/<svg/g)?.length).toBe(1)
  })
})
