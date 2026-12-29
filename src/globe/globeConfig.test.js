import { describe, expect, it } from 'vitest'
import {
  getCameraPositionForViewport,
  getFogRangeForViewport,
  getGlobeRenderProfile,
  getGlobeScaleForViewport,
  getOrbitMaxDistanceForViewport,
  globeConfig,
  resolveGlobeRenderPlatform,
} from './globeConfig'

describe('globeConfig', () => {
  it('defines a globe-first camera and orbit interaction model', () => {
    expect(globeConfig.camera).toEqual({
      position: [0, 0.1, 6.05],
      fov: 42,
    })
    expect(globeConfig.initialRotation).toEqual([0.04, 2.85, 0])

    expect(globeConfig.controls).toMatchObject({
      enablePan: false,
      enableDamping: true,
      minDistance: 3.2,
      maxDistance: 8,
    })
  })

  it('uses local Earth texture assets for the globe surface', () => {
    expect(globeConfig.textures).toEqual({
      color: '/textures/earth-day.jpg',
      bump: '/textures/earth-bump.jpg',
      clouds: '/textures/earth-clouds.png',
    })
  })

  it('keeps the desktop camera framing for the web desktop product boundary', () => {
    expect(getCameraPositionForViewport(1440, 900)).toEqual([0, 0.1, 6.05])
    expect(getCameraPositionForViewport(800, 900)).toEqual([0, 0.1, 6.05])
  })

  it('keeps the desktop globe scale for the web desktop product boundary', () => {
    expect(getGlobeScaleForViewport(1440, 900)).toBe(1)
    expect(getGlobeScaleForViewport(800, 900)).toBe(1)
  })

  it('keeps the desktop orbit limit for widths above the mobile breakpoint', () => {
    expect(getOrbitMaxDistanceForViewport(1440, 900)).toBe(globeConfig.controls.maxDistance)
    expect(getOrbitMaxDistanceForViewport(800, 900)).toBe(8)
    expect(getOrbitMaxDistanceForViewport(769, 1200)).toBe(8)
  })

  it('pulls the portrait phone camera back so the earth is not cropped on the sides', () => {
    for (const viewport of [
      [375, 667],
      [375, 812],
      [390, 844],
      [430, 932],
    ]) {
      expectPortraitGlobeFits(viewport[0], viewport[1], { scale: 1 })
    }
  })

  it('shrinks the globe only when a very narrow portrait frame would pass the orbit limit', () => {
    const [width, height] = [180, 900]
    const scale = getGlobeScaleForViewport(width, height)

    expect(scale).toBeLessThan(1)
    expectPortraitGlobeFits(width, height)
  })

  it('keeps the desktop fog range and shifts portrait fog behind the pulled-back camera', () => {
    expect(getFogRangeForViewport(1440, 900)).toEqual([7, 16])
    expect(getFogRangeForViewport(800, 900)).toEqual([7, 16])
    expect(getFogRangeForViewport(700, 400)).toEqual([7, 16])
    expect(getFogRangeForViewport(375)).toEqual([7, 16])

    for (const [width, height] of [
      [375, 812],
      [390, 844],
      [430, 932],
    ]) {
      const position = getCameraPositionForViewport(width, height)
      const distance = Math.hypot(position[0], position[1], position[2])
      const [near, far] = getFogRangeForViewport(width, height)

      expect(near).toBeCloseTo(Math.max(7, distance + 0.95), 3)
      expect(far).toBeCloseTo(near + 9, 3)
      expect(near).toBeGreaterThan(distance)
    }
  })

  it('keeps landscape and non-finite viewports on the desktop framing', () => {
    expect(getCameraPositionForViewport(700, 400)).toEqual([0, 0.1, 6.05])
    expect(getGlobeScaleForViewport(700, 400)).toBe(1)
    expect(getCameraPositionForViewport(375)).toEqual([0, 0.1, 6.05])
    expect(getCameraPositionForViewport(Number.NaN, 800)).toEqual([0, 0.1, 6.05])
    expect(getGlobeScaleForViewport(undefined, undefined)).toBe(1)
  })
})

