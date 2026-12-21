export const MAX_FRAME_DELTA = 0.05

export function clampFrameDelta(delta) {
  if (!Number.isFinite(delta) || delta < 0) return 0
  return Math.min(delta, MAX_FRAME_DELTA)
}

export function isPageHidden(visibilityState) {
  return visibilityState === 'hidden'
}

export function readDocumentVisibility(doc) {
  return doc?.visibilityState ?? 'visible'
}

export function subscribeVisibilityChange(target, listener) {
  if (!target || typeof target.addEventListener !== 'function' || typeof listener !== 'function') {
    return () => {}
  }

  const handleVisibilityChange = () => {
    listener(readDocumentVisibility(target))
  }

  target.addEventListener('visibilitychange', handleVisibilityChange)
  return () => {
    target.removeEventListener?.('visibilitychange', handleVisibilityChange)
  }
}

export function handleWebGLContextLost(event) {
  event?.preventDefault?.()
}

export function attachWebGLContextRecovery(canvas, { onLost, onRestored } = {}) {
  if (!canvas || typeof canvas.addEventListener !== 'function') {
    return () => {}
  }

  const handleLost = (event) => {
    handleWebGLContextLost(event)
    onLost?.(event)
  }

  const handleRestored = (event) => {
    onRestored?.(event)
  }

  canvas.addEventListener('webglcontextlost', handleLost)
  canvas.addEventListener('webglcontextrestored', handleRestored)

  return () => {
    canvas.removeEventListener?.('webglcontextlost', handleLost)
    canvas.removeEventListener?.('webglcontextrestored', handleRestored)
  }
}
