import { describe, expect, it } from 'vitest'
import {
  ANDROID_BACK_EXIT_PROMPT,
  ANDROID_BACK_EXIT_WINDOW_MS,
  getAndroidBackButtonAction,
  isAndroidRootOverlayOpen,
  shouldClearAndroidExitPrompt,
} from './androidBackButton'

describe('getAndroidBackButtonAction', () => {
  it('closes 3D grandstand before the 2D guide, poster preview, search, compare, and drawer', () => {
    expect(
      getAndroidBackButtonAction({
        grandstand3dOpen: true,
        grandstandGuideOpen: true,
        posterPreviewOpen: true,
        drawerOpen: true,
      }).type,
    ).toBe('close-grandstand-3d')
  })

  it('closes only the topmost overlay: poster preview, then grandstand guide, then search, then compare, then drawer', () => {
    expect(
      getAndroidBackButtonAction({
        posterPreviewOpen: true,
        compareOpen: true,
        drawerOpen: true,
      }).type,
    ).toBe('close-poster-preview')

    expect(
      getAndroidBackButtonAction({
        posterPreviewOpen: false,
        compareOpen: true,
        drawerOpen: true,
      }).type,
    ).toBe('close-compare')

    expect(
      getAndroidBackButtonAction({
        grandstandGuideOpen: true,
        searchOpen: true,
        compareOpen: true,
        drawerOpen: true,
      }).type,
    ).toBe('close-grandstand-guide')

    expect(
      getAndroidBackButtonAction({
        searchOpen: true,
        compareOpen: true,
        drawerOpen: true,
      }).type,
    ).toBe('close-search')

    expect(
      getAndroidBackButtonAction({
        searchOpen: false,
        compareOpen: true,
        drawerOpen: true,
      }).type,
    ).toBe('close-compare')

    expect(
      getAndroidBackButtonAction({
        searchOpen: false,
        compareOpen: false,
        drawerOpen: true,
      }).type,
    ).toBe('close-drawer')
  })

  it('prompts on the first root back press and exits on the second press within 2 seconds', () => {
    expect(ANDROID_BACK_EXIT_WINDOW_MS).toBe(2000)
    expect(ANDROID_BACK_EXIT_PROMPT).toBe('再按一次退出')

    const first = getAndroidBackButtonAction({ now: 1_000, lastRootBackAt: null })
    expect(first).toEqual({
      type: 'prompt-exit',
      promptUntil: 3_000,
      clearExitPrompt: false,
    })

    expect(getAndroidBackButtonAction({ now: 2_500, lastRootBackAt: 1_000 }).type).toBe('exit-app')
    expect(getAndroidBackButtonAction({ now: 3_000, lastRootBackAt: 1_000 }).type).toBe('exit-app')
    expect(getAndroidBackButtonAction({ now: 3_001, lastRootBackAt: 1_000 }).type).toBe('prompt-exit')
  })

  it('clears the exit prompt whenever an overlay is open or the app goes to background', () => {
    expect(shouldClearAndroidExitPrompt({ overlayOpen: true })).toBe(true)
    expect(shouldClearAndroidExitPrompt({ background: true })).toBe(true)
    expect(shouldClearAndroidExitPrompt({ background: false, overlayOpen: false })).toBe(false)
    expect(isAndroidRootOverlayOpen({ searchOpen: true })).toBe(true)
    expect(isAndroidRootOverlayOpen({ compareOpen: true })).toBe(true)
    expect(isAndroidRootOverlayOpen({ drawerOpen: true })).toBe(true)
    expect(isAndroidRootOverlayOpen({ grandstandGuideOpen: true })).toBe(true)
    expect(isAndroidRootOverlayOpen({ posterPreviewOpen: true })).toBe(true)
    expect(isAndroidRootOverlayOpen({ grandstand3dOpen: true })).toBe(true)
    expect(isAndroidRootOverlayOpen({})).toBe(false)
  })

  it('keeps layered back-button decisions stable across 20 open/close cycles', () => {
    for (let i = 0; i < 20; i += 1) {
      expect(
        getAndroidBackButtonAction({
          grandstand3dOpen: true,
          grandstandGuideOpen: true,
          drawerOpen: true,
        }).type,
      ).toBe('close-grandstand-3d')
      expect(
        getAndroidBackButtonAction({
          grandstand3dOpen: false,
          grandstandGuideOpen: true,
          drawerOpen: true,
        }).type,
      ).toBe('close-grandstand-guide')
      expect(
        getAndroidBackButtonAction({
          grandstand3dOpen: false,
          grandstandGuideOpen: false,
          drawerOpen: true,
        }).type,
      ).toBe('close-drawer')
    }
  })
})
