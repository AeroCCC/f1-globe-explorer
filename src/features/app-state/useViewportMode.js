import { useEffect, useState } from 'react'

export const MOBILE_MAX_WIDTH = 768

export function isMobileViewport(width) {
  return Number.isFinite(width) && width <= MOBILE_MAX_WIDTH
}

export function subscribeViewportMode(target, listener) {
  if (!target || typeof target.addEventListener !== 'function' || typeof listener !== 'function') {
    return () => {}
  }

  const update = () => listener(isMobileViewport(target.innerWidth))
  const media = typeof target.matchMedia === 'function' ? target.matchMedia(`(max-width: ${MOBILE_MAX_WIDTH}px)`) : null

  target.addEventListener('resize', update)
  if (typeof media?.addEventListener === 'function') {
    media.addEventListener('change', update)
  }

  return () => {
    target.removeEventListener('resize', update)
    if (typeof media?.removeEventListener === 'function') {
      media.removeEventListener('change', update)
    }
  }
}

function readIsMobileViewport() {
  if (typeof window === 'undefined') return false
  return isMobileViewport(window.innerWidth)
}

export function useViewportMode() {
  const [isMobile, setIsMobile] = useState(readIsMobileViewport)

  useEffect(() => subscribeViewportMode(typeof window === 'undefined' ? undefined : window, setIsMobile), [])

  return isMobile
}
