import { describe, expect, it } from 'vitest'
import {
  MARKER_DRAG_THRESHOLD_PX,
  MARKER_HIT_RADIUS,
  isMarkerDrag,
  shouldIgnoreMarkerHover,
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
})
