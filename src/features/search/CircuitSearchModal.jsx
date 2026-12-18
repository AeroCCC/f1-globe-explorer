import { useEffect, useRef } from 'react'
import { scrollSearchResultIntoView } from '../app-state/useCircuitSearch'

function getResultText(circuit) {
  const title = circuit.displayName || circuit.chineseName || circuit.name || circuit.circuitId
  const meta = [
    circuit.shortDisplayGrandPrixName || circuit.displayGrandPrixName || circuit.shortGrandPrixName || circuit.grandPrixName,
    circuit.displayCountry || circuit.country,
    circuit.city,
  ]
    .filter(Boolean)
    .join(' · ')

  return { title, meta }
}

export function CircuitSearchModal({
  open,
  query = '',
  results = [],
  highlightedIndex = 0,
  shortcutLabel = 'Ctrl+K',
  onQueryChange,
  onClearQuery,
  onHighlight,
  onSelect,
  onClose,
  onCompositionStart,
  onCompositionEnd,
  onKeyDown,
  showShortcut = true,
}) {
  const inputRef = useRef(null)
  const activeItemRef = useRef(null)
  const activeIndex = results.length ? Math.min(Math.max(highlightedIndex, 0), results.length - 1) : -1
  const activeCircuitId = activeIndex >= 0 ? results[activeIndex]?.circuitId : ''

  useEffect(() => {
    if (!open) return
    scrollSearchResultIntoView(activeItemRef.current)
  }, [activeCircuitId, highlightedIndex, open])

  if (!open) return null

  const handleClearQuery = () => {
    onClearQuery?.()
    inputRef.current?.focus()
  }

  return (
    <div
      className="circuitSearchBackdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose?.()
      }}
    >
      <div
        className="circuitSearchModal"
        role="dialog"
        aria-modal="true"
        aria-label="搜索赛道"
        onKeyDown={onKeyDown}
      >
        <div className="circuitSearchHeader">
          <p>搜索赛道</p>
          <div className="circuitSearchHeaderActions">
            {showShortcut ? <span className="circuitSearchShortcut">{shortcutLabel}</span> : null}
            <button className="circuitSearchClose" type="button" onClick={() => onClose?.()} aria-label="关闭搜索">
              关闭
            </button>
          </div>
        </div>

        <div className="circuitSearchForm">
          <input
            ref={inputRef}
            id="circuit-search-input"
            className="circuitSearchInput"
            value={query}
            placeholder="赛道、大奖赛、国家、城市或站次"
            aria-label="搜索赛道"
            aria-autocomplete="list"
            aria-controls="circuit-search-results"
            aria-activedescendant={activeCircuitId ? `circuit-search-option-${activeCircuitId}` : undefined}
            role="combobox"
            aria-expanded="true"
            autoFocus
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => onQueryChange?.(event.target.value)}
            onCompositionStart={onCompositionStart}
            onCompositionEnd={onCompositionEnd}
          />
        </div>

        {results.length ? (
          <ul id="circuit-search-results" className="circuitSearchResults" role="listbox" aria-label="赛道搜索结果">
            {results.map((circuit, index) => {
              const text = getResultText(circuit)
              const active = index === activeIndex

              return (
                <li key={circuit.circuitId}>
                  <button
                    id={`circuit-search-option-${circuit.circuitId}`}
                    ref={active ? activeItemRef : null}
                    className={active ? 'circuitSearchOption isActive' : 'circuitSearchOption'}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onMouseEnter={() => onHighlight?.(index)}
                    onClick={() => onSelect?.(circuit.circuitId)}
                  >
                    <span className="circuitSearchBadge">{circuit.seasonRound}</span>
                    <span className="circuitSearchOptionText">
                      <strong>{text.title}</strong>
                      {text.meta ? <span>{text.meta}</span> : null}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <div className="circuitSearchEmpty">
            <p>没有找到匹配的赛道</p>
            <button className="circuitSearchClear" type="button" onClick={handleClearQuery}>
              清空关键词
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
