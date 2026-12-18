export const MARKER_HIT_RADIUS = 0.1
export const MARKER_DRAG_THRESHOLD_PX = 8

export function isMarkerDrag(startPoint, endPoint, threshold = MARKER_DRAG_THRESHOLD_PX) {
  const startX = startPoint?.x
  const startY = startPoint?.y
  const endX = endPoint?.x
  const endY = endPoint?.y
  if (![startX, startY, endX, endY].every(Number.isFinite)) return false
  return Math.hypot(endX - startX, endY - startY) > threshold
}

export function shouldIgnoreMarkerHover(pointerType) {
  return pointerType === 'touch'
}

export function isNonPrimaryPointer(event) {
  return (event?.nativeEvent?.button ?? event?.button ?? 0) !== 0
}

export function trackMarkerPointer({ start, pointerId, onSelect, target } = {}) {
  const eventTarget = target ?? (typeof window === 'undefined' ? null : window)
  if (!eventTarget || typeof eventTarget.addEventListener !== 'function') {
    return { release() {} }
  }

  let dragged = false
  let release = () => {}

  const handlePointerDown = (event) => {
    if (event?.pointerId == null || event.pointerId === pointerId) return
    release()
  }

  const handlePointerMove = (event) => {
    if (!matchesPointer(pointerId, event)) return
    if (!isMarkerDrag(start, { x: event.clientX, y: event.clientY })) return
    dragged = true
    release()
  }

  const handlePointerUp = (event) => {
    if (!matchesPointer(pointerId, event)) return
    const select = !dragged && !isMarkerDrag(start, { x: event.clientX, y: event.clientY })
    release()
    if (select) onSelect?.()
  }

  const handlePointerCancel = (event) => {
    if (!matchesPointer(pointerId, event)) return
    release()
  }

  release = () => {
    eventTarget.removeEventListener('pointerdown', handlePointerDown)
    eventTarget.removeEventListener('pointermove', handlePointerMove)
    eventTarget.removeEventListener('pointerup', handlePointerUp)
    eventTarget.removeEventListener('pointercancel', handlePointerCancel)
  }

  eventTarget.addEventListener('pointerdown', handlePointerDown)
  eventTarget.addEventListener('pointermove', handlePointerMove)
  eventTarget.addEventListener('pointerup', handlePointerUp)
  eventTarget.addEventListener('pointercancel', handlePointerCancel)
  return { release }
}

function matchesPointer(pointerId, event) {
  return pointerId == null || event?.pointerId === pointerId
}
