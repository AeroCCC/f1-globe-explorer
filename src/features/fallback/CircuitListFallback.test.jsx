import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { circuitSeed } from '../circuits/circuitSeed'
import { CircuitListFallback } from './CircuitListFallback'

describe('CircuitListFallback', () => {
  it('lists all 23 circuits so search and drawer flows remain reachable without WebGL', () => {
    const html = renderToStaticMarkup(
      <CircuitListFallback circuits={circuitSeed} selectedCircuitId="monaco" onSelectCircuit={() => {}} />,
    )

    expect(circuitSeed).toHaveLength(23)
    expect(html).toContain('赛道列表兜底')
    expect(html).toContain('摩纳哥赛道')
    expect(html).toContain('阿尔伯特公园赛道')
    expect(html).toContain('亚斯码头赛道')
    expect(html.match(/circuitListFallbackItem/g)?.length).toBe(23)
    expect(html).toContain('isSelected')
  })
})
