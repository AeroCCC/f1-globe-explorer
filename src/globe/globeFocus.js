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

function clearOrbitInertia(controls) {
  controls?._sphericalDelta?.set?.(0, 0, 0)
  controls?._panOffset?.set?.(0, 0, 0)
  if (controls && typeof controls === 'object' && '_scale' in controls) {
    controls._scale = 1
  }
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

export function resetGlobeCamera(camera, controls, position = [0, 0.1, 6.05]) {
  clearOrbitInertia(controls)
  if (typeof controls?.reset === 'function') {
    controls.reset()
    clearOrbitInertia(controls)
  }

  const [x, y, z] = position
  camera?.position?.set?.(x, y, z)
  camera?.up?.set?.(0, 1, 0)
  camera?.lookAt?.(0, 0, 0)
  camera?.updateProjectionMatrix?.()
  controls?.target?.set?.(0, 0, 0)
  controls?.update?.()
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
