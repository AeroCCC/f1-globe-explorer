import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { GlobeScene } from './globe/GlobeScene'
import { GlobeErrorBoundary } from './globe/GlobeErrorBoundary'
import { canCreateWebGLContext, resolveGlobeStageMode } from './globe/webglSupport'
import {
  applyNativePlatformAttribute,
  exitNativeApp,
  initNativeShell,
  shouldHandleBrandLinkInApp,
  subscribeAndroidBackButton,
  subscribeAppVisibility,
  triggerHaptic,
} from './platform/nativeBridge'
import {
  ANDROID_BACK_EXIT_PROMPT,
  ANDROID_BACK_EXIT_WINDOW_MS,
  getAndroidBackButtonAction,
  isAndroidRootOverlayOpen,
  shouldClearAndroidExitPrompt,
} from './platform/androidBackButton'
import { isPageHidden } from './globe/globeRuntime'
import { useCircuitTabResources } from './features/app-state/useCircuitTabResources'
import { useCircuitsResource } from './features/app-state/useCircuitsResource'
import { useCircuitSearch } from './features/app-state/useCircuitSearch'
import { useGlobeSelection } from './features/app-state/useGlobeSelection'
import { useSelectedCircuit } from './features/app-state/useSelectedCircuit'
import { useViewportMode } from './features/app-state/useViewportMode'
import { getCompareEscapeAction, shouldCollapseDrawerOnCompareOpen } from './features/compare/circuitCompare'
import { CircuitCompareModal } from './features/compare/CircuitCompareModal'
import { ComparePosterPreview } from './features/compare/ComparePosterPreview.jsx'
import { useCircuitCompare } from './features/compare/useCircuitCompare'
import { CircuitDrawer } from './features/drawer/CircuitDrawer'
import { CircuitListFallback } from './features/fallback/CircuitListFallback'
import { CircuitSearchModal } from './features/search/CircuitSearchModal'
import { BottomStatusBar } from './features/status/BottomStatusBar'
import { Grandstand3DErrorBoundary } from './features/grandstands-3d/Grandstand3DErrorBoundary.jsx'
import { getLayeredEscapeAction } from './features/app-state/layeredEscape'
import {
  STAGE_OWNER_GLOBE,
  STAGE_OWNER_GRANDSTAND_3D,
  STAGE_OWNER_NONE,
  beginStageHandoff,
  canOfferGrandstand3d,
  completeStageHandoff,
  createGrandstand3dState,
  shouldMountGlobeCanvas,
  shouldMountGrandstand3dCanvas,
} from './features/app-state/stageOwner'
import './App.css'

const Grandstand3DView = lazy(() => import('./features/grandstands-3d/Grandstand3DView.jsx'))

