import { getCircuitRating } from './circuitRatings'

export const MAX_COMPARE_CIRCUITS = 2

export function toggleCompareCircuit(compareIds = [], circuitId) {
  if (!circuitId) return [...compareIds]

  if (compareIds.includes(circuitId)) {
    return compareIds.filter((id) => id !== circuitId)
  }

  if (compareIds.length < MAX_COMPARE_CIRCUITS) {
    return [...compareIds, circuitId]
  }

  return [compareIds[0], circuitId]
}

export function setSlotCircuit(compareIds = [], slotIndex, circuitId) {
  if (!circuitId || (slotIndex !== 0 && slotIndex !== 1)) {
    return [...compareIds]
  }

  const nextIds = [compareIds[0] ?? null, compareIds[1] ?? null]
  const otherIndex = slotIndex === 0 ? 1 : 0

  if (nextIds[otherIndex] === circuitId) {
    nextIds[otherIndex] = nextIds[slotIndex]
    nextIds[slotIndex] = circuitId
    return nextIds.filter(Boolean)
  }

  nextIds[slotIndex] = circuitId
  return nextIds.filter(Boolean)
}

export function swapCompareCircuits(compareIds = []) {
  if (compareIds.length < 2) return [...compareIds]
  return [compareIds[1], compareIds[0]]
}

export function clearCompareIds() {
  return []
}

export function getNumericDelta(left, right, digits) {
  if (!Number.isFinite(left) || !Number.isFinite(right)) return null
  const delta = left - right
  return Number.isInteger(digits) ? Number(delta.toFixed(digits)) : delta
}

export function getRelativeBarRatios(left, right) {
  const safeLeft = Number.isFinite(left) ? Math.max(left, 0) : 0
  const safeRight = Number.isFinite(right) ? Math.max(right, 0) : 0
  const max = Math.max(safeLeft, safeRight)

  if (max === 0) {
    return { left: 0, right: 0 }
  }

  return {
    left: safeLeft / max,
    right: safeRight / max,
  }
}

export function getSharedAndUniqueTags(leftTags = [], rightTags = []) {
  const left = Array.isArray(leftTags) ? leftTags : []
  const right = Array.isArray(rightTags) ? rightTags : []
  const rightSet = new Set(right)
  const leftSet = new Set(left)

  return {
    shared: left.filter((tag) => rightSet.has(tag)),
    leftOnly: left.filter((tag) => !rightSet.has(tag)),
    rightOnly: right.filter((tag) => !leftSet.has(tag)),
  }
}

export function getRatingDelta(leftLevel, rightLevel) {
  if (!Number.isFinite(leftLevel) || !Number.isFinite(rightLevel)) return null
  return leftLevel - rightLevel
}

export function getCompareEscapeAction({ searchOpen = false, compareOpen = false, posterPreviewOpen = false } = {}) {
  // 预览层盖在对比弹窗之上，ESC 先关预览，避免一次按键把两层一起关掉。
  if (posterPreviewOpen) return 'close-poster-preview'
  if (searchOpen) return 'ignore'
  if (compareOpen) return 'close-compare'
  return 'none'
}

export function shouldCollapseDrawerOnCompareOpen(isMobile) {
  return isMobile === true
}

function attachRating(circuit) {
  if (!circuit) return null
  return {
    ...circuit,
    rating: getCircuitRating(circuit.circuitId),
  }
}

export function buildCircuitCompareModel(leftCircuit, rightCircuit) {
  const left = attachRating(leftCircuit)
  const right = attachRating(rightCircuit)
  const leftRating = left?.rating
  const rightRating = right?.rating

  return {
    left,
    right,
    length: {
      left: left?.lengthKm ?? null,
      right: right?.lengthKm ?? null,
      delta: right ? getNumericDelta(left?.lengthKm, right.lengthKm, 3) : null,
      bars: getRelativeBarRatios(left?.lengthKm, right?.lengthKm),
    },
    turns: {
      left: left?.turns ?? null,
      right: right?.turns ?? null,
      delta: right ? getNumericDelta(left?.turns, right.turns) : null,
      bars: getRelativeBarRatios(left?.turns, right?.turns),
    },
    firstGrandPrix: {
      left: left?.firstGrandPrix ?? null,
      right: right?.firstGrandPrix ?? null,
      delta: right ? getNumericDelta(left?.firstGrandPrix, right.firstGrandPrix) : null,
    },
    overtakingDifficulty: {
      left: leftRating?.overtakingDifficulty ?? null,
      right: rightRating?.overtakingDifficulty ?? null,
      delta: rightRating
        ? getRatingDelta(leftRating?.overtakingDifficulty?.level, rightRating.overtakingDifficulty.level)
        : null,
    },
    safetyCarProbability: {
      left: leftRating?.safetyCarProbability ?? null,
      right: rightRating?.safetyCarProbability ?? null,
      delta: rightRating
        ? getRatingDelta(leftRating?.safetyCarProbability?.level, rightRating.safetyCarProbability.level)
        : null,
    },
    tags: right
      ? getSharedAndUniqueTags(left?.tags, right.tags)
      : { shared: [], leftOnly: left?.tags ?? [], rightOnly: [] },
  }
}
