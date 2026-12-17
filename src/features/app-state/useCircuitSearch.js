import { useEffect, useMemo, useRef, useState } from 'react'
import { searchCircuits } from '../search/circuitSearch'

const NAVIGATION_KEYS = new Set(['Enter', 'Escape', 'ArrowDown', 'ArrowUp'])

export function getCircuitSearchShortcutLabel(platform = '') {
  return /mac|iphone|ipad|ipod/i.test(String(platform)) ? '⌘K' : 'Ctrl+K'
}

export function readCircuitSearchShortcutLabel(navigatorLike = globalThis.navigator) {
  if (!navigatorLike) return getCircuitSearchShortcutLabel('')
  return getCircuitSearchShortcutLabel(`${navigatorLike.platform ?? ''} ${navigatorLike.userAgent ?? ''}`)
}

export function isCircuitSearchToggleShortcut(event) {
  if (!event || event.repeat || event.altKey || event.shiftKey) return false
  if (!(event.ctrlKey || event.metaKey)) return false
  const key = typeof event.key === 'string' ? event.key.toLowerCase() : ''
  return key === 'k' || event.code === 'KeyK'
}

export function preventCircuitSearchShortcutDefault(event) {
  if (!isCircuitSearchToggleShortcut(event) || typeof event.preventDefault !== 'function') return false
  event.preventDefault()
  return true
}

export function getCircuitSearchOpenAfterShortcut(open) {
  return !open
}

export function isCircuitSearchImeBlocked(event, isComposing = false) {
  if (isComposing) return true
  if (!event) return false
  const nativeEvent = event.nativeEvent
  return Boolean(
    event.isComposing ||
      nativeEvent?.isComposing ||
      event.keyCode === 229 ||
      nativeEvent?.keyCode === 229,
  )
}

export function getCircuitSearchStateAfterQueryChange(query) {
  return {
    query: query ?? '',
    highlightedIndex: 0,
  }
}

export function clampHighlightedIndex(index, resultCount) {
  if (resultCount <= 0) return 0
  const normalized = Number.isFinite(index) ? index : 0
  return Math.min(Math.max(normalized, 0), resultCount - 1)
}

export function getNextHighlightedIndex(currentIndex, resultCount, direction) {
  if (resultCount <= 0) return 0
  const current = clampHighlightedIndex(currentIndex, resultCount)
  if (direction === 'up') return (current - 1 + resultCount) % resultCount
  return (current + 1) % resultCount
}

export function getCircuitSearchKeyAction(state, event, results = []) {
  const key = event?.key
  if (NAVIGATION_KEYS.has(key) && isCircuitSearchImeBlocked(event, state?.isComposing)) {
    return { type: 'ignore' }
  }

  if (key === 'ArrowDown' || key === 'ArrowUp') {
    if (!results.length) return { type: 'noop' }
    return {
      type: 'highlight',
      highlightedIndex: getNextHighlightedIndex(state?.highlightedIndex ?? 0, results.length, key === 'ArrowUp' ? 'up' : 'down'),
    }
  }

  if (key === 'Enter') {
    if (!results.length) return { type: 'noop' }
    const index = clampHighlightedIndex(state?.highlightedIndex ?? 0, results.length)
    const circuitId = results[index]?.circuitId
    if (!circuitId) return { type: 'noop' }
    return { type: 'select', circuitId }
  }

  if (key === 'Escape') return { type: 'close' }
  return { type: 'none' }
}

export function scrollSearchResultIntoView(element) {
  if (!element || typeof element.scrollIntoView !== 'function') return
  element.scrollIntoView({ block: 'nearest' })
}

export function useCircuitSearch({ circuits = [], onSelectCircuit } = {}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [highlightedIndex, setHighlightedIndex] = useState(0)
  const [isComposing, setIsComposing] = useState(false)
  const openRef = useRef(open)
  const onSelectCircuitRef = useRef(onSelectCircuit)

  useEffect(() => {
    openRef.current = open
  }, [open])

  useEffect(() => {
    onSelectCircuitRef.current = onSelectCircuit
  }, [onSelectCircuit])

  const results = useMemo(() => searchCircuits(circuits, query), [circuits, query])

  useEffect(() => {
    if (typeof window === 'undefined') return undefined

    const onKeyDown = (event) => {
      if (!preventCircuitSearchShortcutDefault(event)) return
      if (openRef.current) {
        setOpen(false)
        return
      }

      const nextQuery = getCircuitSearchStateAfterQueryChange('')
      setQuery(nextQuery.query)
      setHighlightedIndex(nextQuery.highlightedIndex)
      setIsComposing(false)
      setOpen(true)
    }

    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [])

  const openSearch = () => {
    if (!openRef.current) {
      const nextQuery = getCircuitSearchStateAfterQueryChange('')
      setQuery(nextQuery.query)
      setHighlightedIndex(nextQuery.highlightedIndex)
      setIsComposing(false)
    }
    setOpen(true)
  }

  const closeSearch = () => setOpen(false)

  const selectCircuit = (circuitId) => {
    if (!circuitId) return
    onSelectCircuitRef.current?.(circuitId)
    setOpen(false)
  }

  const setSearchQuery = (nextQuery) => {
    const nextState = getCircuitSearchStateAfterQueryChange(nextQuery)
    setQuery(nextState.query)
    setHighlightedIndex(nextState.highlightedIndex)
  }

  const handleKeyDown = (event) => {
    const action = getCircuitSearchKeyAction({ highlightedIndex, isComposing }, event, results)
    if (action.type === 'ignore' || action.type === 'none' || action.type === 'noop') return
    event.preventDefault?.()

    if (action.type === 'highlight') {
      setHighlightedIndex(action.highlightedIndex)
      return
    }

    if (action.type === 'select') {
      selectCircuit(action.circuitId)
      return
    }

    if (action.type === 'close') setOpen(false)
  }

  return {
    open,
    query,
    results,
    highlightedIndex,
    shortcutLabel: readCircuitSearchShortcutLabel(),
    openSearch,
    closeSearch,
    setQuery: setSearchQuery,
    clearQuery: () => setSearchQuery(''),
    setComposing: setIsComposing,
    highlightResult: setHighlightedIndex,
    handleKeyDown,
    selectCircuit,
  }
}
