import { describe, expect, it } from 'vitest'
import { canCreateWebGLContext, resolveGlobeStageMode } from './webglSupport'

describe('canCreateWebGLContext', () => {
  it('returns true only when a canvas can create a WebGL context', () => {
    const doc = {
      createElement() {
        return {
          getContext(type) {
            return type === 'webgl' ? { drawingBufferWidth: 1 } : null
          },
        }
      },
    }

    expect(canCreateWebGLContext(doc)).toBe(true)
  })

  it('fails closed when canvas creation or getContext throws', () => {
    expect(canCreateWebGLContext(undefined)).toBe(false)
    expect(
      canCreateWebGLContext({
        createElement() {
          throw new Error('canvas blocked')
        },
      }),
    ).toBe(false)
    expect(
      canCreateWebGLContext({
        createElement() {
          return {
            getContext() {
              throw new Error('webgl init failed')
            },
          }
        },
      }),
    ).toBe(false)
  })
})

describe('resolveGlobeStageMode', () => {
  it('falls back to the 2D circuit list when WebGL is unavailable or rendering failed', () => {
    expect(resolveGlobeStageMode({ webglAvailable: true, renderFailed: false })).toBe('webgl')
    expect(resolveGlobeStageMode({ webglAvailable: false, renderFailed: false })).toBe('fallback-2d')
    expect(resolveGlobeStageMode({ webglAvailable: true, renderFailed: true })).toBe('fallback-2d')
  })
})
