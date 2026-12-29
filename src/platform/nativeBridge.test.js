import { describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_SHARE_SITE_URL,
  SHARE_SITE_URL,
  buildCircuitSharePayload,
  buildCompareSharePayload,
  canShareContent,
  exitNativeApp,
  hideNativeSplashSafely,
  initNativeShell,
  getNativeShellPlatform,
  isNativeAndroid,
  isNativeIos,
  isNativeShell,
  resolveShareSiteUrl,
  shareContent,
  shouldHandleBrandLinkInApp,
  subscribeAndroidBackButton,
  subscribeAppVisibility,
  subscribeNetworkStatus,
  triggerHaptic,
} from './nativeBridge'

function createNativeRuntime(overrides = {}) {
  return {
    Capacitor: {
      isNativePlatform: () => true,
      getPlatform: () => 'ios',
    },
    navigator: {
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
    },
    Style: { Dark: 'DARK' },
    ImpactStyle: { Light: 'LIGHT', Medium: 'MEDIUM' },
    StatusBar: {
      setStyle: vi.fn(async () => {}),
      setBackgroundColor: vi.fn(async () => {}),
    },
    SplashScreen: {
      hide: vi.fn(async () => {}),
    },
    Haptics: {
      impact: vi.fn(async () => {}),
      selectionChanged: vi.fn(async () => {}),
    },
    Share: {
      share: vi.fn(async () => ({})),
    },
    App: {
      addListener: vi.fn(async () => ({ remove: vi.fn(async () => {}) })),
    },
    Network: {
      addListener: vi.fn(async () => ({ remove: vi.fn(async () => {}) })),
    },
    ...overrides,
  }
}

function createWebRuntime(overrides = {}) {
  return {
    Capacitor: {
      isNativePlatform: () => false,
      getPlatform: () => 'web',
    },
    ...overrides,
  }
}

function createAndroidRuntime(overrides = {}) {
  return createNativeRuntime({
    Capacitor: {
      isNativePlatform: () => true,
      getPlatform: () => 'android',
    },
    navigator: {
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36',
    },
    ...overrides,
  })
}

async function flushMicrotasks(times = 6) {
  for (let index = 0; index < times; index += 1) {
    await Promise.resolve()
  }
}

function createEventTarget(extra = {}) {
  const listeners = new Map()
  return {
    ...extra,
    addEventListener(type, listener) {
      const bucket = listeners.get(type) ?? new Set()
      bucket.add(listener)
      listeners.set(type, bucket)
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener)
    },
    dispatch(type) {
      listeners.get(type)?.forEach((listener) => listener())
    },
    listenerCount(type) {
      return listeners.get(type)?.size ?? 0
    },
  }
}

describe('isNativeIos', () => {
  it('is true only when Capacitor reports a native iOS runtime', () => {
    expect(isNativeIos(createNativeRuntime())).toBe(true)
    expect(isNativeIos(createWebRuntime())).toBe(false)
    expect(isNativeIos(createAndroidRuntime())).toBe(false)
  })

  it('fails closed when Capacitor accessors throw', () => {
    expect(
      isNativeIos({
        Capacitor: {
          isNativePlatform() {
            throw new Error('bridge missing')
          },
          getPlatform: () => 'ios',
        },
      }),
    ).toBe(false)
  })
})

describe('isNativeShell', () => {
  it('is true for native iOS and native Android shells', () => {
    expect(isNativeShell(createNativeRuntime())).toBe(true)
    expect(isNativeShell(createAndroidRuntime())).toBe(true)
    expect(getNativeShellPlatform(createNativeRuntime())).toBe('ios')
    expect(getNativeShellPlatform(createAndroidRuntime())).toBe('android')
    expect(getNativeShellPlatform(createWebRuntime())).toBeNull()
  })

  it('stays false for web browsers, including narrow mobile browsers', () => {
    expect(isNativeShell(createWebRuntime())).toBe(false)
    expect(
      isNativeShell(
        createWebRuntime({
          navigator: {
            userAgent:
              'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36',
          },
        }),
      ),
    ).toBe(false)
    expect(
      isNativeShell({
        Capacitor: {
          isNativePlatform: () => true,
          getPlatform: () => 'electron',
        },
      }),
    ).toBe(false)
  })

  it('fails closed when Capacitor accessors throw', () => {
    expect(
      isNativeShell({
        Capacitor: {
          isNativePlatform() {
            throw new Error('bridge missing')
          },
          getPlatform: () => 'android',
        },
      }),
    ).toBe(false)
  })
})

