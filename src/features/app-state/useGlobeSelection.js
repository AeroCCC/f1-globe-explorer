import { useState } from 'react'
import { getNextFocusedCircuitId } from '../../globe/globeFocus'

export function getGlobeSelectionStateAfterAction(currentFocusedCircuitId, action) {
  return getNextFocusedCircuitId(currentFocusedCircuitId, action)
}

export function useGlobeSelection({ initialFocusedCircuitId = 'marina_bay' } = {}) {
  const [focusedCircuitId, setFocusedCircuitId] = useState(initialFocusedCircuitId)
  const [hoveredCircuitId, setHoveredCircuitId] = useState(null)

  const focusCircuit = (circuitId) => {
    setFocusedCircuitId((currentFocusedCircuitId) =>
      getGlobeSelectionStateAfterAction(currentFocusedCircuitId, { type: 'select-circuit', circuitId }),
    )
  }

  const releaseFocusForUserControl = () => {
    setFocusedCircuitId((currentFocusedCircuitId) =>
      getGlobeSelectionStateAfterAction(currentFocusedCircuitId, { type: 'user-control-start' }),
    )
  }

  const resetToInitialView = () => {
    // 品牌回首页时把地球重新聚焦到初始赛道，避免 Android 本地源整页刷新。
    setFocusedCircuitId(initialFocusedCircuitId)
    setHoveredCircuitId(null)
  }

  return {
    focusedCircuitId,
    hoveredCircuitId,
    setHoveredCircuitId,
    focusCircuit,
    releaseFocusForUserControl,
    resetToInitialView,
  }
}
