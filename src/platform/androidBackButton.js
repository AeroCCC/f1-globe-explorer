// Android 返回键 / 返回手势的分级决策：每次只关闭最顶层界面，根页面再走「再按一次退出」。
export const ANDROID_BACK_EXIT_WINDOW_MS = 2000
export const ANDROID_BACK_EXIT_PROMPT = '再按一次退出'

export function getAndroidBackButtonAction({
  searchOpen = false,
  compareOpen = false,
  grandstandGuideOpen = false,
  grandstand3dOpen = false,
  posterPreviewOpen = false,
  drawerOpen = false,
  lastRootBackAt = null,
  now = Date.now(),
  exitWindowMs = ANDROID_BACK_EXIT_WINDOW_MS,
} = {}) {
  // 优先级 0：3D 看台全屏层，必须先于 2D 看台指南关闭。
  if (grandstand3dOpen) {
    return { type: 'close-grandstand-3d', clearExitPrompt: true }
  }

  // 优先级 1：海报预览 z-index 40，必须先于对比弹窗关闭。
  if (posterPreviewOpen) {
    return { type: 'close-poster-preview', clearExitPrompt: true }
  }

  // 优先级 2：看台指南 z-index 35，高于搜索、对比和抽屉。
  if (grandstandGuideOpen) {
    return { type: 'close-grandstand-guide', clearExitPrompt: true }
  }

  // 优先级 2：搜索浮层 z-index 30，必须先于对比弹窗和抽屉关闭。
  if (searchOpen) {
    return { type: 'close-search', clearExitPrompt: true }
  }

  // 优先级 3：赛道对比弹窗 z-index 25。
  if (compareOpen) {
    return { type: 'close-compare', clearExitPrompt: true }
  }

  // 优先级 4：赛道详情抽屉。
  if (drawerOpen) {
    return { type: 'close-drawer', clearExitPrompt: true }
  }

  // 优先级 4：根页面。2 秒内第二次返回才退出，避免误触直接离开应用。
  const elapsed = Number.isFinite(now) && Number.isFinite(lastRootBackAt) ? now - lastRootBackAt : Number.POSITIVE_INFINITY
  if (lastRootBackAt != null && elapsed >= 0 && elapsed <= exitWindowMs) {
    return { type: 'exit-app', clearExitPrompt: true }
  }

  return {
    type: 'prompt-exit',
    promptUntil: (Number.isFinite(now) ? now : Date.now()) + exitWindowMs,
    clearExitPrompt: false,
  }
}

// 切后台或打开任意弹窗 / 抽屉时，退出计时与提示条都必须作废，防止回到前台后误退出。
export function shouldClearAndroidExitPrompt({ background = false, overlayOpen = false } = {}) {
  return background === true || overlayOpen === true
}

export function isAndroidRootOverlayOpen({
  searchOpen = false,
  compareOpen = false,
  grandstandGuideOpen = false,
  grandstand3dOpen = false,
  posterPreviewOpen = false,
  drawerOpen = false,
} = {}) {
  return Boolean(searchOpen || compareOpen || grandstandGuideOpen || grandstand3dOpen || posterPreviewOpen || drawerOpen)
}
