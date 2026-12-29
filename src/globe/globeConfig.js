import { Capacitor } from '@capacitor/core'

export const globeConfig = {
  camera: {
    position: [0, 0.1, 6.05],
    fov: 42,
  },
  initialRotation: [0.04, 2.85, 0],
  controls: {
    enablePan: false,
    enableDamping: true,
    dampingFactor: 0.055,
    rotateSpeed: 0.58,
    zoomSpeed: 0.75,
    minDistance: 3.2,
    maxDistance: 8,
  },
  textures: {
    color: '/textures/earth-day.jpg',
    bump: '/textures/earth-bump.jpg',
    clouds: '/textures/earth-clouds.png',
  },
  lighting: {
    ambientIntensity: 0.26,
    hemisphereSky: '#9ed7ff',
    hemisphereGround: '#050914',
    hemisphereIntensity: 1.12,
    keyPosition: [5.2, 2.8, 4.7],
    keyIntensity: 3.45,
    rimPosition: [-4.5, 1.2, -3.6],
    rimColor: '#5ab8ff',
    rimIntensity: 0.9,
  },
}

const MOBILE_MAX_WIDTH = 768
const DESKTOP_CAMERA_POSITION = [0, 0.1, 6.05]
const CAMERA_Y = DESKTOP_CAMERA_POSITION[1]
const CAMERA_FOV_DEGREES = 42
const GLOBE_FIT_RADIUS = 2.24
const PORTRAIT_MAX_DISTANCE = 14
const PORTRAIT_DISTANCE_CLEARANCE = 0.05

function isPortraitMobileViewport(width, height) {
  return Number.isFinite(width) && Number.isFinite(height) && width <= MOBILE_MAX_WIDTH && width < height
}

function horizontalHalfFov(width, height) {
  const verticalHalf = (CAMERA_FOV_DEGREES * Math.PI) / 360
  return Math.atan(Math.tan(verticalHalf) * (width / height))
}

function portraitCameraDistance(width, height) {
  const sine = Math.sin(horizontalHalfFov(width, height))
  if (!(sine > 0)) return DESKTOP_CAMERA_POSITION[2]
  const fitted = GLOBE_FIT_RADIUS / sine
  return Math.min(fitted, PORTRAIT_MAX_DISTANCE - PORTRAIT_DISTANCE_CLEARANCE)
}

export function getCameraPositionForViewport(width, height) {
  if (!isPortraitMobileViewport(width, height)) {
    return [...DESKTOP_CAMERA_POSITION]
  }

  const distance = portraitCameraDistance(width, height)
  const z = Math.sqrt(Math.max(distance * distance - CAMERA_Y * CAMERA_Y, 0))
  return [0, CAMERA_Y, z]
}

export function getGlobeScaleForViewport(width, height) {
  if (!isPortraitMobileViewport(width, height)) return 1

  const position = getCameraPositionForViewport(width, height)
  const distance = Math.hypot(position[0], position[1], position[2])
  const sine = Math.sin(horizontalHalfFov(width, height))
  if (!(distance > 0) || !(sine > 0)) return 1

  const scale = (distance * sine) / GLOBE_FIT_RADIUS
  if (!Number.isFinite(scale) || scale <= 0) return 1
  if (scale >= 1 - 1e-6) return 1
  return scale
}

export function getOrbitMaxDistanceForViewport(width, height) {
  if (!isPortraitMobileViewport(width, height)) return globeConfig.controls.maxDistance
  return PORTRAIT_MAX_DISTANCE
}

const DESKTOP_FOG_RANGE = [7, 16]

export function getFogRangeForViewport(width, height) {
  if (!isPortraitMobileViewport(width, height)) return [...DESKTOP_FOG_RANGE]

  const position = getCameraPositionForViewport(width, height)
  const distance = Math.hypot(position[0], position[1], position[2])
  const near = roundFogDistance(Math.max(DESKTOP_FOG_RANGE[0], distance + 0.95))
  return [near, roundFogDistance(near + 9)]
}

function roundFogDistance(value) {
  return Math.round(value * 1000) / 1000
}

const DESKTOP_RENDER_PROFILE = {
  dpr: [1, 2],
  earthSegments: 128,
  cloudSegments: 128,
  atmosphereSegments: 96,
  starsCount: 1800,
}

const MOBILE_RENDER_PROFILE = {
  dpr: [1, 1.5],
  earthSegments: 64,
  cloudSegments: 48,
  atmosphereSegments: 48,
  starsCount: 800,
}

const NATIVE_MOBILE_RENDER_PLATFORMS = new Set(['ios', 'android'])

function normalizePlatform(platform) {
  return typeof platform === 'string' ? platform.trim().toLowerCase() : ''
}

function isNativeMobileRenderPlatform(platform) {
  return NATIVE_MOBILE_RENDER_PLATFORMS.has(normalizePlatform(platform))
}

function readCapacitorRuntime(capacitor) {
  if (capacitor) return capacitor
  return Capacitor
}

// 运行时平台：原生壳优先采用 Capacitor 平台；Web 浏览器即使是窄屏也不得被识别成 ios / android。
export function resolveGlobeRenderPlatform({
  envPlatform = import.meta.env?.VITE_PLATFORM,
  capacitor,
} = {}) {
  try {
    const runtime = readCapacitorRuntime(capacitor)
    if (runtime?.isNativePlatform?.()) {
      const runtimePlatform = normalizePlatform(runtime.getPlatform?.())
      if (isNativeMobileRenderPlatform(runtimePlatform)) {
        return runtimePlatform
      }
    }
  } catch {
    // Capacitor 桥不可用时回落到构建期 VITE_PLATFORM，避免渲染档判断抛错。
  }

  const normalizedEnvPlatform = normalizePlatform(envPlatform)
  return normalizedEnvPlatform === '' ? undefined : normalizedEnvPlatform
}

function readDefaultPlatform() {
  return resolveGlobeRenderPlatform()
}

function cloneRenderProfile(profile) {
  return {
    dpr: [...profile.dpr],
    earthSegments: profile.earthSegments,
    cloudSegments: profile.cloudSegments,
    atmosphereSegments: profile.atmosphereSegments,
    starsCount: profile.starsCount,
  }
}

export function getGlobeRenderProfile({ isMobile, platform } = {}) {
  const resolvedPlatform = platform === undefined ? readDefaultPlatform() : platform
  // 任意宽度的原生 iOS / Android（含平板与宽屏）都走移动 3D 档；Web 仍只看 768px 断点。
  if (Boolean(isMobile) || isNativeMobileRenderPlatform(resolvedPlatform)) {
    return cloneRenderProfile(MOBILE_RENDER_PROFILE)
  }

  return cloneRenderProfile(DESKTOP_RENDER_PROFILE)
}
