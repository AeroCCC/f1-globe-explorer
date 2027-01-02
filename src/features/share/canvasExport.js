// 纯前端 Canvas 导出：固定像素、系统字体，不读 DOM、不加载外部图片，避免跨域污染。
import { isNativeAndroid } from '../../platform/nativeBridge.js'

export const POSTER_FONT_STACK =
  '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC","Noto Sans SC",sans-serif'
export const POSTER_MONO_STACK = 'ui-monospace, Menlo, Consolas, monospace'
export const EXPORT_FAIL_MESSAGE = '导出失败，请截图保存'
export const ANDROID_SAVE_HINT = '长按图片保存到相册'

function resolveRuntime(overrides = {}) {
  return {
    document: overrides.document ?? (typeof document === 'undefined' ? undefined : document),
    navigator: overrides.navigator ?? (typeof navigator === 'undefined' ? undefined : navigator),
    URL: overrides.URL ?? (typeof URL === 'undefined' ? undefined : URL),
    File: overrides.File ?? (typeof File === 'undefined' ? undefined : File),
    isNativeAndroid: overrides.isNativeAndroid ?? isNativeAndroid,
  }
}

export async function waitForCanvasFonts(overrides = {}) {
  const runtime = resolveRuntime(overrides)
  try {
    await runtime.document?.fonts?.ready
  } catch {
    // 字体就绪失败时继续用系统回退字体绘制。
  }
}

export function canvasToPngBlob(canvas) {
  return new Promise((resolve) => {
    if (!canvas || typeof canvas.toBlob !== 'function') {
      resolve(null)
      return
    }
    try {
      canvas.toBlob((blob) => resolve(blob ?? null), 'image/png')
    } catch {
      resolve(null)
    }
  })
}

function triggerDownload(blob, filename, runtime) {
  const urlApi = runtime.URL
  const doc = runtime.document
  if (!urlApi?.createObjectURL || !doc?.createElement) return false
  const href = urlApi.createObjectURL(blob)
  const anchor = doc.createElement('a')
  anchor.href = href
  anchor.download = filename
  anchor.rel = 'noopener'
  doc.body?.appendChild?.(anchor)
  anchor.click()
  anchor.remove?.()
  // 部分浏览器在 click 当下立刻回收 ObjectURL 会中断下载，短延迟后再释放。
  const revoke = urlApi.revokeObjectURL?.bind(urlApi)
  if (revoke) {
    setTimeout(() => revoke(href), 1000)
  }
  return true
}

async function tryShareFile(blob, filename, runtime) {
  const nav = runtime.navigator
  const FileCtor = runtime.File
  if (!FileCtor || typeof nav?.canShare !== 'function' || typeof nav?.share !== 'function') {
    return false
  }
  const file = new FileCtor([blob], filename, { type: 'image/png' })
  if (!nav.canShare({ files: [file] })) return false
  try {
    await nav.share({ files: [file], title: filename })
    return true
  } catch (error) {
    if (error?.name === 'AbortError') return true
    return false
  }
}

// Web：优先文件分享，否则 <a download>。Android WebView：不走 download，交给预览层长按保存。
export async function exportCanvasPng(canvas, { filename = 'f1-compare.png', onAndroidPreview, ...overrides } = {}) {
  const runtime = resolveRuntime(overrides)
  const blob = await canvasToPngBlob(canvas)
  if (!blob) {
    return { ok: false, mode: 'failed', message: EXPORT_FAIL_MESSAGE }
  }

  if (runtime.isNativeAndroid()) {
    onAndroidPreview?.(blob)
    return { ok: true, mode: 'android-preview', blob, hint: ANDROID_SAVE_HINT }
  }

  const shared = await tryShareFile(blob, filename, runtime)
  if (shared) return { ok: true, mode: 'share', blob }

  const downloaded = triggerDownload(blob, filename, runtime)
  if (!downloaded) {
    return { ok: false, mode: 'failed', message: EXPORT_FAIL_MESSAGE, blob }
  }
  return { ok: true, mode: 'download', blob }
}

export function blobToObjectUrl(blob, overrides = {}) {
  const runtime = resolveRuntime(overrides)
  if (!blob || !runtime.URL?.createObjectURL) return null
  return runtime.URL.createObjectURL(blob)
}
