// 在创建 Canvas 前探测 WebGL，失败时走 2D 列表，避免把初始化异常抛到整页。
export function canCreateWebGLContext(doc = typeof document === 'undefined' ? undefined : document) {
  if (!doc || typeof doc.createElement !== 'function') {
    return false
  }

  try {
    const canvas = doc.createElement('canvas')
    if (!canvas || typeof canvas.getContext !== 'function') {
      return false
    }

    const context =
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl') ||
      canvas.getContext('webgl2')

    return Boolean(context)
  } catch {
    // 某些 WebView 在探测阶段就会抛错，按不可用处理并启用 2D 兜底。
    return false
  }
}

export function resolveGlobeStageMode({ webglAvailable = true, renderFailed = false } = {}) {
  return webglAvailable && !renderFailed ? 'webgl' : 'fallback-2d'
}
