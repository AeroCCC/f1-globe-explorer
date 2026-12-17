import { describe, expect, it } from 'vitest'
import {
  clampHighlightedIndex,
  getCircuitSearchKeyAction,
  getCircuitSearchOpenAfterShortcut,
  getCircuitSearchShortcutLabel,
  getCircuitSearchStateAfterQueryChange,
  getNextHighlightedIndex,
  isCircuitSearchImeBlocked,
  isCircuitSearchToggleShortcut,
  preventCircuitSearchShortcutDefault,
  scrollSearchResultIntoView,
} from './useCircuitSearch'

const results = [{ circuitId: 'albert_park' }, { circuitId: 'shanghai' }, { circuitId: 'suzuka' }]

describe('circuit search keyboard state', () => {
  it('toggles on Ctrl+K and Cmd+K and prevents the browser shortcut', () => {
    let prevented = false
    const ctrlK = {
      key: 'k',
      ctrlKey: true,
      preventDefault() {
        prevented = true
      },
    }

    expect(isCircuitSearchToggleShortcut(ctrlK)).toBe(true)
    expect(preventCircuitSearchShortcutDefault(ctrlK)).toBe(true)
    expect(prevented).toBe(true)
    expect(preventCircuitSearchShortcutDefault({ key: 'K', metaKey: true, preventDefault() {} })).toBe(true)
    expect(isCircuitSearchToggleShortcut({ code: 'KeyK', key: 'Unidentified', metaKey: true })).toBe(true)
    expect(isCircuitSearchToggleShortcut({ key: 'k' })).toBe(false)
    expect(isCircuitSearchToggleShortcut({ key: 'k', ctrlKey: true, shiftKey: true })).toBe(false)
    expect(isCircuitSearchToggleShortcut({ key: 'k', metaKey: true, altKey: true })).toBe(false)
    expect(isCircuitSearchToggleShortcut({ key: 'k', ctrlKey: true, repeat: true })).toBe(false)
    expect(getCircuitSearchOpenAfterShortcut(false)).toBe(true)
    expect(getCircuitSearchOpenAfterShortcut(true)).toBe(false)
    expect(getCircuitSearchShortcutLabel('MacIntel')).toBe('⌘K')
    expect(getCircuitSearchShortcutLabel('iPhone')).toBe('⌘K')
    expect(getCircuitSearchShortcutLabel('Win32')).toBe('Ctrl+K')
    expect(getCircuitSearchShortcutLabel('Linux x86_64')).toBe('Ctrl+K')
  })

  it('resets the highlight when the query changes and cycles with wrap-around', () => {
    expect(getCircuitSearchStateAfterQueryChange(' 新加坡 ')).toEqual({
      query: ' 新加坡 ',
      highlightedIndex: 0,
    })

    let index = 0
    index = getNextHighlightedIndex(index, results.length, 'down')
    expect(index).toBe(1)
    index = getNextHighlightedIndex(index, results.length, 'down')
    expect(index).toBe(2)
    index = getNextHighlightedIndex(index, results.length, 'down')
    expect(index).toBe(0)
    index = getNextHighlightedIndex(index, results.length, 'up')
    expect(index).toBe(2)

    const state = { highlightedIndex: 2, isComposing: false }
    expect(getCircuitSearchKeyAction(state, { key: 'ArrowDown' }, results)).toEqual({
      type: 'highlight',
      highlightedIndex: 0,
    })
    expect(getCircuitSearchKeyAction({ highlightedIndex: 0, isComposing: false }, { key: 'ArrowUp' }, results)).toEqual({
      type: 'highlight',
      highlightedIndex: 2,
    })
    expect(clampHighlightedIndex(8, 3)).toBe(2)
  })

  it('selects the highlighted circuit on Enter and closes on Escape', () => {
    expect(getCircuitSearchKeyAction({ highlightedIndex: 1, isComposing: false }, { key: 'Enter' }, results)).toEqual({
      type: 'select',
      circuitId: 'shanghai',
    })
    expect(getCircuitSearchKeyAction({ highlightedIndex: 0, isComposing: false }, { key: 'Enter' }, [])).toEqual({
      type: 'noop',
    })
    expect(getCircuitSearchKeyAction({ highlightedIndex: 0, isComposing: false }, { key: 'Escape' }, results)).toEqual({
      type: 'close',
    })
    expect(getCircuitSearchKeyAction({ highlightedIndex: 0, isComposing: false }, { key: 'ArrowDown' }, [])).toEqual({
      type: 'noop',
    })
  })

  it('ignores Enter, Escape, and arrows while an IME composition is active', () => {
    const composingEvents = [
      { key: 'Enter', isComposing: true },
      { key: 'Enter', keyCode: 229 },
      { key: 'Enter', nativeEvent: { isComposing: true } },
      { key: 'Escape', isComposing: true },
      { key: 'Escape', nativeEvent: { keyCode: 229 } },
      { key: 'ArrowDown', keyCode: 229 },
      { key: 'ArrowUp', nativeEvent: { isComposing: true } },
    ]

    for (const event of composingEvents) {
      expect(getCircuitSearchKeyAction({ highlightedIndex: 1, isComposing: false }, event, results).type).toBe('ignore')
    }

    expect(isCircuitSearchImeBlocked({ key: 'Enter' }, true)).toBe(true)
    expect(
      getCircuitSearchKeyAction({ highlightedIndex: 1, isComposing: true }, { key: 'Enter', keyCode: 13 }, results).type,
    ).toBe('ignore')
    expect(
      getCircuitSearchKeyAction({ highlightedIndex: 1, isComposing: true }, { key: 'Escape' }, results).type,
    ).toBe('ignore')
    expect(
      getCircuitSearchKeyAction({ highlightedIndex: 1, isComposing: true }, { key: 'ArrowDown' }, results).type,
    ).toBe('ignore')
    expect(
      getCircuitSearchKeyAction({ highlightedIndex: 1, isComposing: true }, { key: 'ArrowUp' }, results).type,
    ).toBe('ignore')
  })

  it('scrolls the highlighted result into the nearest visible position', () => {
    const calls = []
    scrollSearchResultIntoView({
      scrollIntoView(options) {
        calls.push(options)
      },
    })
    scrollSearchResultIntoView(null)
    scrollSearchResultIntoView({})

    expect(calls).toEqual([{ block: 'nearest' }])
  })
})
