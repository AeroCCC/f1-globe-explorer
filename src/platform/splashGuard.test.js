import { describe, expect, it, vi } from 'vitest'
import { installSplashFailsafe } from './splashGuard'

function createWindowTarget() {
  const listeners = new Map()
  return {
    addEventListener(type, listener) {
      const bucket = listeners.get(type) ?? new Set()
      bucket.add(listener)
      listeners.set(type, bucket)
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener)
    },
    dispatch(type) {
      listeners.get(type)?.forEach((listener) => listener())
    },
    listenerCount(type) {
      return listeners.get(type)?.size ?? 0
    },
  }
}

describe('installSplashFailsafe', () => {
  it('hides the native splash on uncaught errors and detaches the same listeners', () => {
    const windowLike = createWindowTarget()
    const hideSplash = vi.fn()
    const uninstall = installSplashFailsafe({ windowLike, hideSplash })

    windowLike.dispatch('error')
    windowLike.dispatch('unhandledrejection')
    expect(hideSplash).toHaveBeenCalledTimes(2)

    uninstall()
    windowLike.dispatch('error')
    expect(hideSplash).toHaveBeenCalledTimes(2)
    expect(windowLike.listenerCount('error')).toBe(0)
  })

  it('still hides the splash when no window object is available', () => {
    const hideSplash = vi.fn()
    installSplashFailsafe({ windowLike: undefined, hideSplash })
    expect(hideSplash).toHaveBeenCalledTimes(1)
  })
})
