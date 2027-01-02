import { describe, expect, it } from 'vitest'
import { closeDrawerAndGrandstandGuide } from './grandstandGuideState.js'

describe('grandstand guide overlay state', () => {
  it('clears both the drawer and the grandstand guide when the drawer closes', () => {
    expect(closeDrawerAndGrandstandGuide()).toEqual({
      drawerOpen: false,
      grandstandGuideOpen: false,
    })
  })
})