describe('initNativeShell', () => {
  it('sets the dark status bar and hides the splash screen on native iOS', async () => {
    const runtime = createNativeRuntime()
    await expect(initNativeShell(runtime)).resolves.toBe(true)
    expect(runtime.StatusBar.setStyle).toHaveBeenCalledWith({ style: 'DARK' })
    expect(runtime.StatusBar.setBackgroundColor).toHaveBeenCalledWith({ color: '#050914' })
    expect(runtime.SplashScreen.hide).toHaveBeenCalledTimes(1)
  })

  it('hides the splash screen on native Android and skips StatusBar.setBackgroundColor', async () => {
    const runtime = createAndroidRuntime()
    await expect(initNativeShell(runtime)).resolves.toBe(true)
    expect(runtime.StatusBar.setStyle).toHaveBeenCalledWith({ style: 'DARK' })
    expect(runtime.StatusBar.setBackgroundColor).not.toHaveBeenCalled()
    expect(runtime.SplashScreen.hide).toHaveBeenCalledTimes(1)
  })

  it('still skips StatusBar.setBackgroundColor when the Android WebView UA is reduced', async () => {
    const runtime = createAndroidRuntime({
      navigator: {
        userAgent:
          'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36',
      },
    })
    await expect(initNativeShell(runtime)).resolves.toBe(true)
    expect(runtime.StatusBar.setStyle).toHaveBeenCalledWith({ style: 'DARK' })
    expect(runtime.StatusBar.setBackgroundColor).not.toHaveBeenCalled()
    expect(runtime.SplashScreen.hide).toHaveBeenCalledTimes(1)
  })

  it('is a no-op on web and swallows native plugin failures', async () => {
    const web = createWebRuntime({
      StatusBar: { setStyle: vi.fn(), setBackgroundColor: vi.fn() },
      SplashScreen: { hide: vi.fn() },
    })
    await expect(initNativeShell(web)).resolves.toBe(false)
    expect(web.StatusBar.setStyle).not.toHaveBeenCalled()
    expect(web.SplashScreen.hide).not.toHaveBeenCalled()

    const native = createNativeRuntime({
      StatusBar: {
        setStyle: vi.fn(async () => {
          throw new Error('style failed')
        }),
        setBackgroundColor: vi.fn(async () => {
          throw new Error('color unsupported')
        }),
      },
      SplashScreen: {
        hide: vi.fn(async () => {
          throw new Error('hide failed')
        }),
      },
    })
    await expect(initNativeShell(native)).resolves.toBe(true)
  })
})

describe('triggerHaptic', () => {
  it('maps light, selection, and medium on native iOS and stays silent on web', async () => {
    const native = createNativeRuntime()
    await expect(triggerHaptic('light', native)).resolves.toBe(true)
    await expect(triggerHaptic('medium', native)).resolves.toBe(true)
    await expect(triggerHaptic('selection', native)).resolves.toBe(true)
    expect(native.Haptics.impact).toHaveBeenNthCalledWith(1, { style: 'LIGHT' })
    expect(native.Haptics.impact).toHaveBeenNthCalledWith(2, { style: 'MEDIUM' })
    expect(native.Haptics.selectionChanged).toHaveBeenCalledTimes(1)

    const web = createWebRuntime({ Haptics: native.Haptics })
    await expect(triggerHaptic('light', web)).resolves.toBe(false)
    expect(native.Haptics.impact).toHaveBeenCalledTimes(2)

    const android = createAndroidRuntime()
    await expect(triggerHaptic('medium', android)).resolves.toBe(true)
    expect(android.Haptics.impact).toHaveBeenCalledWith({ style: 'MEDIUM' })
  })
})

