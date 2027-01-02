import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import shanghaiLayout from '../circuit-layouts/data/shanghai.json'
import shanghaiPack from './data/shanghai.json'
import { GrandstandGuideEntry } from './GrandstandGuide.jsx'
import { GrandstandMap } from './GrandstandMap.jsx'
import { CircuitDrawer } from '../drawer/CircuitDrawer.jsx'
import { circuitSeed } from '../circuits/circuitSeed.js'

const shanghai = circuitSeed.find((circuit) => circuit.circuitId === 'shanghai')
const monaco = circuitSeed.find((circuit) => circuit.circuitId === 'monaco')

describe('grandstand guide entry and map', () => {
  it('shows the Shanghai overview entry and hides it for circuits without data', () => {
    const shanghaiHtml = renderToStaticMarkup(
      <CircuitDrawer
        circuit={shanghai}
        open
        activeTab="overview"
        onTabChange={() => {}}
        onClose={() => {}}
      />,
    )
    const monacoHtml = renderToStaticMarkup(
      <CircuitDrawer
        circuit={monaco}
        open
        activeTab="overview"
        onTabChange={() => {}}
        onClose={() => {}}
      />,
    )

    expect(shanghaiHtml).toContain('看台选座指南')
    expect(monacoHtml).not.toContain('看台选座指南')
    expect(renderToStaticMarkup(<GrandstandGuideEntry circuitId="suzuka" onOpen={() => {}} />)).toBe('')
  })

  it('renders the Shanghai SVG layout, stand labels, and highlighted visible segment', () => {
    const html = renderToStaticMarkup(
      <GrandstandMap
        layout={shanghaiLayout}
        grandstands={shanghaiPack.grandstands}
        selectedId="shanghai-h"
        budgetId="under-2000"
        onSelect={() => {}}
      />,
    )

    expect(html).toContain('grandstandTrack')
    expect(html).toContain('grandstandVisibleSegment')
    expect(html).toContain('A铂金')
    expect(html).toContain('A上')
    expect(html).toContain('A下')
    expect(html).toContain('C草')
    expect(html.indexOf('A铂金')).toBeGreaterThan(html.indexOf('A上'))
    expect(html).toContain('isSelected')
    expect(html).toContain('isDimmed')
    expect(html).not.toContain('L看台')
  })
})
