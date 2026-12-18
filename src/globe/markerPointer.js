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
