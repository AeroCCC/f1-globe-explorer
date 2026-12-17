import { Euler, Quaternion, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { getEarthRotationPreservingView, getNextFocusedCircuitId, refocusGlobeOnCircuit } from './globeFocus'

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

  it('restores the home camera after the user orbits away from the focused circuit', () => {
    const calls = []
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
          calls.push('position')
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
      _sphericalDelta: { set() {} },
      _panOffset: { set() {} },
      _scale: 1.4,
      reset() {
        calls.push('reset')
      },
      target: { set() {} },
      update() {},
    }

    expect(refocusGlobeOnCircuit({ rotation }, camera, controls, [0, 0.1, 6.05])).toBe(true)
    expect(calls.indexOf('reset')).toBeGreaterThanOrEqual(0)
    expect(calls.indexOf('reset')).toBeLessThan(calls.indexOf('position'))
    expect(camera.position.z).toBeCloseTo(6.05)
    expect(rotation.y).not.toBeCloseTo(1.2)
    expect(controls._scale).toBe(1)
  })
})

function facingLocalPoint(rotation, cameraPosition) {
  const quaternion = new Quaternion().setFromEuler(new Euler(rotation[0], rotation[1], rotation[2], 'XYZ'))
  return new Vector3(cameraPosition[0], cameraPosition[1], cameraPosition[2])
    .normalize()
    .applyQuaternion(quaternion.invert())
}