function App() {
  const isMobile = useViewportMode()
  const circuitsResource = useCircuitsResource()
  const selection = useSelectedCircuit(circuitsResource.circuits, {
    initialDrawerOpen: !isMobile,
  })
  const globeSelection = useGlobeSelection()
  const tabResources = useCircuitTabResources({
    selectedCircuit: selection.selectedCircuit,
    selectedCircuitId: selection.selectedCircuitId,
    activeDrawerTab: selection.activeDrawerTab,
    onTabLoadMeta: circuitsResource.applyTabMeta,
    onTabLoadError: circuitsResource.applyTabError,
  })

  const [globeRenderFailed, setGlobeRenderFailed] = useState(false)
  const [exitPromptVisible, setExitPromptVisible] = useState(false)
  const [grandstandGuideOpen, setGrandstandGuideOpen] = useState(false)
  const [stageOwner, setStageOwner] = useState(STAGE_OWNER_GLOBE)
  const [grandstand3d, setGrandstand3d] = useState(createGrandstand3dState)
  const [grandstand3dDisabled, setGrandstand3dDisabled] = useState(false)
  const [posterPreview, setPosterPreview] = useState(null)
  const posterPreviewOpen = Boolean(posterPreview?.imageUrl)
  const posterPreviewOpenRef = useRef(posterPreviewOpen)

  const closeGrandstandGuide = useCallback(() => {
    setGrandstandGuideOpen(false)
  }, [])

  const pendingStageOwnerRef = useRef(null)
  const stageHandoffRafRef = useRef(0)
  const grandstand3dRef = useRef(grandstand3d)
  const grandstand3dOpenRef = useRef(false)

  const scheduleStageOwner = useCallback((nextOwner) => {
    const handoff = beginStageHandoff(nextOwner)
    pendingStageOwnerRef.current = handoff.pendingOwner
    setStageOwner(handoff.stageOwner)
    if (stageHandoffRafRef.current) cancelAnimationFrame(stageHandoffRafRef.current)
    stageHandoffRafRef.current = requestAnimationFrame(() => {
      stageHandoffRafRef.current = 0
      setStageOwner(completeStageHandoff(pendingStageOwnerRef.current))
      pendingStageOwnerRef.current = null
    })
  }, [])

  const openGrandstand3d = useCallback(
    (seat) => {
      const next = {
        open: true,
        standId: seat?.standId ?? null,
        section: seat?.section ?? null,
        row: seat?.row ?? null,
      }
      grandstand3dRef.current = next
      grandstand3dOpenRef.current = true
      setGrandstand3d(next)
      scheduleStageOwner(STAGE_OWNER_GRANDSTAND_3D)
    },
    [scheduleStageOwner],
  )

  const closeGrandstand3d = useCallback(() => {
    grandstand3dOpenRef.current = false
    grandstand3dRef.current = { ...grandstand3dRef.current, open: false }
    setGrandstand3d((current) => ({ ...current, open: false }))
    scheduleStageOwner(STAGE_OWNER_GLOBE)
  }, [scheduleStageOwner])

  const changeGrandstand3dSeat = useCallback((seat) => {
    setGrandstand3d((current) => {
      const next = { ...current, ...seat, open: true }
      grandstand3dRef.current = next
      return next
    })
  }, [])

  const openPosterPreview = useCallback((preview) => {
    // 同步写入 ref，避免预览刚出现时 ESC / 返回键仍读到旧的 false。
    posterPreviewOpenRef.current = Boolean(preview?.imageUrl)
    setPosterPreview((current) => {
      if (current?.imageUrl && current.imageUrl !== preview?.imageUrl) {
        URL.revokeObjectURL(current.imageUrl)
      }
      return preview?.imageUrl ? preview : null
    })
  }, [])

  const closePosterPreview = useCallback(() => {
    posterPreviewOpenRef.current = false
    setPosterPreview((current) => {
      if (current?.imageUrl) URL.revokeObjectURL(current.imageUrl)
      return null
    })
  }, [])

  const closeDrawer = useCallback(() => {
    // 关闭抽屉时必须清掉看台指南，否则再次打开上海站会自动弹出旧图层。
    if (grandstand3dOpenRef.current) closeGrandstand3d()
    setGrandstandGuideOpen(false)
    selection.closeDrawer()
  }, [closeGrandstand3d, selection])

  const handleSelectCircuit = (circuitId) => {
    // 地球点选与搜索选中都走这里；Web 端 triggerHaptic 为 no-op。
    triggerHaptic('light')
    setGrandstandGuideOpen(false)
    selection.selectCircuit(circuitId)
    globeSelection.focusCircuit(circuitId)
  }

  const circuitSearch = useCircuitSearch({
    circuits: circuitsResource.circuits,
    onSelectCircuit: handleSelectCircuit,
  })
  const circuitCompare = useCircuitCompare({ circuits: circuitsResource.circuits })
  const webglAvailable = useMemo(() => canCreateWebGLContext(), [])
  const globeStageMode = resolveGlobeStageMode({
    webglAvailable,
    renderFailed: globeRenderFailed,
  })
  const webgl3dAvailable = canOfferGrandstand3d({
    webglAvailable,
    globeRenderFailed,
    sessionDisabled: grandstand3dDisabled,
  })

  const handleOpenCompare = () => {
    if (shouldCollapseDrawerOnCompareOpen(isMobile)) {
      closeDrawer()
    }
    closePosterPreview()
    circuitCompare.openCompare()
  }

  const closeCompareOverlay = useCallback(() => {
    closePosterPreview()
    circuitCompare.closeCompare()
  }, [circuitCompare, closePosterPreview])

  const handleLocateCompareCircuit = (circuitId) => {
    if (!circuitId) return
    handleSelectCircuit(circuitId)
    if (isMobile) {
      closeDrawer()
      closeCompareOverlay()
    }
  }

  const searchOpenRef = useRef(circuitSearch.open)
  const compareOpenRef = useRef(circuitCompare.open)
  const drawerOpenRef = useRef(selection.drawerOpen)
  const closeSearchRef = useRef(circuitSearch.closeSearch)
  const closeCompareRef = useRef(closeCompareOverlay)
  const closeDrawerRef = useRef(closeDrawer)
  const closeGrandstandGuideRef = useRef(closeGrandstandGuide)
  const closePosterPreviewRef = useRef(closePosterPreview)
  const grandstandGuideOpenRef = useRef(grandstandGuideOpen)
  const closeGrandstand3dRef = useRef(closeGrandstand3d)
  const lastRootBackAtRef = useRef(null)
  const exitPromptTimerRef = useRef(null)

  const clearExitPrompt = useCallback(() => {
    lastRootBackAtRef.current = null
    setExitPromptVisible(false)
    if (exitPromptTimerRef.current) {
      clearTimeout(exitPromptTimerRef.current)
      exitPromptTimerRef.current = null
    }
  }, [setExitPromptVisible])

  const handleOpenSearch = () => {
    circuitSearch.openSearch()
  }

  const handleOpenDrawer = () => {
    selection.openDrawer()
  }

  useEffect(() => {
    searchOpenRef.current = circuitSearch.open
    compareOpenRef.current = circuitCompare.open
    drawerOpenRef.current = selection.drawerOpen
    closeSearchRef.current = circuitSearch.closeSearch
    closeCompareRef.current = closeCompareOverlay
    closeDrawerRef.current = closeDrawer
    closeGrandstandGuideRef.current = closeGrandstandGuide
    closePosterPreviewRef.current = closePosterPreview
    grandstandGuideOpenRef.current = grandstandGuideOpen
    posterPreviewOpenRef.current = posterPreviewOpen
    closeGrandstand3dRef.current = closeGrandstand3d
    grandstand3dOpenRef.current = grandstand3d.open
    grandstand3dRef.current = grandstand3d
  }, [
    closeCompareOverlay,
    circuitCompare.open,
    circuitSearch.closeSearch,
    circuitSearch.open,
    grandstandGuideOpen,
    posterPreviewOpen,
    selection.drawerOpen,
    closeDrawer,
    closeGrandstandGuide,
    closePosterPreview,
    closeGrandstand3d,
    grandstand3d,
  ])

  useEffect(() => {
    applyNativePlatformAttribute()
    // 前端挂载后再初始化原生壳：设置深色状态栏，并主动隐藏启动页，避免 Android 卡在 splash。
    void initNativeShell()
  }, [])

  useEffect(() => {
    return () => {
      if (stageHandoffRafRef.current) cancelAnimationFrame(stageHandoffRafRef.current)
    }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return undefined

    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return
      const layered = getLayeredEscapeAction({
        grandstand3dOpen: grandstand3dOpenRef.current,
        posterPreviewOpen: posterPreviewOpenRef.current,
        grandstandGuideOpen: grandstandGuideOpenRef.current,
        searchOpen: searchOpenRef.current,
        compareOpen: compareOpenRef.current,
        drawerOpen: drawerOpenRef.current,
      })
      if (layered === 'close-grandstand-3d') {
        event.preventDefault()
        event.stopImmediatePropagation()
        closeGrandstand3dRef.current()
        return
      }
      if (layered === 'close-grandstand-guide') {
        event.preventDefault()
        event.stopImmediatePropagation()
        closeGrandstandGuideRef.current()
        return
      }
      if (layered === 'close-drawer') {
        event.preventDefault()
        event.stopImmediatePropagation()
        closeDrawerRef.current()
        return
      }
      const action = getCompareEscapeAction({
        searchOpen: searchOpenRef.current,
        compareOpen: compareOpenRef.current,
        posterPreviewOpen: posterPreviewOpenRef.current,
      })
      if (action === 'close-poster-preview') {
        event.preventDefault()
        closePosterPreviewRef.current()
        return
      }
      if (action === 'close-compare') {
        event.preventDefault()
        closeCompareRef.current()
      }
    }

    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [])

  useEffect(() => {
    // 统一监听搜索 / 对比 / 抽屉打开状态，覆盖按钮点击与 Ctrl+K / Cmd+K 等入口。
    // 将清理放到宏任务，避免在 effect 里同步 setState 触发级联渲染。
    if (
      !shouldClearAndroidExitPrompt({
        overlayOpen: isAndroidRootOverlayOpen({
          searchOpen: circuitSearch.open,
          compareOpen: circuitCompare.open,
          drawerOpen: selection.drawerOpen,
          grandstandGuideOpen,
          grandstand3dOpen: grandstand3d.open,
          posterPreviewOpen,
        }),
      })
    ) {
      return undefined
    }

    const timeoutId = window.setTimeout(() => {
      clearExitPrompt()
    }, 0)

    return () => window.clearTimeout(timeoutId)
  }, [circuitCompare.open, circuitSearch.open, clearExitPrompt, grandstand3d.open, grandstandGuideOpen, posterPreviewOpen, selection.drawerOpen])

  useEffect(() => {
    return subscribeAppVisibility((visibilityState) => {
      if (
        shouldClearAndroidExitPrompt({
          background: isPageHidden(visibilityState),
        })
      ) {
        clearExitPrompt()
      }
    })
  }, [clearExitPrompt])

  useEffect(() => {
    // 仅 Android 注册单个 backButton；handler 通过 ref 读取最新界面状态，避免闭包过期。
    return subscribeAndroidBackButton(() => {
      const action = getAndroidBackButtonAction({
        searchOpen: searchOpenRef.current,
        compareOpen: compareOpenRef.current,
        grandstandGuideOpen: grandstandGuideOpenRef.current,
        grandstand3dOpen: grandstand3dOpenRef.current,
        posterPreviewOpen: posterPreviewOpenRef.current,
        drawerOpen: drawerOpenRef.current,
        lastRootBackAt: lastRootBackAtRef.current,
        now: Date.now(),
      })

      if (action.clearExitPrompt) {
        clearExitPrompt()
      }

      if (action.type === 'close-search') {
        closeSearchRef.current()
        return
      }

      if (action.type === 'close-poster-preview') {
        closePosterPreviewRef.current()
        return
      }

      if (action.type === 'close-compare') {
        closeCompareRef.current()
        return
      }

      if (action.type === 'close-grandstand-3d') {
        closeGrandstand3dRef.current()
        return
      }

      if (action.type === 'close-grandstand-guide') {
        closeGrandstandGuideRef.current()
        return
      }

      if (action.type === 'close-drawer') {
        closeDrawerRef.current()
        return
      }

      if (action.type === 'exit-app') {
        void exitNativeApp()
        return
      }

      lastRootBackAtRef.current = Date.now()
      setExitPromptVisible(true)
      exitPromptTimerRef.current = setTimeout(() => {
        lastRootBackAtRef.current = null
        setExitPromptVisible(false)
        exitPromptTimerRef.current = null
      }, ANDROID_BACK_EXIT_WINDOW_MS)
    })
  }, [clearExitPrompt])

  const handleBrandClick = (event) => {
    // Web / iOS 继续走 href="/"；Android 本地源 https://localhost 拦截点击，避免整页刷新丢状态。
    if (!shouldHandleBrandLinkInApp()) return
    event.preventDefault()
    circuitSearch.closeSearch()
    closeCompareOverlay()
    closeDrawer()
    globeSelection.resetToInitialView()
    clearExitPrompt()
  }

  const globeFallback = (
    <CircuitListFallback
      circuits={circuitsResource.circuits}
      selectedCircuitId={selection.selectedCircuitId}
      onSelectCircuit={handleSelectCircuit}
    />
  )

  return (
    <main className="appShell">
      <header className="brandRail" aria-label="F1 全球赛道探索器">
        <a className="brand" href="/" aria-label="F1 全球赛道探索器首页" onClick={handleBrandClick}>
          <span className="brandMark" aria-hidden="true" />
          <span>F1 全球赛道探索器</span>
        </a>
        <button className="brandSearchButton" type="button" onClick={handleOpenSearch}>
          搜索
        </button>
      </header>

      <section className="globeStage" aria-label="可交互 3D 地球">
        {shouldMountGlobeCanvas({ globeStageMode, stageOwner }) ? (
          <GlobeErrorBoundary fallback={globeFallback} onError={() => setGlobeRenderFailed(true)}>
            <GlobeScene
              circuits={circuitsResource.circuits}
              selectedCircuitId={selection.selectedCircuitId}
              focusedCircuitId={globeSelection.focusedCircuitId}
              hoveredCircuitId={globeSelection.hoveredCircuitId}
              compareCircuitIds={circuitCompare.compareIds}
              suppressTooltips={circuitCompare.open || circuitSearch.open}
              onHoverCircuit={globeSelection.setHoveredCircuitId}
              onSelectCircuit={handleSelectCircuit}
              onUserControlGlobe={globeSelection.releaseFocusForUserControl}
              onRenderFailure={() => setGlobeRenderFailed(true)}
            />
          </GlobeErrorBoundary>
        ) : globeStageMode === 'webgl' && stageOwner === STAGE_OWNER_NONE ? null : (
          globeFallback
        )}
      </section>

      {shouldMountGrandstand3dCanvas({ stageOwner, grandstand3dOpen: grandstand3d.open }) ? (
        <Grandstand3DErrorBoundary
          onError={closeGrandstand3d}
          fallback={
            <div className="grandstand3dOverlay" role="alert">
              <p>3D 视野暂不可用，已回到 2D 看台图。</p>
              <button type="button" onClick={closeGrandstand3d}>
                返回 2D 看台图
              </button>
            </div>
          }
        >
          <Suspense fallback={<div className="grandstand3dOverlay" role="status">正在加载 3D 看台视野…</div>}>
            <Grandstand3DView
              circuitId={selection.selectedCircuitId || 'shanghai'}
              standId={grandstand3d.standId}
              section={grandstand3d.section}
              row={grandstand3d.row}
              onChangeSeat={changeGrandstand3dSeat}
              onClose={closeGrandstand3d}
              onContextLostTwice={() => {
                setGrandstand3dDisabled(true)
                closeGrandstand3d()
              }}
            />
          </Suspense>
        </Grandstand3DErrorBoundary>
      ) : null}

      <CircuitDrawer
        circuit={tabResources.selectedCircuit}
        open={selection.drawerOpen}
        activeTab={selection.activeDrawerTab}
        onTabChange={selection.setActiveDrawerTab}
        onClose={closeDrawer}
        compareIds={circuitCompare.compareIds}
        grandstandGuideOpen={grandstandGuideOpen}
        onOpenGrandstandGuide={() => setGrandstandGuideOpen(true)}
        onCloseGrandstandGuide={closeGrandstandGuide}
        onOpenGrandstand3d={openGrandstand3d}
        webgl3dAvailable={webgl3dAvailable}
        grandstand3dDisabled={grandstand3dDisabled}
        grandstand3dOpen={grandstand3d.open}
        onToggleCompare={circuitCompare.toggleCompareCircuit}
        onOpenCompare={handleOpenCompare}
      />

      <CircuitCompareModal
        open={circuitCompare.open}
        circuits={circuitsResource.circuits}
        compareIds={circuitCompare.compareIds}
        leftCircuit={circuitCompare.leftCircuit}
        rightCircuit={circuitCompare.rightCircuit}
        leftHistory={circuitCompare.leftHistory}
        rightHistory={circuitCompare.rightHistory}
        leftCalendar={circuitCompare.leftCalendar}
        rightCalendar={circuitCompare.rightCalendar}
        isMobile={isMobile}
        onClose={closeCompareOverlay}
        onSwap={circuitCompare.swapCompareCircuits}
        onClear={() => {
          closePosterPreview()
          circuitCompare.clearCompare()
        }}
        onSlotChange={circuitCompare.setSlotCircuit}
        onLocate={handleLocateCompareCircuit}
        onOpenPosterPreview={openPosterPreview}
      />

      <ComparePosterPreview
        open={posterPreviewOpen}
        imageUrl={posterPreview?.imageUrl}
        hint={posterPreview?.hint}
        leftCircuit={posterPreview?.leftCircuit}
        rightCircuit={posterPreview?.rightCircuit}
        onClose={closePosterPreview}
      />

      <CircuitSearchModal
        open={circuitSearch.open}
        query={circuitSearch.query}
        results={circuitSearch.results}
        highlightedIndex={circuitSearch.highlightedIndex}
        shortcutLabel={circuitSearch.shortcutLabel}
        onQueryChange={circuitSearch.setQuery}
        onClearQuery={circuitSearch.clearQuery}
        onHighlight={circuitSearch.highlightResult}
        onSelect={circuitSearch.selectCircuit}
        onClose={circuitSearch.closeSearch}
        onCompositionStart={() => circuitSearch.setComposing(true)}
        onCompositionEnd={() => circuitSearch.setComposing(false)}
        onKeyDown={circuitSearch.handleKeyDown}
        showShortcut={!isMobile}
      />

      <BottomStatusBar
        circuitCount={circuitsResource.circuits.length}
        selectedCircuit={tabResources.selectedCircuit}
        dataSource={circuitsResource.statusSnapshot.dataSource}
        connectionStatus={circuitsResource.statusSnapshot.connectionStatus}
        drawerOpen={selection.drawerOpen}
        onSelectedClick={handleOpenDrawer}
        onSearchClick={handleOpenSearch}
        searchShortcutLabel={circuitSearch.shortcutLabel}
      />

      {exitPromptVisible &&
      !isAndroidRootOverlayOpen({
        searchOpen: circuitSearch.open,
        compareOpen: circuitCompare.open,
        drawerOpen: selection.drawerOpen,
        grandstandGuideOpen,
        grandstand3dOpen: grandstand3d.open,
        posterPreviewOpen,
      }) ? (
        <div className="androidExitPrompt" role="status" aria-live="polite">
          {ANDROID_BACK_EXIT_PROMPT}
        </div>
      ) : null}
    </main>
  )
}

export default App
