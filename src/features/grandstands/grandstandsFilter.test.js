import { describe, expect, it } from 'vitest'
import shanghaiPack from './data/shanghai.json'
import {
  createGrandstandViewState,
  filterGrandstandsByBudget,
  getGrandstandVisualState,
  selectBudgetAndFocus,
  selectGrandstand,
  selectGrandstandFromMap,
} from './grandstandsFilter.js'

const stands = shanghaiPack.grandstands

describe('grandstand budget filter interaction', () => {
  it('filters grass under 500, stands within 2000, and premium stands above 2000', () => {
    expect(filterGrandstandsByBudget(stands, 'grass-500').map((stand) => stand.id)).toEqual([
      'shanghai-grass-c',
      'shanghai-grass-f',
      'shanghai-grass-j',
    ])
    expect(filterGrandstandsByBudget(stands, 'under-2000').map((stand) => stand.id)).toEqual([
      'shanghai-e',
      'shanghai-h',
      'shanghai-k',
      'shanghai-grass-c',
      'shanghai-grass-f',
      'shanghai-grass-j',
    ])
    expect(filterGrandstandsByBudget(stands, 'over-2000').map((stand) => stand.id)).toEqual([
      'shanghai-a-platinum',
      'shanghai-a-high',
      'shanghai-a-low',
      'shanghai-b',
    ])
  })

  it('focuses the first matching stand when the current selection falls outside the budget', () => {
    const selectedB = selectGrandstand(createGrandstandViewState(), 'shanghai-b')
    const grassView = selectBudgetAndFocus(selectedB, 'grass-500', stands)

    expect(grassView).toEqual({
      budgetId: 'grass-500',
      selectedId: 'shanghai-grass-c',
    })

    const keepGrass = selectBudgetAndFocus(
      { selectedId: 'shanghai-grass-j', budgetId: 'grass-500' },
      'under-2000',
      stands,
    )
    expect(keepGrass.selectedId).toBe('shanghai-grass-j')
  })

  it('highlights matched stands and dims the rest after a budget is chosen', () => {
    const grass = stands.find((stand) => stand.id === 'shanghai-grass-c')
    const platinum = stands.find((stand) => stand.id === 'shanghai-a-platinum')

    expect(getGrandstandVisualState({ stand: grass, selectedId: 'shanghai-grass-c', budgetId: 'grass-500' })).toEqual({
      matched: true,
      selected: true,
      dimmed: false,
    })
    expect(getGrandstandVisualState({ stand: platinum, selectedId: 'shanghai-grass-c', budgetId: 'grass-500' })).toEqual({
      matched: false,
      selected: false,
      dimmed: true,
    })
  })

  it('resets the budget filter when a dimmed stand is selected so it is never both selected and dimmed', () => {
    const platinum = stands.find((stand) => stand.id === 'shanghai-a-platinum')
    const next = selectGrandstandFromMap({ selectedId: 'shanghai-grass-c', budgetId: 'grass-500' }, platinum)

    expect(next).toEqual({ budgetId: 'all', selectedId: 'shanghai-a-platinum' })
    expect(getGrandstandVisualState({ stand: platinum, selectedId: next.selectedId, budgetId: next.budgetId })).toEqual({
      matched: true,
      selected: true,
      dimmed: false,
    })
  })
})
