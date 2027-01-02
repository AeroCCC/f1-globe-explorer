// 按 2026 官方三日参考价做预算分档；筛选只影响高亮，不删掉看台几何。
export const BUDGET_FILTERS = [
  { id: 'all', label: '全部' },
  { id: 'grass-500', label: '¥500 内草地' },
  { id: 'under-2000', label: '¥2,000 内' },
  { id: 'over-2000', label: '¥2,000+' },
]

export function matchesBudget(stand, budgetId) {
  const price = stand?.priceBand?.threeDay
  if (!Number.isFinite(price) || !budgetId || budgetId === 'all') return true
  if (budgetId === 'grass-500') return stand.category === 'grass' && price <= 500
  if (budgetId === 'under-2000') return price <= 2000
  if (budgetId === 'over-2000') return price > 2000
  return true
}

export function filterGrandstandsByBudget(stands, budgetId) {
  return (stands ?? []).filter((stand) => matchesBudget(stand, budgetId))
}

export function createGrandstandViewState() {
  return { selectedId: null, budgetId: 'all' }
}

export function selectGrandstand(state, standId) {
  return { ...state, selectedId: standId }
}

// 点到被预算置灰的看台时，先回到「全部」，避免同一看台同时 selected + dimmed。
export function selectGrandstandFromMap(state, stand) {
  if (!stand) return state
  if (!matchesBudget(stand, state.budgetId)) {
    return { budgetId: 'all', selectedId: stand.id }
  }
  return { ...state, selectedId: stand.id }
}

// 选中预算档后，若当前看台不匹配则聚焦该档第一个看台。
export function selectBudgetAndFocus(state, budgetId, stands) {
  const matches = filterGrandstandsByBudget(stands, budgetId)
  const selectedStillMatched = matches.some((stand) => stand.id === state.selectedId)
  return {
    budgetId,
    selectedId: selectedStillMatched ? state.selectedId : (matches[0]?.id ?? null),
  }
}

export function getGrandstandVisualState({ stand, selectedId, budgetId }) {
  const matched = matchesBudget(stand, budgetId)
  return {
    matched,
    selected: stand.id === selectedId,
    dimmed: budgetId !== 'all' && !matched,
  }
}

export function canOpenGrandstand3d(stand, { webglAvailable = false, sessionDisabled = false } = {}) {
  return Boolean(stand?.view3d) && webglAvailable === true && sessionDisabled !== true
}
