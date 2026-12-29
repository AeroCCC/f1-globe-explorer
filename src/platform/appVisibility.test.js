import { describe, expect, it } from 'vitest'
import {
  createAppVisibilityMerger,
  getCanvasFrameloop,
  mergeAppVisibility,
  shouldEmitMergedVisibility,
} from './appVisibility'

describe('mergeAppVisibility', () => {
  it('treats either a hidden document or an inactive native app as background', () => {
    expect(mergeAppVisibility({ documentVisibility: 'hidden', nativeActive: true })).toBe('hidden')
    expect(mergeAppVisibility({ documentVisibility: 'visible', nativeActive: false })).toBe('hidden')
    expect(mergeAppVisibility({ documentVisibility: 'visible', nativeActive: true })).toBe('visible')
  })

  it('dedupes identical merged states and pauses the canvas frameloop in the background', () => {
    expect(shouldEmitMergedVisibility('visible', 'visible')).toBe(false)
    expect(shouldEmitMergedVisibility('visible', 'hidden')).toBe(true)
    expect(getCanvasFrameloop(true)).toBe('never')
    expect(getCanvasFrameloop(false)).toBe('always')
  })

  it('emits only when the merged foreground state actually changes', () => {
    const merger = createAppVisibilityMerger({ documentVisibility: 'visible', nativeActive: true })

    expect(merger.updateDocument('hidden')).toBe('hidden')
    expect(merger.updateNative(false)).toBeNull()
    expect(merger.updateDocument('visible')).toBeNull()
    expect(merger.updateNative(true)).toBe('visible')
    expect(merger.read()).toBe('visible')
  })
})