describe('share helpers', () => {
  it('reports share availability from native iOS or navigator.share, never a dead button', () => {
    expect(canShareContent(createNativeRuntime())).toBe(true)
    expect(canShareContent(createAndroidRuntime())).toBe(true)
    expect(canShareContent(createWebRuntime({ navigator: {} }))).toBe(false)
    expect(canShareContent(createWebRuntime({ navigator: { share: async () => {} } }))).toBe(true)
  })

  it('uses the native Share plugin on iOS and navigator.share on the web', async () => {
    const native = createNativeRuntime()
    await expect(shareContent({ title: '摩纳哥赛道', text: '摘要', url: SHARE_SITE_URL }, native)).resolves.toBe(true)
    expect(native.Share.share).toHaveBeenCalledWith({
      title: '摩纳哥赛道',
      text: '摘要',
      url: SHARE_SITE_URL,
    })

    const share = vi.fn(async () => {})
    const web = createWebRuntime({ navigator: { share } })
    await expect(shareContent({ title: '对比', text: '摘要' }, web)).resolves.toBe(true)
    expect(share).toHaveBeenCalledWith({
      title: '对比',
      text: '摘要',
      url: SHARE_SITE_URL,
    })

    await expect(shareContent({ title: '无分享' }, createWebRuntime({ navigator: {} }))).resolves.toBe(false)

    const android = createAndroidRuntime()
    await expect(shareContent({ title: 'Android 分享', text: '摘要' }, android)).resolves.toBe(true)
    expect(android.Share.share).toHaveBeenCalledWith({
      title: 'Android 分享',
      text: '摘要',
      url: SHARE_SITE_URL,
    })
  })

  it('reads VITE_SHARE_SITE_URL and falls back to the production Vercel site when unset or blank', () => {
    expect(DEFAULT_SHARE_SITE_URL).toBe('https://f1-globe-zeta.vercel.app')
    expect(resolveShareSiteUrl(undefined)).toBe(DEFAULT_SHARE_SITE_URL)
    expect(resolveShareSiteUrl('')).toBe(DEFAULT_SHARE_SITE_URL)
    expect(resolveShareSiteUrl('   ')).toBe(DEFAULT_SHARE_SITE_URL)
    expect(resolveShareSiteUrl('https://share.example')).toBe('https://share.example')
    expect(SHARE_SITE_URL).toBe(DEFAULT_SHARE_SITE_URL)
  })

  it('builds circuit and compare share payloads with the public site url', () => {
    const circuitPayload = buildCircuitSharePayload({
      displayName: '摩纳哥赛道',
      displayCountry: '摩纳哥',
      city: '蒙特卡洛',
      lengthKm: 3.337,
      turns: 19,
    })
    expect(circuitPayload.url).toBe(SHARE_SITE_URL)
    expect(circuitPayload.text).toContain('摩纳哥赛道')
    expect(circuitPayload.text).toContain('地点：摩纳哥 · 蒙特卡洛')
    expect(circuitPayload.text).toContain('长度：3.337 公里')
    expect(circuitPayload.text).toContain('弯道：19')
    expect(circuitPayload.text).toContain(SHARE_SITE_URL)

    const comparePayload = buildCompareSharePayload(
      { displayName: '摩纳哥赛道' },
      { displayName: '斯帕-弗朗科尔尚赛道' },
      {
        length: { left: 3.337, right: 7.004 },
        turns: { left: 19, right: 19 },
        overtakingDifficulty: {
          left: { level: 5, label: '极难超车' },
          right: { level: 2, label: '较易超车' },
        },
        safetyCarProbability: {
          left: { level: 4, label: '概率较高' },
          right: { level: 3, label: '概率中等' },
        },
      },
    )
    expect(comparePayload.title).toContain('摩纳哥赛道 vs 斯帕-弗朗科尔尚赛道')
    expect(comparePayload.text).toContain('超车难度 5 / 5 · 极难超车')
    expect(comparePayload.text).toContain(SHARE_SITE_URL)
  })
})

