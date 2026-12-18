import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { circuitSeed } from '../circuits/circuitSeed'
import { getSelectedCircuit, getSelectionStateAfterCircuitSelect, useSelectedCircuit } from './useSelectedCircuit'

describe('useSelectedCircuit state helpers', () => {
  it('derives the selected circuit from the current circuit list', () => {
    expect(getSelectedCircuit(circuitSeed, 'marina_bay')).toMatchObject({
      circuitId: 'marina_bay',
      displayName: '滨海湾街道赛道',
    })
  })

  it('returns null when the selected circuit is not in the current list', () => {
    expect(getSelectedCircuit(circuitSeed, 'missing')).toBeNull()
  })

  it('resets the drawer to overview when a new circuit is selected', () => {
    expect(getSelectionStateAfterCircuitSelect('suzuka')).toEqual({
      selectedCircuitId: 'suzuka',
      drawerOpen: true,
      activeDrawerTab: 'overview',
    })
  })
})

describe('useSelectedCircuit initial drawer', () => {
  it('starts open by default so the desktop drawer stays expanded', () => {
    expect(renderDrawer()).toContain('open')
  })

  it('starts closed when the mobile shell asks for a collapsed drawer', () => {
    expect(renderDrawer({ initialDrawerOpen: false })).toContain('closed')
  })

  it('starts open when the desktop shell asks for an expanded drawer', () => {
    expect(renderDrawer({ initialDrawerOpen: true })).toContain('open')
  })
})

function DrawerProbe({ initialDrawerOpen }) {
  const options = initialDrawerOpen === undefined ? {} : { initialDrawerOpen }
  const selection = useSelectedCircuit([], options)
  return createElement('span', null, selection.drawerOpen ? 'open' : 'closed')
}

function renderDrawer(props) {
  return renderToStaticMarkup(createElement(DrawerProbe, props))
}
