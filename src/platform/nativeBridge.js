import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { Network } from '@capacitor/network'
import { Share } from '@capacitor/share'
import { SplashScreen } from '@capacitor/splash-screen'
import { StatusBar, Style } from '@capacitor/status-bar'

export const NATIVE_SHELL_BACKGROUND = '#050914'
export const DEFAULT_SHARE_SITE_URL = 'https://f1-globe-zeta.vercel.app'

const HAPTIC_KINDS = new Set(['light', 'selection', 'medium'])
const NATIVE_SHELL_PLATFORMS = new Set(['ios', 'android'])

// 分享落地页优先读构建期 VITE_SHARE_SITE_URL；未配置或空白时回落现网地址，保证 Web / iOS 行为不变。
export function resolveShareSiteUrl(configuredUrl = import.meta.env?.VITE_SHARE_SITE_URL) {
  if (typeof configuredUrl === 'string' && configuredUrl.trim() !== '') {
    return configuredUrl.trim()
  }

  return DEFAULT_SHARE_SITE_URL
}

export const SHARE_SITE_URL = resolveShareSiteUrl()

function resolveRuntime(overrides = {}) {
  return {
    Capacitor: overrides.Capacitor ?? Capacitor,
    Haptics: overrides.Haptics ?? Haptics,
    ImpactStyle: overrides.ImpactStyle ?? ImpactStyle,
    StatusBar: overrides.StatusBar ?? StatusBar,
    Style: overrides.Style ?? Style,
    SplashScreen: overrides.SplashScreen ?? SplashScreen,
    Share: overrides.Share ?? Share,
    App: overrides.App ?? App,
    Network: overrides.Network ?? Network,
    document: overrides.document ?? (typeof document === 'undefined' ? undefined : document),
    window: overrides.window ?? (typeof window === 'undefined' ? undefined : window),
    navigator: overrides.navigator ?? (typeof navigator === 'undefined' ? undefined : navigator),
  }
}

function readWebShare(runtime) {
  try {
    return typeof runtime.navigator?.share === 'function' ? runtime.navigator.share.bind(runtime.navigator) : null
  } catch {
    // 某些宿主读取 navigator.share 会抛错，按不可分享处理，避免渲染死按钮。
    return null
  }
}

function removeListenerHandle(handle) {
  try {
    handle?.remove?.()
  } catch {
    // 卸载阶段忽略插件 remove 失败，避免打断 React 清理。
  }
}

// App / Network 的 addListener 返回 Promise。若组件在 resolve 前卸载，必须在 handle 到达后立刻 remove，防止监听泄漏。
function bindAsyncPluginListener(addListener, eventName, handler) {
  let cancelled = false
  let handle = null

  Promise.resolve()
    .then(() => addListener(eventName, handler))
    .then((listenerHandle) => {
      if (cancelled) {
        removeListenerHandle(listenerHandle)
        return
      }
      handle = listenerHandle
    })
    .catch(() => {
      // 原生监听注册失败时保持静默，Web 侧订阅仍可继续工作。
    })

  return () => {
    cancelled = true
    const current = handle
    handle = null
    removeListenerHandle(current)
  }
}

function readNativePlatform(runtime) {
  try {
    if (!runtime.Capacitor?.isNativePlatform?.()) return null
    const platform = runtime.Capacitor?.getPlatform?.()
    return typeof platform === 'string' ? platform : null
  } catch {
    return null
  }
}

function readAndroidOsMajorVersion(runtime) {
  const userAgent = String(runtime.navigator?.userAgent ?? '')
  const match = userAgent.match(/Android\s+(\d+)/i)
  if (!match) return null

  const major = Number(match[1])
  return Number.isFinite(major) ? major : null
}