describe('getGlobeRenderProfile', () => {
  it('keeps the desktop globe density, dpr cap, and star count', () => {
    expect(getGlobeRenderProfile()).toEqual({
      dpr: [1, 2],
      earthSegments: 128,
      cloudSegments: 128,
      atmosphereSegments: 96,
      starsCount: 1800,
    })
    expect(getGlobeRenderProfile({ isMobile: false, platform: 'web' })).toEqual({
      dpr: [1, 2],
      earthSegments: 128,
      cloudSegments: 128,
      atmosphereSegments: 96,
      starsCount: 1800,
    })
  })

  it('lowers mobile density, dpr cap, and star count for phone viewports', () => {
    expect(getGlobeRenderProfile({ isMobile: true })).toEqual({
      dpr: [1, 1.5],
      earthSegments: 64,
      cloudSegments: 48,
      atmosphereSegments: 48,
      starsCount: 800,
    })
  })

  it('uses the mobile profile for iOS even when the viewport is not marked mobile', () => {
    expect(getGlobeRenderProfile({ isMobile: false, platform: 'ios' }).starsCount).toBe(800)
    expect(getGlobeRenderProfile({ platform: ' iOS ' })).toMatchObject({
      dpr: [1, 1.5],
      earthSegments: 64,
      cloudSegments: 48,
      atmosphereSegments: 48,
    })
    expect(getGlobeRenderProfile({ isMobile: true, platform: 'IOS' }).dpr).toEqual([1, 1.5])
  })

  it('uses the mobile profile for native Android even on tablet or wide viewports', () => {
    expect(getGlobeRenderProfile({ isMobile: false, platform: 'android' })).toEqual({
      dpr: [1, 1.5],
      earthSegments: 64,
      cloudSegments: 48,
      atmosphereSegments: 48,
      starsCount: 800,
    })
    expect(getGlobeRenderProfile({ isMobile: false, platform: ' Android ' }).starsCount).toBe(800)
  })

  it('keeps the web 768px breakpoint when the runtime platform is web', () => {
    expect(getGlobeRenderProfile({ isMobile: false, platform: 'web' }).starsCount).toBe(1800)
    expect(getGlobeRenderProfile({ isMobile: true, platform: 'web' }).starsCount).toBe(800)
  })

  it('returns independent dpr tuples so callers cannot mutate the shared profile', () => {
    const first = getGlobeRenderProfile({ isMobile: false, platform: 'web' })
    const second = getGlobeRenderProfile({ isMobile: false, platform: 'web' })
    first.dpr[1] = 9
    expect(second.dpr).toEqual([1, 2])
    expect(getGlobeRenderProfile({ isMobile: false, platform: 'web' }).dpr).toEqual([1, 2])
  })
})

describe('resolveGlobeRenderPlatform', () => {
  it('prefers an explicit native Capacitor runtime over a missing Vite platform', () => {
    expect(
      resolveGlobeRenderPlatform({
        envPlatform: undefined,
        capacitor: { isNativePlatform: () => true, getPlatform: () => 'android' },
      }),
    ).toBe('android')
    expect(
      resolveGlobeRenderPlatform({
        envPlatform: '',
        capacitor: { isNativePlatform: () => true, getPlatform: () => 'ios' },
      }),
    ).toBe('ios')
  })

  it('does not treat a mobile web browser as a native Android or iOS shell', () => {
    expect(
      resolveGlobeRenderPlatform({
        envPlatform: undefined,
        capacitor: { isNativePlatform: () => false, getPlatform: () => 'web' },
      }),
    ).toBeUndefined()
  })
})

const EARTH_OUTER_RADIUS = 2.12

function expectPortraitGlobeFits(width, height, { scale: expectedScale } = {}) {
  const position = getCameraPositionForViewport(width, height)
  const scale = getGlobeScaleForViewport(width, height)
  const distance = Math.hypot(position[0], position[1], position[2])
  const orbitMax = getOrbitMaxDistanceForViewport(width, height)

  expect(position[0]).toBe(0)
  expect(position[1]).toBe(0.1)
  expect(position[2]).toBeGreaterThan(6.05)
  expect(distance).toBeLessThanOrEqual(orbitMax)
  expect(orbitMax).toBeGreaterThan(globeConfig.controls.maxDistance)
  expect(horizontalVisibleRadius(width, height, distance)).toBeGreaterThanOrEqual(EARTH_OUTER_RADIUS * scale - 1e-6)
  if (expectedScale != null) expect(scale).toBe(expectedScale)
}

function horizontalVisibleRadius(width, height, distance) {
  const verticalHalf = (42 * Math.PI) / 360
  return distance * Math.sin(Math.atan(Math.tan(verticalHalf) * (width / height)))
}
