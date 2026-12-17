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

// three-stdlib OrbitControls stores sphericalDelta, panOffset, and scale inside the
// update() closure. With damping disabled, one update applies any pending delta and
// then zeroes those values. The private fields on three's own controls build are absent here.
function flushOrbitInertia(controls) {
  if (!controls || typeof controls.update !== 'function' || !('enableDamping' in controls)) return
  const wasDampingEnabled = controls.enableDamping
  controls.enableDamping = false
  controls.update()
  controls.enableDamping = wasDampingEnabled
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

export function getEarthRotationPreservingView(earthRotation, cameraPosition, homePosition) {
  const home = new Vector3(homePosition[0], homePosition[1], homePosition[2])
  const current = new Vector3(cameraPosition[0], cameraPosition[1], cameraPosition[2])
  if (home.lengthSq() < 1e-8 || current.lengthSq() < 1e-8) {
    return [earthRotation[0], earthRotation[1], earthRotation[2]]
  }

  if (home.clone().normalize().dot(current.clone().normalize()) > 1 - 1e-4) {
    return [earthRotation[0], earthRotation[1], earthRotation[2]]
  }

  const homeQuaternion = new Quaternion().setFromRotationMatrix(
    new Matrix4().lookAt(home, new Vector3(0, 0, 0), new Vector3(0, 1, 0)),
  )
  const currentQuaternion = new Quaternion().setFromRotationMatrix(
    new Matrix4().lookAt(current, new Vector3(0, 0, 0), new Vector3(0, 1, 0)),
  )
  const orbit = currentQuaternion.multiply(homeQuaternion.invert())
  const earthQuaternion = new Quaternion().setFromEuler(
    new Euler(earthRotation[0], earthRotation[1], earthRotation[2], 'XYZ'),
  )
  earthQuaternion.premultiply(orbit.invert())
  const euler = new Euler().setFromQuaternion(earthQuaternion, 'XYZ')
  return [euler.x, euler.y, euler.z]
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

export function refocusGlobeOnCircuit(earth, camera, controls, homePosition) {
  if (!earth?.rotation || !camera?.position || !homePosition) return false

  const baked = getEarthRotationPreservingView(
    [earth.rotation.x, earth.rotation.y, earth.rotation.z],
    [camera.position.x, camera.position.y, camera.position.z],
    homePosition,
  )
  earth.rotation.set?.(baked[0], baked[1], baked[2])
  resetGlobeCamera(camera, controls, homePosition)
  return true
}
