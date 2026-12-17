import { Euler, PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { OrbitControls } from 'three-stdlib'
import { describe, expect, it } from 'vitest'
import {
  getEarthRotationPreservingView,
  getNextFocusedCircuitId,
  getRefocusCameraPosition,
  refocusGlobeOnCircuit,
  resetGlobeCamera,
} from './globeFocus'

describe('globe focus state', () => {
  it('focuses the selected circuit after marker selection', () => {
    expect(getNextFocusedCircuitId(null, { type: 'select-circuit', circuitId: 'suzuka' })).toBe('suzuka')
  })

  it('releases automatic focus when the user starts controlling the globe', () => {
    expect(getNextFocusedCircuitId('suzuka', { type: 'user-control-start' })).toBeNull()
  })

  it('keeps the previous focus for unknown actions', () => {
    expect(getNextFocusedCircuitId('monza', { type: 'unknown' })).toBe('monza')
  })

  it('keeps the geographic point in front of the camera when a drag is transferred onto the earth', () => {
    const home = [0, 0.1, 6.05]
    const dragged = [4.2, 1.4, -2.2]
    const rotation = [0.4, 1.2, 0]
    const baked = getEarthRotationPreservingView(rotation, dragged, home)
    const before = facingLocalPoint(rotation, dragged)
    const after = facingLocalPoint(baked, home)

    expect(after.distanceTo(before)).toBeLessThan(1e-6)
    expect(getEarthRotationPreservingView(rotation, [0, 0.2, 12.1], home)).toEqual(rotation)
  })

  it('returns the camera to the default view direction without discarding zoom distance', () => {
    const rotation = {
      x: 0.4,
      y: 1.2,
      z: 0,
      set(x, y, z) {
        this.x = x
        this.y = y
        this.z = z
      },
    }
    const camera = {
      position: {
        x: 4.2,
        y: 1.4,
        z: -2.2,
        set(x, y, z) {
          this.x = x
          this.y = y
          this.z = z
        },
      },
      up: { set() {} },
      lookAt() {},
      updateProjectionMatrix() {},
    }
    const controls = {
      enableDamping: true,
      minDistance: 3.2,
      maxDistance: 8,
      target: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z } },
      update() {},
    }
    const originalDistance = Math.hypot(4.2, 1.4, 2.2)

    expect(refocusGlobeOnCircuit({ rotation }, camera, controls, HOME)).toBe(true)
    expect(Math.hypot(camera.position.x, camera.position.y, camera.position.z)).toBeCloseTo(originalDistance)
    expect(rotation.y).not.toBeCloseTo(1.2)
    expect(controls.enableDamping).toBe(true)
    expect(new Vector3(camera.position.x, camera.position.y, camera.position.z).normalize().dot(homeDirection())).toBeGreaterThan(1 - 1e-6)
  })
})

