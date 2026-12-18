import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { isMobileViewport, subscribeViewportMode, useViewportMode } from './useViewportMode'

describe('isMobileViewport', () => {
  it('treats the 768px breakpoint and anything narrower as mobile', () => {
    expect(isMobileViewport(768)).toBe(true)
    expect(isMobileViewport(375)).toBe(true)
    expect(isMobileViewport(0)).toBe(true)
  })

  it('keeps desktop widths above 768px on the desktop layout', () => {
    expect(isMobileViewport(769)).toBe(false)
    expect(isMobileViewport(1024)).toBe(false)
    expect(isMobileViewport(1440)).toBe(false)
  })

  it('fails safe when the width is missing or not finite', () => {
    expect(isMobileViewport(undefined)).toBe(false)
    expect(isMobileViewport(null)).toBe(false)
    expect(isMobileViewport(Number.NaN)).toBe(false)
    expect(isMobileViewport(Number.POSITIVE_INFINITY)).toBe(false)
    expect(isMobileViewport('768')).toBe(false)
  })
})

describe('subscribeViewportMode', () => {
  it('listens to resize and the 768px media query, then detaches both', () => {
    const target = createViewportTarget(1024)
    const seen = []
    const unsubscribe = subscribeViewportMode(target, (isMobile) => {
      seen.push(isMobile)
    })

    expect(target.mediaQuery).toBe('(max-width: 768px)')
    target.innerWidth = 375
    target.dispatchResize()
    target.innerWidth = 1200
    target.dispatchMediaChange()

    expect(seen).toEqual([true, false])
    unsubscribe()
    target.innerWidth = 320
    target.dispatchResize()
    target.dispatchMediaChange()
    expect(seen).toEqual([true, false])
  })

  it('returns a no-op subscription outside the browser', () => {
    const seen = []
    const unsubscribe = subscribeViewportMode(undefined, (isMobile) => {
      seen.push(isMobile)
    })

    expect(typeof unsubscribe).toBe('function')
    unsubscribe()
    expect(seen).toEqual([])
  })
})

describe('useViewportMode', () => {
  it('falls back to desktop when window is unavailable', () => {
    function Probe() {
      const isMobile = useViewportMode()
      return createElement('span', null, isMobile ? 'mobile' : 'desktop')
    }

    expect(renderToStaticMarkup(createElement(Probe))).toContain('desktop')
  })
})

function createViewportTarget(width) {
  const listeners = new Map()
  const target = {
    innerWidth: width,
    mediaQuery: '',
    addEventListener(type, listener) {
      listeners.set(type, listener)
    },
    removeEventListener(type, listener) {
      if (listeners.get(type) === listener) listeners.delete(type)
    },
    matchMedia(query) {
      target.mediaQuery = query
      return {
        addEventListener(type, listener) {
          if (type === 'change') listeners.set('change', listener)
        },
        removeEventListener(type, listener) {
          if (listeners.get(type) === listener) listeners.delete(type)
        },
      }
    },
    dispatchResize() {
      listeners.get('resize')?.()
    },
    dispatchMediaChange() {
      listeners.get('change')?.()
    },
  }
  return target
}
