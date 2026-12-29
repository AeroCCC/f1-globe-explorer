import { describe, expect, it, vi } from 'vitest'
import {
  GLOBE_WEBGL_CONTEXT_ATTRIBUTES,
  canCreateWebGLContext,
  createGlobeWebGLRenderer,
  resolveGlobeStageMode,
} from './webglSupport'

describe('canCreateWebGLContext', () => {
  it('returns true only when a canvas can create a WebGL 2 context with Canvas attributes', () => {
    const loseContext = vi.fn()
    const getContext = vi.fn((type, attrs) => {
      if (type !== 'webgl2') return null
      expect(attrs).toEqual(GLOBE_WEBGL_CONTEXT_ATTRIBUTES)
      return {
        drawingBufferWidth: 1,
        getExtension(name) {
          return name === 'WEBGL_lose_context' ? { loseContext } : null
        },
      }
    })

    expect(
      canCreateWebGLContext({
        createElement() {
          return { getContext }
        },
      }),
    ).toBe(true)
    expect(getContext).toHaveBeenCalledWith('webgl2', GLOBE_WEBGL_CONTEXT_ATTRIBUTES)
    expect(loseContext).toHaveBeenCalledTimes(1)
  })

  it('treats WebGL 1 only devices as unavailable', () => {
    expect(
      canCreateWebGLContext({
        createElement() {
          return {
            getContext(type) {
              return type === 'webgl' || type === 'experimental-webgl' ? { drawingBufferWidth: 1 } : null
            },
          }
        },
      }),
    ).toBe(false)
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

describe('createGlobeWebGLRenderer', () => {
  it('notifies onRenderFailure and swallows async renderer creation errors', async () => {
    const onRenderFailure = vi.fn()
    class FailingRenderer {
      constructor() {
        throw new Error('Error creating WebGL context.')
      }
    }

    const result = createGlobeWebGLRenderer({ canvas: {} }, onRenderFailure, FailingRenderer)
    expect(onRenderFailure).toHaveBeenCalledTimes(1)
    expect(result).toBeInstanceOf(Promise)

    const settled = await Promise.race([
      result.then(() => 'resolved'),
      Promise.resolve('pending'),
    ])
    expect(settled).toBe('pending')
  })
})

describe('resolveGlobeStageMode', () => {
  it('falls back to the 2D circuit list when WebGL is unavailable or rendering failed', () => {
    expect(resolveGlobeStageMode({ webglAvailable: true, renderFailed: false })).toBe('webgl')
    expect(resolveGlobeStageMode({ webglAvailable: false, renderFailed: false })).toBe('fallback-2d')
    expect(resolveGlobeStageMode({ webglAvailable: true, renderFailed: true })).toBe('fallback-2d')
  })
})