describe('OrbitControls refocus', () => {
  it('clears real three-stdlib damping inertia after a pointer drag is released', () => {
    const { camera, controls, element } = createDampedControls(HOME)
    dragPointer(element)

    const released = camera.position.clone()
    controls.update()
    expect(camera.position.distanceTo(released)).toBeGreaterThan(1e-3)

    const earth = {
      rotation: {
        x: 0.2,
        y: 0.4,
        z: 0,
        set(x, y, z) {
          this.x = x
          this.y = y
          this.z = z
        },
      },
    }
    expect(refocusGlobeOnCircuit(earth, camera, controls, HOME)).toBe(true)

    const settledPosition = camera.position.clone()
    const azimuth = controls.getAzimuthalAngle()
    const polar = controls.getPolarAngle()
    for (let frame = 0; frame < 12; frame += 1) {
      controls.update()
    }

    expect(camera.position.distanceTo(settledPosition)).toBeLessThan(1e-5)
    expect(controls.getAzimuthalAngle()).toBeCloseTo(azimuth, 5)
    expect(controls.getPolarAngle()).toBeCloseTo(polar, 5)
    expect(controls.enableDamping).toBe(true)
    controls.dispose()
  })

  it('keeps a custom zoom distance when search or a marker refocuses the globe', () => {
    const { camera, controls } = createDampedControls([3.27, 0, 0])
    controls.update()

    resetGlobeCamera(camera, controls, HOME)

    expect(camera.position.distanceTo(controls.target)).toBeCloseTo(3.27, 4)
    expect(camera.position.clone().normalize().dot(homeDirection())).toBeGreaterThan(1 - 1e-6)
    const settled = camera.position.clone()
    for (let frame = 0; frame < 8; frame += 1) controls.update()
    expect(camera.position.distanceTo(settled)).toBeLessThan(1e-5)
    controls.dispose()
  })

  it('clamps the preserved zoom distance to the control limits', () => {
    const limits = { minDistance: 3.2, maxDistance: 8 }
    const homeLength = new Vector3(...HOME).length()

    expect(positionDistance(getRefocusCameraPosition([0, 0, 2], HOME, [0, 0, 0], limits))).toBeCloseTo(3.2)
    expect(positionDistance(getRefocusCameraPosition([0, 0, 12], HOME, [0, 0, 0], limits))).toBeCloseTo(8)
    expect(positionDistance(getRefocusCameraPosition([0, 0, 0], HOME, [0, 0, 0], limits))).toBeCloseTo(homeLength)
    expect(positionDistance(getRefocusCameraPosition([Number.NaN, 0, 1], HOME, [0, 0, 0], limits))).toBeCloseTo(homeLength)

    const { camera, controls } = createDampedControls(HOME)
    camera.position.set(0, 0, 2)
    resetGlobeCamera(camera, controls, HOME)
    expect(camera.position.distanceTo(controls.target)).toBeCloseTo(3.2, 4)
    controls.dispose()
  })
})

const HOME = [0, 0.1, 6.05]

function homeDirection() {
  return new Vector3(...HOME).normalize()
}

function positionDistance(position) {
  return Math.hypot(position[0], position[1], position[2])
}

function facingLocalPoint(rotation, cameraPosition) {
  const quaternion = new Quaternion().setFromEuler(new Euler(rotation[0], rotation[1], rotation[2], 'XYZ'))
  return new Vector3(cameraPosition[0], cameraPosition[1], cameraPosition[2])
    .normalize()
    .applyQuaternion(quaternion.invert())
}

function createPointerElement() {
  const listeners = new Map()
  const documentListeners = new Map()
  return {
    clientWidth: 1440,
    clientHeight: 900,
    style: {},
    ownerDocument: {
      addEventListener(type, handler) {
        documentListeners.set(type, handler)
      },
      removeEventListener(type) {
        documentListeners.delete(type)
      },
    },
    setPointerCapture() {},
    releasePointerCapture() {},
    getBoundingClientRect() {
      return { left: 0, top: 0, width: 1440, height: 900, right: 1440, bottom: 900 }
    },
    addEventListener(type, handler) {
      listeners.set(type, handler)
    },
    removeEventListener(type) {
      listeners.delete(type)
    },
    dispatch(type, event) {
      listeners.get(type)?.(event)
    },
    dispatchDocument(type, event) {
      documentListeners.get(type)?.(event)
    },
  }
}

function pointerEvent(x, y) {
  return {
    pointerId: 1,
    pointerType: 'mouse',
    button: 0,
    clientX: x,
    clientY: y,
    pageX: x,
    pageY: y,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    preventDefault() {},
  }
}

function createDampedControls(position) {
  const camera = new PerspectiveCamera(42, 1, 0.1, 2000)
  camera.position.set(position[0], position[1], position[2])
  camera.lookAt(0, 0, 0)
  const element = createPointerElement()
  const controls = new OrbitControls(camera, element)
  controls.enableDamping = true
  controls.dampingFactor = 0.055
  controls.minDistance = 3.2
  controls.maxDistance = 8
  controls.target.set(0, 0, 0)
  controls.update()
  return { camera, controls, element }
}

function dragPointer(element) {
  element.dispatch('pointerdown', pointerEvent(180, 220))
  element.dispatchDocument('pointermove', pointerEvent(560, 300))
  element.dispatchDocument('pointerup', pointerEvent(560, 300))
}
