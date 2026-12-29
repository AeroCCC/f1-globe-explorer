import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { Network } from '@capacitor/network'
import { Share } from '@capacitor/share'
import { SplashScreen } from '@capacitor/splash-screen'
import { StatusBar, Style } from '@capacitor/status-bar'
import { readDocumentVisibility } from '../globe/globeRuntime'
import { createAppVisibilityMerger } from './appVisibility'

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
// 同时用于 Android 返回键：React StrictMode 会挂载两次，必须靠 cancelled 丢掉过期 handle，避免重复监听。
export function bindAsyncPluginListener(addListener, eventName, handler) {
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

// 返回原生壳平台名；非 ios / android 或桥不可用时返回 null，供渲染档与原生初始化共用。
export function getNativeShellPlatform(overrides) {
  const runtime = resolveRuntime(overrides)
  const platform = readNativePlatform(runtime)
  return platform != null && NATIVE_SHELL_PLATFORMS.has(platform) ? platform : null
}

// 通用原生壳判断：仅 Capacitor 原生环境且平台为 ios / android。Web 浏览器（含窄屏移动端）一律返回 false。
export function isNativeShell(overrides) {
  return getNativeShellPlatform(overrides) != null
}

// Android 全版本跳过 StatusBar.setBackgroundColor：targetSdk 37 下 edge-to-edge 为常态，且新 WebView UA 会缩成 Android 10; K，不能再靠 UA 判断版本。
function shouldSkipStatusBarBackgroundColor(runtime) {
  return readNativePlatform(runtime) === 'android'
}

export function isNativeIos(overrides) {
  const runtime = resolveRuntime(overrides)
  return readNativePlatform(runtime) === 'ios'
}

export function isNativeAndroid(overrides) {
  const runtime = resolveRuntime(overrides)
  return readNativePlatform(runtime) === 'android'
}

// 把原生平台写到 html[data-platform]，供 Android 安全区样式命中；Web 不写该属性，桌面样式保持不变。
export function applyNativePlatformAttribute(overrides) {
  const runtime = resolveRuntime(overrides)
  const platform = getNativeShellPlatform(overrides)
  const root = runtime.document?.documentElement
  if (!root || !platform) return false

  try {
    root.dataset.platform = platform
    return true
  } catch {
    return false
  }
}

// 启动页隐藏必须可重复、可失败：初始化成功、渲染异常、未捕获错误都走同一条安全路径。
export async function hideNativeSplashSafely(overrides) {
  if (!isNativeShell(overrides)) return false

  try {
    await resolveRuntime(overrides).SplashScreen.hide()
    return true
  } catch {
    return false
  }
}

export async function initNativeShell(overrides) {
  // 原生 iOS / Android 都需要改状态栏并主动收起启动页；Web 端保持现有浏览器 chrome。
  applyNativePlatformAttribute(overrides)
  if (!isNativeShell(overrides)) return false

  const runtime = resolveRuntime(overrides)

  try {
    await runtime.StatusBar.setStyle({ style: runtime.Style.Dark })
  } catch {
    // 状态栏样式失败不影响后续隐藏启动页。
  }

  if (!shouldSkipStatusBarBackgroundColor(runtime)) {
    try {
      // 仅 iOS 尝试设置状态栏底色；失败时静默跳过，继续隐藏启动页。
      await runtime.StatusBar.setBackgroundColor?.({ color: NATIVE_SHELL_BACKGROUND })
    } catch {
      // 背景色不受支持时继续使用系统默认状态栏底色。
    }
  }

  // launchAutoHide 为 false，必须等前端挂载后再 hide，避免 Android / iOS 卡在启动页或过早露出白屏。
  await hideNativeSplashSafely(overrides)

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
  // 合并浏览器 visibilitychange 与原生 appStateChange，并去掉连续重复的 hidden/visible。
  const merger = createAppVisibilityMerger({
    documentVisibility: readDocumentVisibility(doc),
    nativeActive: true,
  })

  const emitMerged = (nextVisibility) => {
    if (nextVisibility) onVisibilityChange(nextVisibility)
  }

  if (doc && typeof doc.addEventListener === 'function') {
    const handleVisibilityChange = () => {
      emitMerged(merger.updateDocument(doc.visibilityState ?? 'visible'))
    }
    doc.addEventListener('visibilitychange', handleVisibilityChange)
    cleanups.push(() => {
      doc.removeEventListener?.('visibilitychange', handleVisibilityChange)
    })
  }

  if (isNativeShell(overrides) && typeof runtime.App?.addListener === 'function') {
    // 原生前后台以 appStateChange.isActive 为准，再与 document 可见性合并。
    cleanups.push(
      bindAsyncPluginListener(runtime.App.addListener.bind(runtime.App), 'appStateChange', (state) => {
        emitMerged(merger.updateNative(state?.isActive !== false))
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

// 仅 Android 原生平台注册单个 backButton 监听；不转发 Escape，也不启用 Capacitor 9 edge gesture handler。
export function subscribeAndroidBackButton(onBackButton, overrides) {
  if (typeof onBackButton !== 'function') {
    return () => {}
  }

  if (!isNativeAndroid(overrides)) {
    return () => {}
  }

  const runtime = resolveRuntime(overrides)
  if (typeof runtime.App?.addListener !== 'function') {
    return () => {}
  }

  return bindAsyncPluginListener(runtime.App.addListener.bind(runtime.App), 'backButton', onBackButton)
}

export async function exitNativeApp(overrides) {
  if (!isNativeAndroid(overrides)) return false

  try {
    await resolveRuntime(overrides).App.exitApp()
    return true
  } catch {
    return false
  }
}

// Android 本地源是 https://localhost，品牌链到 / 会整页刷新；仅原生 Android 拦截并改走前端复位。
export function shouldHandleBrandLinkInApp(overrides) {
  return isNativeAndroid(overrides)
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
