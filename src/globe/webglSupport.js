import { WebGLRenderer } from 'three'

// 与 R3F Canvas 默认上下文保持一致，避免预检通过但真正创建渲染器时因属性不匹配失败。
export const GLOBE_WEBGL_CONTEXT_ATTRIBUTES = {
  alpha: true,
  antialias: true,
  powerPreference: 'high-performance',
}

function releaseProbeContext(context) {
  try {
    context?.getExtension?.('WEBGL_lose_context')?.loseContext?.()
  } catch {
    // 释放探测上下文失败不影响后续 2D 兜底判断。
  }
}

// Three.js r163+ 只支持 WebGL 2；仅有 WebGL 1 的设备必须直接走 2D 列表。
export function canCreateWebGLContext(doc = typeof document === 'undefined' ? undefined : document) {
  if (!doc || typeof doc.createElement !== 'function') {
    return false
  }

  let context = null

  try {
    const canvas = doc.createElement('canvas')
    if (!canvas || typeof canvas.getContext !== 'function') {
      return false
    }

    context = canvas.getContext('webgl2', GLOBE_WEBGL_CONTEXT_ATTRIBUTES)
    return Boolean(context)
  } catch {
    // 某些 WebView 在探测阶段就会抛错，按不可用处理并启用 2D 兜底。
    return false
  } finally {
    // 预检上下文必须立刻释放，避免占掉真正 Canvas 可用的 WebGL 上下文配额。
    releaseProbeContext(context)
  }
}

export function resolveGlobeStageMode({ webglAvailable = true, renderFailed = false } = {}) {
  return webglAvailable && !renderFailed ? 'webgl' : 'fallback-2d'
}

// R3F 在异步 configure 里创建渲染器，失败不会进入同步 Error Boundary。
// 这里自行捕获，通知上层切到 2D 列表，并返回挂起 Promise，避免未处理拒绝。
export function createGlobeWebGLRenderer(defaultProps, onRenderFailure, Renderer = WebGLRenderer) {
  try {
    return new Renderer({
      ...defaultProps,
      ...GLOBE_WEBGL_CONTEXT_ATTRIBUTES,
    })
  } catch (error) {
    onRenderFailure?.(error)
    return new Promise(() => {})
  }
}
