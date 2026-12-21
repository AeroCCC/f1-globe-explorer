import { GlobeScene } from './globe/GlobeScene'
import { useCircuitTabResources } from './features/app-state/useCircuitTabResources'
import { useCircuitsResource } from './features/app-state/useCircuitsResource'
import { useCircuitSearch } from './features/app-state/useCircuitSearch'
import { useGlobeSelection } from './features/app-state/useGlobeSelection'
import { useSelectedCircuit } from './features/app-state/useSelectedCircuit'
import { useViewportMode } from './features/app-state/useViewportMode'
import { CircuitDrawer } from './features/drawer/CircuitDrawer'
import { CircuitSearchModal } from './features/search/CircuitSearchModal'
import { BottomStatusBar } from './features/status/BottomStatusBar'
import './App.css'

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

  const handleSelectCircuit = (circuitId) => {
    selection.selectCircuit(circuitId)
    globeSelection.focusCircuit(circuitId)
  }

  const circuitSearch = useCircuitSearch({
    circuits: circuitsResource.circuits,
    onSelectCircuit: handleSelectCircuit,
  })

  return (
    <main className="appShell">
      <header className="brandRail" aria-label="F1 全球赛道探索器">
        <a className="brand" href="/" aria-label="F1 全球赛道探索器首页">
          <span className="brandMark" aria-hidden="true" />
          <span>F1 全球赛道探索器</span>
        </a>
        <button className="brandSearchButton" type="button" onClick={circuitSearch.openSearch}>
          搜索
        </button>
      </header>

      <section className="globeStage" aria-label="可交互 3D 地球">
        <GlobeScene
          circuits={circuitsResource.circuits}
          selectedCircuitId={selection.selectedCircuitId}
          focusedCircuitId={globeSelection.focusedCircuitId}
          hoveredCircuitId={globeSelection.hoveredCircuitId}
          onHoverCircuit={globeSelection.setHoveredCircuitId}
          onSelectCircuit={handleSelectCircuit}
          onUserControlGlobe={globeSelection.releaseFocusForUserControl}
        />
      </section>

      <CircuitDrawer
        circuit={tabResources.selectedCircuit}
        open={selection.drawerOpen}
        activeTab={selection.activeDrawerTab}
        onTabChange={selection.setActiveDrawerTab}
        onClose={selection.closeDrawer}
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
        onSelectedClick={selection.openDrawer}
        onSearchClick={circuitSearch.openSearch}
        searchShortcutLabel={circuitSearch.shortcutLabel}
      />
    </main>
  )
}

export default App
