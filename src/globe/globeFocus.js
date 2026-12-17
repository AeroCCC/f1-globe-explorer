import { Euler, Matrix4, Quaternion, Vector3 } from 'three'

export function getNextFocusedCircuitId(currentFocusedCircuitId, action) {
  if (action.type === 'select-circuit') {
    return action.circuitId
  }

  if (action.type === 'user-control-start') {
    return null
  }

  return currentFocusedCircuitId
}

function readOrbitTarget(controls) {
  const target = controls?.target
  if (!target || !Number.isFinite(target.x) || !Number.isFinite(target.y) || !Number.isFinite(target.z)) {
    return [0, 0, 0]
  }
  return [target.x, target.y, target.z]
}

const focusStepEuler = new Euler()
const focusStepTarget = new Quaternion()
const preservedViewEuler = new Euler()
const preservedViewQuaternion = new Quaternion()
const homeView = new Vector3()
const currentView = new Vector3()
const homeLook = new Quaternion()
const currentLook = new Quaternion()
const orbitDelta = new Quaternion()
const lookAtMatrix = new Matrix4()
const lookAtTarget = new Vector3()
const lookAtUp = new Vector3(0, 1, 0)

// three-stdlib OrbitControls stores sphericalDelta, panOffset, and scale inside the
// update() closure. With damping disabled, one update applies any pending delta and
// then zeroes those values. The private fields on three's own controls build are absent here.
function flushOrbitInertia(controls) {
  if (!controls || typeof controls.update !== 'function' || !('enableDamping' in controls)) return
  const wasDampingEnabled = controls.enableDamping
  controls.enableDamping = false
  try {
    controls.update()
  } finally {
    controls.enableDamping = wasDampingEnabled
  }
}

export function getRefocusCameraPosition(currentPosition, homePosition, target = [0, 0, 0], limits = {}) {
  const targetVector = new Vector3(target[0] || 0, target[1] || 0, target[2] || 0)
  const homeOffset = new Vector3(homePosition[0], homePosition[1], homePosition[2]).sub(targetVector)
  const defaultDistance = homeOffset.length()
  const defaultDirection = defaultDistance > 1e-8 ? homeOffset.multiplyScalar(1 / defaultDistance) : new Vector3(0, 0, 1)
  const currentDistance = new Vector3(currentPosition[0], currentPosition[1], currentPosition[2]).distanceTo(targetVector)
  let distance = Number.isFinite(currentDistance) && currentDistance > 0 ? currentDistance : defaultDistance
  const minDistance = Number.isFinite(limits.minDistance) ? limits.minDistance : 0
  const maxDistance = Number.isFinite(limits.maxDistance) ? limits.maxDistance : Number.POSITIVE_INFINITY
  distance = Math.min(maxDistance, Math.max(minDistance, distance))
  if (!Number.isFinite(distance) || distance <= 0) distance = defaultDistance

  return [
    targetVector.x + defaultDirection.x * distance,
    targetVector.y + defaultDirection.y * distance,
    targetVector.z + defaultDirection.z * distance,
  ]
}

function cameraDirectionsMatch(cameraPosition, homePosition) {
  homeView.set(homePosition[0], homePosition[1], homePosition[2])
  currentView.set(cameraPosition[0], cameraPosition[1], cameraPosition[2])
  if (homeView.lengthSq() < 1e-8 || currentView.lengthSq() < 1e-8) return true
  return homeView.normalize().dot(currentView.normalize()) > 1 - 1e-4
}

function lookQuaternion(position, target) {
  lookAtMatrix.lookAt(position, lookAtTarget, lookAtUp)
  return target.setFromRotationMatrix(lookAtMatrix)
}

export function getEarthQuaternionPreservingView(earthQuaternion, cameraPosition, homePosition, target = preservedViewQuaternion) {
  if (cameraDirectionsMatch(cameraPosition, homePosition)) {
    return target.copy(earthQuaternion)
  }

  homeView.set(homePosition[0], homePosition[1], homePosition[2])
  currentView.set(cameraPosition[0], cameraPosition[1], cameraPosition[2])
  lookQuaternion(homeView, homeLook)
  lookQuaternion(currentView, currentLook)
  orbitDelta.copy(currentLook).multiply(homeLook.invert())
  return target.copy(earthQuaternion).premultiply(orbitDelta.invert())
}

export function getEarthRotationPreservingView(earthRotation, cameraPosition, homePosition) {
  if (cameraDirectionsMatch(cameraPosition, homePosition)) {
    return [earthRotation[0], earthRotation[1], earthRotation[2]]
  }

  preservedViewEuler.set(earthRotation[0], earthRotation[1], earthRotation[2], 'XYZ')
  const baked = getEarthQuaternionPreservingView(
    preservedViewQuaternion.setFromEuler(preservedViewEuler),
    cameraPosition,
    homePosition,
  )
  preservedViewEuler.setFromQuaternion(baked, 'XYZ')
  return [preservedViewEuler.x, preservedViewEuler.y, preservedViewEuler.z]
}

export function stepFocusQuaternion(quaternion, targetRotation, delta, lambda = 3.8) {
  focusStepEuler.set(targetRotation[0], targetRotation[1], targetRotation[2], 'XYZ')
  focusStepTarget.setFromEuler(focusStepEuler)
  quaternion.slerp(focusStepTarget, 1 - Math.exp(-lambda * delta))
  return quaternion
}

export function resetGlobeCamera(camera, controls, homePosition = [0, 0.1, 6.05]) {
  if (!camera?.position?.set || !homePosition) return

  const target = readOrbitTarget(controls)
  const nextPosition = getRefocusCameraPosition(
    [camera.position.x, camera.position.y, camera.position.z],
    homePosition,
    target,
    { minDistance: controls?.minDistance, maxDistance: controls?.maxDistance },
  )

  flushOrbitInertia(controls)
  camera.position.set(nextPosition[0], nextPosition[1], nextPosition[2])
  camera.up?.set?.(0, 1, 0)
  camera.lookAt?.(target[0], target[1], target[2])
  camera.updateProjectionMatrix?.()
  controls?.target?.set?.(target[0], target[1], target[2])
  flushOrbitInertia(controls)
}

function readEarthQuaternion(earth) {
  if (earth.quaternion?.isQuaternion) return earth.quaternion
  preservedViewEuler.set(earth.rotation.x, earth.rotation.y, earth.rotation.z, 'XYZ')
  return preservedViewQuaternion.setFromEuler(preservedViewEuler)
}

function writeEarthOrientation(earth, quaternion) {
  if (earth.quaternion?.isQuaternion) {
    if (earth.quaternion !== quaternion) earth.quaternion.copy(quaternion)
    return
  }

  preservedViewEuler.setFromQuaternion(quaternion, 'XYZ')
  earth.rotation.set?.(preservedViewEuler.x, preservedViewEuler.y, preservedViewEuler.z)
}

export function refocusGlobeOnCircuit(earth, camera, controls, homePosition) {
  if (!earth?.rotation || !camera?.position || !homePosition) return false

  const baked = getEarthQuaternionPreservingView(
    readEarthQuaternion(earth),
    [camera.position.x, camera.position.y, camera.position.z],
    homePosition,
  )
  writeEarthOrientation(earth, baked)
  resetGlobeCamera(camera, controls, homePosition)
  return true
}
