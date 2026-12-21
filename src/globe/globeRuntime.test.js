import { describe, expect, it } from 'vitest'
import {
  MAX_FRAME_DELTA,
  attachWebGLContextRecovery,
  clampFrameDelta,
  isPageHidden,
  readDocumentVisibility,
  subscribeVisibilityChange,
} from './globeRuntime'

describe('clampFrameDelta', () => {
  it('caps the resume frame so returning to the foreground cannot jump the globe', () => {
    expect(MAX_FRAME_DELTA).toBe(0.05)
    expect(clampFrameDelta(0.016)).toBe(0.016)
    expect(clampFrameDelta(0.05)).toBe(0.05)
    expect(clampFrameDelta(1.8)).toBe(0.05)
  })

  it('fails safe when the frame delta is missing or not finite', () => {
    expect(clampFrameDelta(undefined)).toBe(0)
    expect(clampFrameDelta(Number.NaN)).toBe(0)
    expect(clampFrameDelta(-0.2)).toBe(0)
    expect(clampFrameDelta(Number.POSITIVE_INFINITY)).toBe(0)
  })
})

describe('page visibility helpers', () => {
  it('treats only the hidden visibility state as a paused globe', () => {
    expect(isPageHidden('hidden')).toBe(true)
    expect(isPageHidden('visible')).toBe(false)
    expect(isPageHidden('prerender')).toBe(false)
    expect(isPageHidden(undefined)).toBe(false)
  })

  it('reads the current document visibility and defaults to visible outside the browser', () => {
    expect(readDocumentVisibility({ visibilityState: 'hidden' })).toBe('hidden')
    expect(readDocumentVisibility({ visibilityState: 'visible' })).toBe('visible')
    expect(readDocumentVisibility(undefined)).toBe('visible')
  })

  it('subscribes to visibilitychange and detaches the same listener', () => {
    const target = createVisibilityTarget('visible')
    const seen = []
    const unsubscribe = subscribeVisibilityChange(target, (state) => {
      seen.push(state)
    })

    target.setVisibility('hidden')
    target.setVisibility('visible')
    expect(seen).toEqual(['hidden', 'visible'])

    unsubscribe()
    target.setVisibility('hidden')
    expect(seen).toEqual(['hidden', 'visible'])
  })

  it('returns a no-op subscription when the document target is unavailable', () => {
    const seen = []
    const unsubscribe = subscribeVisibilityChange(undefined, (state) => {
      seen.push(state)
    })

    expect(typeof unsubscribe).toBe('function')
    unsubscribe()
    expect(seen).toEqual([])
  })
})

describe('attachWebGLContextRecovery', () => {
  it('prevents default on context loss so the browser can restore WebGL, then clears on restore', () => {
    const canvas = createCanvasTarget()
    const seen = []
    const detach = attachWebGLContextRecovery(canvas, {
      onLost: () => seen.push('lost'),
      onRestored: () => seen.push('restored'),
    })

    const lostEvent = canvas.dispatch('webglcontextlost')
    expect(lostEvent.defaultPrevented).toBe(true)
    expect(seen).toEqual(['lost'])

    canvas.dispatch('webglcontextrestored')
    expect(seen).toEqual(['lost', 'restored'])

    detach()
    const ignored = canvas.dispatch('webglcontextlost')
    expect(ignored.defaultPrevented).toBe(false)
    canvas.dispatch('webglcontextrestored')
    expect(seen).toEqual(['lost', 'restored'])
  })

  it('returns a no-op detach when the canvas cannot receive events', () => {
    const detach = attachWebGLContextRecovery(null, {
      onLost: () => {
        throw new Error('should not run')
      },
    })

    expect(typeof detach).toBe('function')
    expect(() => detach()).not.toThrow()
  })
})

function createVisibilityTarget(initialState) {
  const listeners = new Map()
  return {
    visibilityState: initialState,
    addEventListener(type, listener) {
      listeners.set(type, listener)
    },
    removeEventListener(type, listener) {
      if (listeners.get(type) === listener) listeners.delete(type)
    },
    setVisibility(state) {
      this.visibilityState = state
      listeners.get('visibilitychange')?.()
    },
  }
}

function createCanvasTarget() {
  const listeners = new Map()
  return {
    addEventListener(type, listener) {
      listeners.set(type, listener)
    },
    removeEventListener(type, listener) {
      if (listeners.get(type) === listener) listeners.delete(type)
    },
    dispatch(type) {
      const event = {
        type,
        defaultPrevented: false,
        preventDefault() {
          this.defaultPrevented = true
        },
      }
      listeners.get(type)?.(event)
      return event
    },
  }
}