describe('subscribeAppVisibility', () => {
  it('listens to document visibilitychange and removes the same listener', () => {
    const doc = createEventTarget({ visibilityState: 'visible' })
    const seen = []
    const unsubscribe = subscribeAppVisibility((state) => seen.push(state), createWebRuntime({ document: doc }))

    doc.visibilityState = 'hidden'
    doc.dispatch('visibilitychange')
    expect(seen).toEqual(['hidden'])

    unsubscribe()
    doc.visibilityState = 'visible'
    doc.dispatch('visibilitychange')
    expect(seen).toEqual(['hidden'])
    expect(doc.listenerCount('visibilitychange')).toBe(0)
  })

  it('maps native appStateChange and removes a listener that resolves after unsubscribe', async () => {
    let resolveHandle
    const remove = vi.fn(async () => {})
    const addListener = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveHandle = resolve
        }),
    )
    const seen = []
    const unsubscribe = subscribeAppVisibility(
      (state) => seen.push(state),
      createNativeRuntime({
        document: createEventTarget({ visibilityState: 'visible' }),
        App: { addListener },
      }),
    )

    await flushMicrotasks()
    expect(addListener).toHaveBeenCalledTimes(1)
    unsubscribe()
    resolveHandle({ remove })
    await flushMicrotasks()
    expect(remove).toHaveBeenCalledTimes(1)
    expect(seen).toEqual([])
  })

  it('forwards native foreground and background changes while subscribed', async () => {
    let handler
    const remove = vi.fn(async () => {})
    const runtime = createNativeRuntime({
      document: createEventTarget({ visibilityState: 'visible' }),
      App: {
        addListener: vi.fn(async (_event, listener) => {
          handler = listener
          return { remove }
        }),
      },
    })
    const seen = []
    const unsubscribe = subscribeAppVisibility((state) => seen.push(state), runtime)
    await flushMicrotasks()
    handler({ isActive: false })
    handler({ isActive: true })
    expect(seen).toEqual(['hidden', 'visible'])
    unsubscribe()
    expect(remove).toHaveBeenCalledTimes(1)
  })

  it('subscribes to native Android appStateChange instead of treating the shell as web', async () => {
    let handler
    const addListener = vi.fn(async (_event, listener) => {
      handler = listener
      return { remove: vi.fn(async () => {}) }
    })
    const seen = []
    const unsubscribe = subscribeAppVisibility(
      (state) => seen.push(state),
      createAndroidRuntime({
        document: createEventTarget({ visibilityState: 'visible' }),
        App: { addListener },
      }),
    )
    await flushMicrotasks()
    expect(addListener).toHaveBeenCalledTimes(1)
    handler({ isActive: false })
    expect(seen).toEqual(['hidden'])
    unsubscribe()
  })

  it('dedupes overlapping document and native background events', async () => {
    let handler
    const doc = createEventTarget({ visibilityState: 'visible' })
    const seen = []
    const unsubscribe = subscribeAppVisibility(
      (state) => seen.push(state),
      createAndroidRuntime({
        document: doc,
        App: {
          addListener: vi.fn(async (_event, listener) => {
            handler = listener
            return { remove: vi.fn(async () => {}) }
          }),
        },
      }),
    )
    await flushMicrotasks()
    doc.visibilityState = 'hidden'
    doc.dispatch('visibilitychange')
    handler({ isActive: false })
    expect(seen).toEqual(['hidden'])
    handler({ isActive: true })
    expect(seen).toEqual(['hidden'])
    doc.visibilityState = 'visible'
    doc.dispatch('visibilitychange')
    expect(seen).toEqual(['hidden', 'visible'])
    unsubscribe()
  })
})

