import {
  ACESFilmicToneMapping,
  BackSide,
  CanvasTexture,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  Vector3,
} from 'three'
import { enuToThree } from './grandstand3dMath.js'
import { SUN_DIR_ENU, SUN_TARGET_ENU } from './venueAnchors.js'
import { createSkyTexture } from './proceduralTextures.js'

export const FOG_COLOR = '#D6E6F0'
export const FOG_NEAR = 900
export const FOG_FAR = 2600
export const SKY_RADIUS = 1800

export function sunDirectionThree() {
  const dir = new Vector3(SUN_DIR_ENU[0], SUN_DIR_ENU[2], -SUN_DIR_ENU[1]).normalize()
  return dir
}

export function sunPoseThree() {
  const target = enuToThree(SUN_TARGET_ENU[0], SUN_TARGET_ENU[1], 0)
  const dir = sunDirectionThree()
  return {
    target,
    position: [target[0] + dir.x * 600, target[1] + dir.y * 600, target[2] + dir.z * 600],
  }
}

export function createSkyDome(quality, resources) {
  const geometry = resources.track(new SphereGeometry(SKY_RADIUS, 32, 16))
  const map = resources.track(createSkyTexture(CanvasTexture, quality.skyTextureSize))
  const material = resources.track(
    new MeshBasicMaterial({
      map: map ?? undefined,
      color: map ? '#ffffff' : '#A9CBE4',
      side: BackSide,
      fog: false,
      depthWrite: false,
    }),
  )
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = -1
  return mesh
}

export function createVenueLights(quality, resources) {
  const hemi = new HemisphereLight('#DCEBFA', '#8C9470', 0.85)
  const sun = new DirectionalLight('#FFF4E0', 2.2)
  const pose = sunPoseThree()
  sun.position.set(...pose.position)
  sun.target.position.set(...pose.target)
  sun.castShadow = Boolean(quality.shadows)
  if (quality.shadows) {
    const size = quality.shadowMapSize
    sun.shadow.mapSize.set(size, size)
    sun.shadow.camera.left = -420
    sun.shadow.camera.right = 420
    sun.shadow.camera.top = 420
    sun.shadow.camera.bottom = -420
    sun.shadow.camera.near = 50
    sun.shadow.camera.far = 1400
    sun.shadow.bias = -0.0004
    sun.shadow.normalBias = 0.035
    sun.shadow.radius = 2
    sun.shadow.camera.updateProjectionMatrix()
    resources.track(sun)
  }
  return { hemi, sun, target: sun.target }
}

export function applyToneMapping(gl) {
  if (!gl) return null
  const previous = { toneMapping: gl.toneMapping, exposure: gl.toneMappingExposure }
  gl.toneMapping = ACESFilmicToneMapping
  gl.toneMappingExposure = 1.05
  return previous
}

export function restoreToneMapping(gl, previous) {
  if (!gl || !previous) return
  gl.toneMapping = previous.toneMapping
  gl.toneMappingExposure = previous.exposure
}
