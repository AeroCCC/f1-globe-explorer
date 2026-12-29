import { hideNativeSplashSafely } from './nativeBridge'

// 前端初始化或渲染失败时也必须收起原生启动页，避免 Android / iOS 永久卡在 splash。
export function installSplashFailsafe({
  windowLike = typeof window === 'undefined' ? undefined : window,
  hideSplash = hideNativeSplashSafely,
} = {}) {
  if (!windowLike || typeof windowLike.addEventListener !== 'function') {
    hideSplash?.()
    return () => {}
  }

  const hide = () => {
    hideSplash?.()
  }

  windowLike.addEventListener('error', hide)
  windowLike.addEventListener('unhandledrejection', hide)

  return () => {
    windowLike.removeEventListener?.('error', hide)
    windowLike.removeEventListener?.('unhandledrejection', hide)
  }
}
