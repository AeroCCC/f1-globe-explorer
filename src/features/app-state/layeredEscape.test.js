import { describe, expect, it } from 'vitest'
import { getLayeredEscapeAction } from './layeredEscape.js'

describe('getLayeredEscapeAction', () => {
  it('closes 3D first, then the 2D grandstand guide, then the drawer', () => {
    expect(
      getLayeredEscapeAction({
        grandstand3dOpen: true,
        grandstandGuideOpen: true,
        drawerOpen: true,
      }),
    ).toBe('close-grandstand-3d')

    expect(
      getLayeredEscapeAction({
        grandstand3dOpen: false,
        grandstandGuideOpen: true,
        drawerOpen: true,
      }),
    ).toBe('close-grandstand-guide')

    expect(
      getLayeredEscapeAction({
        grandstandGuideOpen: false,
        drawerOpen: true,
      }),
    ).toBe('close-drawer')
  })

  it('keeps poster preview and compare ahead of the drawer, and ignores search', () => {
    expect(getLayeredEscapeAction({ posterPreviewOpen: true, compareOpen: true })).toBe('close-poster-preview')
    expect(getLayeredEscapeAction({ searchOpen: true, compareOpen: true })).toBe('ignore')
    expect(getLayeredEscapeAction({ compareOpen: true, drawerOpen: true })).toBe('close-compare')
    expect(getLayeredEscapeAction({})).toBe('none')
  })
})