describe('Android back button and splash failsafe helpers', () => {
  it('registers backButton only on native Android and ignores web or iOS', async () => {
    const androidAddListener = vi.fn(async () => ({ remove: vi.fn(async () => {}) }))
    const unsubscribeAndroid = subscribeAndroidBackButton(() => {}, createAndroidRuntime({ App: { addListener: androidAddListener } }))
    await flushMicrotasks()
    expect(androidAddListener).toHaveBeenCalledWith('backButton', expect.any(Function))
    unsubscribeAndroid()

    const iosAddListener = vi.fn(async () => ({ remove: vi.fn(async () => {}) }))
    subscribeAndroidBackButton(() => {}, createNativeRuntime({ App: { addListener: iosAddListener } }))
    await flushMicrotasks()
    expect(iosAddListener).not.toHaveBeenCalled()

    const webAddListener = vi.fn(async () => ({ remove: vi.fn(async () => {}) }))
    subscribeAndroidBackButton(() => {}, createWebRuntime({ App: { addListener: webAddListener } }))
    await flushMicrotasks()
    expect(webAddListener).not.toHaveBeenCalled()
  })

  it('exits only on native Android and intercepts the brand link only there', async () => {
    const android = createAndroidRuntime({
      App: { exitApp: vi.fn(async () => {}) },
    })
    await expect(exitNativeApp(android)).resolves.toBe(true)
    expect(android.App.exitApp).toHaveBeenCalledTimes(1)
    expect(isNativeAndroid(android)).toBe(true)
    expect(shouldHandleBrandLinkInApp(android)).toBe(true)
    expect(shouldHandleBrandLinkInApp(createNativeRuntime())).toBe(false)
    expect(shouldHandleBrandLinkInApp(createWebRuntime())).toBe(false)
    await expect(exitNativeApp(createNativeRuntime({ App: { exitApp: vi.fn() } }))).resolves.toBe(false)
  })

  it('hides the splash on native shells and swallows plugin failures', async () => {
    const android = createAndroidRuntime()
    await expect(hideNativeSplashSafely(android)).resolves.toBe(true)
    expect(android.SplashScreen.hide).toHaveBeenCalledTimes(1)

    const failing = createAndroidRuntime({
      SplashScreen: {
        hide: vi.fn(async () => {
          throw new Error('hide failed')
        }),
      },
    })
    await expect(hideNativeSplashSafely(failing)).resolves.toBe(false)
    await expect(hideNativeSplashSafely(createWebRuntime({ SplashScreen: { hide: vi.fn() } }))).resolves.toBe(false)
  })
})

describe('subscribeNetworkStatus', () => {
  it('falls back to window online/offline events on web', () => {
    const win = createEventTarget()
    const navigatorLike = { onLine: true }
    const seen = []
    const unsubscribe = subscribeNetworkStatus((status) => seen.push(status), createWebRuntime({ window: win, navigator: navigatorLike }))

    navigatorLike.onLine = false
    win.dispatch('offline')
    navigatorLike.onLine = true
    win.dispatch('online')
    expect(seen).toEqual([
      { connected: false, connectionType: 'none' },
      { connected: true, connectionType: 'unknown' },
    ])

    unsubscribe()
    win.dispatch('offline')
    expect(seen).toHaveLength(2)
  })

  it('cleans up a native Network listener that resolves after unsubscribe', async () => {
    let resolveHandle
    const remove = vi.fn(async () => {})
    const unsubscribe = subscribeNetworkStatus(
      () => {},
      createNativeRuntime({
        Network: {
          addListener: () =>
            new Promise((resolve) => {
              resolveHandle = resolve
            }),
        },
      }),
    )

    await flushMicrotasks()
    unsubscribe()
    resolveHandle({ remove })
    await flushMicrotasks()
    expect(remove).toHaveBeenCalledTimes(1)
  })

  it('listens to the native Network plugin on Android', async () => {
    let handler
    const addListener = vi.fn(async (_event, listener) => {
      handler = listener
      return { remove: vi.fn(async () => {}) }
    })
    const seen = []
    const unsubscribe = subscribeNetworkStatus(
      (status) => seen.push(status),
      createAndroidRuntime({
        Network: { addListener },
      }),
    )
    await flushMicrotasks()
    expect(addListener).toHaveBeenCalledTimes(1)
    handler({ connected: false, connectionType: 'none' })
    expect(seen).toEqual([{ connected: false, connectionType: 'none' }])
    unsubscribe()
  })
})