// Android 15+ 强制 edge-to-edge，StatusBar.setBackgroundColor 不可用；解析不到版本时仍尝试调用，失败由外层吞掉。
function shouldSkipStatusBarBackgroundColor(runtime) {
  if (readNativePlatform(runtime) !== 'android') return false
  const androidMajor = readAndroidOsMajorVersion(runtime)
  return androidMajor != null && androidMajor >= 15
}

// 通用原生壳判断：仅 Capacitor 原生环境且平台为 ios / android。Web 浏览器（含窄屏移动端）一律返回 false。
export function isNativeShell(overrides) {
  const runtime = resolveRuntime(overrides)
  const platform = readNativePlatform(runtime)
  return platform != null && NATIVE_SHELL_PLATFORMS.has(platform)
}

export function isNativeIos(overrides) {
  const runtime = resolveRuntime(overrides)
  return readNativePlatform(runtime) === 'ios'
}

export async function initNativeShell(overrides) {
  // 原生 iOS / Android 都需要改状态栏并主动收起启动页；Web 端保持现有浏览器 chrome。
  if (!isNativeShell(overrides)) return false

  const runtime = resolveRuntime(overrides)

  try {
    await runtime.StatusBar.setStyle({ style: runtime.Style.Dark })
  } catch {
    // 状态栏样式失败不影响后续隐藏启动页。
  }

  if (!shouldSkipStatusBarBackgroundColor(runtime)) {
    try {
      // iOS 上 setBackgroundColor 可能不可用；Android 14 及以下仍可设置底色。失败时静默跳过。
      await runtime.StatusBar.setBackgroundColor?.({ color: NATIVE_SHELL_BACKGROUND })
    } catch {
      // 背景色不受支持时继续使用系统默认状态栏底色。
    }
  }

  try {
    // launchAutoHide 为 false，必须等前端挂载后再 hide，避免 Android / iOS 卡在启动页或过早露出白屏。
    await runtime.SplashScreen.hide()
  } catch {
    // 启动页隐藏失败时不阻断应用渲染。
  }

  return true
}

export async function triggerHaptic(kind = 'light', overrides) {
  if (!isNativeShell(overrides)) return false

  const runtime = resolveRuntime(overrides)
  const resolvedKind = HAPTIC_KINDS.has(kind) ? kind : 'light'

  try {
    if (resolvedKind === 'selection') {
      await runtime.Haptics.selectionChanged()
      return true
    }

    const style = resolvedKind === 'medium' ? runtime.ImpactStyle.Medium : runtime.ImpactStyle.Light
    await runtime.Haptics.impact({ style })
    return true
  } catch {
    return false
  }
}

export function canShareContent(overrides) {
  // 原生 iOS / Android 走 Share 插件；Web 仅在浏览器真正提供 navigator.share 时展示按钮。
  if (isNativeShell(overrides)) return true
  return Boolean(readWebShare(resolveRuntime(overrides)))
}

export async function shareContent({ title, text, url } = {}, overrides) {
  const payload = {
    title: title ?? '',
    text: text ?? '',
    url: url ?? SHARE_SITE_URL,
  }

  if (isNativeShell(overrides)) {
    try {
      await resolveRuntime(overrides).Share.share(payload)
      return true
    } catch {
      return false
    }
  }

  const webShare = readWebShare(resolveRuntime(overrides))
  if (!webShare) return false

  try {
    await webShare(payload)
    return true
  } catch {
    // 用户取消分享或浏览器拒绝时视为未完成，不向上抛错。
    return false
  }
}

