import { describe, expect, it } from 'vitest'
import {
  MARKER_DRAG_THRESHOLD_PX,
  MARKER_HIT_RADIUS,
  isMarkerDrag,
  isNonPrimaryPointer,
  shouldIgnoreMarkerHover,
  trackMarkerPointer,
} from './markerPointer'

describe('marker pointer gestures', () => {
  it('uses an invisible hit radius large enough for a fingertip', () => {
    expect(MARKER_HIT_RADIUS).toBeGreaterThanOrEqual(0.09)
    expect(MARKER_HIT_RADIUS).toBeLessThanOrEqual(0.11)
    expect(MARKER_DRAG_THRESHOLD_PX).toBeGreaterThanOrEqual(6)
    expect(MARKER_DRAG_THRESHOLD_PX).toBeLessThanOrEqual(8)
  })

  it('treats movement past the threshold as a globe drag instead of a selection', () => {
    const start = { x: 40, y: 80 }

    expect(isMarkerDrag(start, { x: 40, y: 80 })).toBe(false)
    expect(isMarkerDrag(start, { x: 46, y: 80 })).toBe(false)
    expect(isMarkerDrag(start, { x: 48, y: 80 })).toBe(false)
    expect(isMarkerDrag(start, { x: 48.1, y: 80 })).toBe(true)
    expect(isMarkerDrag(start, { x: 46, y: 86 })).toBe(true)
  })

  it('does not classify a gesture as a drag when the pointer points are incomplete', () => {
    expect(isMarkerDrag(null, { x: 10, y: 10 })).toBe(false)
    expect(isMarkerDrag({ x: 0, y: 0 }, { x: Number.NaN, y: 4 })).toBe(false)
    expect(isMarkerDrag({ x: '0', y: 0 }, { x: 1, y: 1 })).toBe(false)
  })

  it('ignores hover only for touch pointers so the tooltip does not stick', () => {
    expect(shouldIgnoreMarkerHover('touch')).toBe(true)
    expect(shouldIgnoreMarkerHover('mouse')).toBe(false)
    expect(shouldIgnoreMarkerHover('pen')).toBe(false)
    expect(shouldIgnoreMarkerHover(undefined)).toBe(false)
  })

  it('filters right and middle clicks while keeping the primary button', () => {
    expect(isNonPrimaryPointer({ button: 0 })).toBe(false)
    expect(isNonPrimaryPointer({})).toBe(false)
    expect(isNonPrimaryPointer(undefined)).toBe(false)
    expect(isNonPrimaryPointer({ button: 1 })).toBe(true)
    expect(isNonPrimaryPointer({ button: 2 })).toBe(true)
    expect(isNonPrimaryPointer({ nativeEvent: { button: 2 }, button: 0 })).toBe(true)
  })

  it('cancels the click when a second pointer presses down', () => {
    const target = createPointerTarget()
    let selected = 0
    trackMarkerPointer({
      start: { x: 20, y: 40 },
      pointerId: 1,
      onSelect: () => {
        selected += 1
      },
      target,
    })

    target.dispatch('pointerdown', { pointerId: 2, clientX: 24, clientY: 40 })
    target.dispatch('pointerup', { pointerId: 1, clientX: 20, clientY: 40 })

    expect(selected).toBe(0)
    expect(target.has('pointerup')).toBe(false)
  })

  it('cancels the click after the pointer travels past 8px even if it returns to the start', () => {
    const target = createPointerTarget()
    let selected = 0
    trackMarkerPointer({
      start: { x: 0, y: 0 },
      pointerId: 1,
      onSelect: () => {
        selected += 1
      },
      target,
    })

    target.dispatch('pointermove', { pointerId: 1, clientX: 9, clientY: 0 })
    target.dispatch('pointermove', { pointerId: 1, clientX: 0, clientY: 0 })
    target.dispatch('pointerup', { pointerId: 1, clientX: 0, clientY: 0 })

    expect(selected).toBe(0)
  })

  it('does not cancel the session when the same pointer presses down again', () => {
    const target = createPointerTarget()
    let selected = 0
    trackMarkerPointer({
      start: { x: 10, y: 10 },
      pointerId: 1,
      onSelect: () => {
        selected += 1
      },
      target,
    })

    target.dispatch('pointerdown', { pointerId: 1, clientX: 10, clientY: 10 })
    target.dispatch('pointerup', { pointerId: 1, clientX: 10, clientY: 10 })

    expect(selected).toBe(1)
    expect(target.has('pointerdown')).toBe(false)
    expect(target.has('pointerup')).toBe(false)
  })

  it('aborts the session on pointercancel and releases the window listeners', () => {
    const target = createPointerTarget()
    let selected = 0
    const session = trackMarkerPointer({
      start: { x: 10, y: 10 },
      pointerId: 1,
      onSelect: () => {
        selected += 1
      },
      target,
    })

    expect(target.has('pointerdown')).toBe(true)
    expect(target.has('pointermove')).toBe(true)
    expect(target.has('pointerup')).toBe(true)
    expect(target.has('pointercancel')).toBe(true)

    target.dispatch('pointercancel', { pointerId: 1 })
    target.dispatch('pointerup', { pointerId: 1, clientX: 10, clientY: 10 })

    expect(selected).toBe(0)
    expect(target.has('pointerdown')).toBe(false)
    expect(target.has('pointermove')).toBe(false)
    expect(target.has('pointerup')).toBe(false)
    expect(target.has('pointercancel')).toBe(false)

    session.release()
    expect(target.has('pointerup')).toBe(false)
  })

  it('selects when the primary pointer is released inside the drag threshold', () => {
    const target = createPointerTarget()
    let selected = 0
    trackMarkerPointer({
      start: { x: 10, y: 10 },
      pointerId: 4,
      onSelect: () => {
        selected += 1
      },
      target,
    })

    target.dispatch('pointermove', { pointerId: 4, clientX: 14, clientY: 12 })
    target.dispatch('pointerup', { pointerId: 4, clientX: 14, clientY: 12 })

    expect(selected).toBe(1)
  })
})

function createPointerTarget() {
  const listeners = new Map()
  return {
    addEventListener(type, listener) {
      const bucket = listeners.get(type) ?? new Set()
      bucket.add(listener)
      listeners.set(type, bucket)
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener)
    },
    dispatch(type, event) {
      for (const listener of [...(listeners.get(type) ?? [])]) listener(event)
    },
    has(type) {
      return (listeners.get(type)?.size ?? 0) > 0
    },
  }
}