export function subscribeAppVisibility(onVisibilityChange, overrides) {
  if (typeof onVisibilityChange !== 'function') {
    return () => {}
  }

  const runtime = resolveRuntime(overrides)
  const cleanups = []

  const doc = runtime.document
  if (doc && typeof doc.addEventListener === 'function') {
    const handleVisibilityChange = () => {
      onVisibilityChange(doc.visibilityState ?? 'visible')
    }
    doc.addEventListener('visibilitychange', handleVisibilityChange)
    cleanups.push(() => {
      doc.removeEventListener?.('visibilitychange', handleVisibilityChange)
    })
  }

  if (isNativeShell(overrides) && typeof runtime.App?.addListener === 'function') {
    // 原生前后台以 appStateChange.isActive 为准，映射成与 document.visibilityState 相同的 hidden/visible。
    cleanups.push(
      bindAsyncPluginListener(runtime.App.addListener.bind(runtime.App), 'appStateChange', (state) => {
        onVisibilityChange(state?.isActive ? 'visible' : 'hidden')
      }),
    )
  }

  return () => {
    while (cleanups.length) {
      const cleanup = cleanups.pop()
      try {
        cleanup?.()
      } catch {
        // 单个监听清理失败不影响其余卸载。
      }
    }
  }
}

export function subscribeNetworkStatus(onStatusChange, overrides) {
  if (typeof onStatusChange !== 'function') {
    return () => {}
  }

  const runtime = resolveRuntime(overrides)

  if (isNativeShell(overrides) && typeof runtime.Network?.addListener === 'function') {
    return bindAsyncPluginListener(
      runtime.Network.addListener.bind(runtime.Network),
      'networkStatusChange',
      (status) => {
        onStatusChange({
          connected: Boolean(status?.connected),
          connectionType: status?.connectionType ?? 'unknown',
        })
      },
    )
  }

  const win = runtime.window
  if (!win || typeof win.addEventListener !== 'function') {
    return () => {}
  }

  const emitFromNavigator = () => {
    const connected = runtime.navigator?.onLine !== false
    onStatusChange({
      connected,
      connectionType: connected ? 'unknown' : 'none',
    })
  }

  win.addEventListener('online', emitFromNavigator)
  win.addEventListener('offline', emitFromNavigator)

  return () => {
    win.removeEventListener?.('online', emitFromNavigator)
    win.removeEventListener?.('offline', emitFromNavigator)
  }
}

function formatLengthKm(value) {
  return Number.isFinite(value) ? `${value.toFixed(3)} 公里` : '—'
}

function circuitShareName(circuit) {
  return circuit?.displayName || circuit?.name || '未选择赛道'
}

function circuitShareLocation(circuit) {
  return [circuit?.displayCountry, circuit?.city].filter(Boolean).join(' · ') || '地点待定'
}

export function buildCircuitSharePayload(circuit) {
  const name = circuitShareName(circuit)
  const text = [
    name,
    `地点：${circuitShareLocation(circuit)}`,
    `长度：${formatLengthKm(circuit?.lengthKm)}`,
    `弯道：${circuit?.turns ?? '—'}`,
    SHARE_SITE_URL,
  ].join('\n')

  return {
    title: name,
    text,
    url: SHARE_SITE_URL,
  }
}

function formatRatingSummary(rating) {
  if (!rating) return '评级待定'
  return `${rating.level} / 5 · ${rating.label}`
}

export function buildCompareSharePayload(leftCircuit, rightCircuit, model) {
  const leftName = circuitShareName(leftCircuit)
  const rightName = circuitShareName(rightCircuit)
  const title = `赛道对比：${leftName} vs ${rightName}`
  const text = [
    title,
    `${leftName}：长度 ${formatLengthKm(model?.length?.left)}，弯道 ${model?.turns?.left ?? '—'}，超车难度 ${formatRatingSummary(model?.overtakingDifficulty?.left)}，安全车 ${formatRatingSummary(model?.safetyCarProbability?.left)}`,
    `${rightName}：长度 ${formatLengthKm(model?.length?.right)}，弯道 ${model?.turns?.right ?? '—'}，超车难度 ${formatRatingSummary(model?.overtakingDifficulty?.right)}，安全车 ${formatRatingSummary(model?.safetyCarProbability?.right)}`,
    SHARE_SITE_URL,
  ].join('\n')

  return {
    title,
    text,
    url: SHARE_SITE_URL,
  }
}
