const SCORE_KEYS = ['overtakingView', 'photoSpot', 'shelter', 'beginnerFriendly']
const PITFALL_CONFIDENCE = new Set(['verified', 'community', 'unverified'])
const DATA_STATUS = new Set(['mock', 'verified'])
const CATEGORIES = new Set(['grandstand', 'grandstand_section', 'grass'])

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value)
}

function isPoint(value) {
  return Array.isArray(value) && value.length === 2 && value.every(isFiniteNumber)
}

function validateRange(range, pointCount, errors, path) {
  if (!Array.isArray(range) || range.length !== 2 || !range.every((item) => Number.isInteger(item))) {
    errors.push(`${path} 必须是 [start, end] 整数索引`)
    return
  }
  const [start, end] = range
  if (start < 0 || end < 0) {
    errors.push(`${path} 索引不能为负`)
  }
  if (Number.isInteger(pointCount) && (start >= pointCount || end >= pointCount)) {
    errors.push(`${path} 索引超出轮廓点数 ${pointCount}`)
  }
}

function validateScores(scores, errors, path) {
  if (!scores || typeof scores !== 'object') {
    errors.push(`${path} 缺少四维评分`)
    return
  }
  for (const key of SCORE_KEYS) {
    const value = scores[key]
    if (value == null) continue
    if (!isFiniteNumber(value) || value < 1 || value > 5) {
      errors.push(`${path}.${key} 必须是 1–5 或 null`)
    }
  }
}

function validatePitfalls(pitfalls, errors, path) {
  if (!Array.isArray(pitfalls)) {
    errors.push(`${path} 必须是数组`)
    return
  }
  pitfalls.forEach((item, index) => {
    if (!item || typeof item.text !== 'string' || !item.text.trim()) {
      errors.push(`${path}[${index}] 缺少 text`)
    }
    if (!PITFALL_CONFIDENCE.has(item?.confidence)) {
      errors.push(`${path}[${index}] confidence 非法`)
    }
  })
}

function validateGrandstand(stand, index, pointCount, errors) {
  const path = `grandstands[${index}]`
  if (!stand || typeof stand !== 'object') {
    errors.push(`${path} 必须是对象`)
    return
  }
  if (typeof stand.id !== 'string' || !stand.id) errors.push(`${path}.id 必填`)
  if (typeof stand.name !== 'string' || !stand.name) errors.push(`${path}.name 必填`)
  if (!CATEGORIES.has(stand.category)) errors.push(`${path}.category 非法`)
  if (!isPoint(stand.anchor)) errors.push(`${path}.anchor 必须是米制坐标`)
  const polygons = getStandPolygons(stand)
  if (!polygons.length || polygons.some((polygon) => polygon.length < 3 || !polygon.every(isPoint))) {
    errors.push(`${path}.shape 必须是至少 3 点的 polygon 或 multipolygon`)
  }
  if (!Array.isArray(stand.visibleSegmentRange) || stand.visibleSegmentRange.length === 0) {
    errors.push(`${path}.visibleSegmentRange 不能为空`)
  } else {
    stand.visibleSegmentRange.forEach((range, rangeIndex) => {
      validateRange(range, pointCount, errors, `${path}.visibleSegmentRange[${rangeIndex}]`)
    })
  }
  validateScores(stand.scores, errors, `${path}.scores`)
  validatePitfalls(stand.pitfalls, errors, `${path}.pitfalls`)
  if (!stand.priceBand || stand.priceBand.currency !== 'CNY' || !isFiniteNumber(stand.priceBand.threeDay)) {
    errors.push(`${path}.priceBand 必须包含 2026 三日参考价`)
  }
}

export function getStandPolygons(stand) {
  if (stand?.shape?.type === 'multipolygon' && Array.isArray(stand.shape.polygons)) {
    return stand.shape.polygons
  }
  if (stand?.shape?.type === 'polygon' && Array.isArray(stand.shape.points)) {
    return [stand.shape.points]
  }
  return []
}

export function validateGrandstandsPack(pack, { pointCount } = {}) {
  const errors = []
  if (!pack || typeof pack !== 'object') {
    return { ok: false, errors: ['看台数据必须是对象'] }
  }
  if (pack.schemaVersion !== 1) errors.push('schemaVersion 必须为 1')
  if (typeof pack.circuitId !== 'string' || !pack.circuitId) errors.push('circuitId 必填')
  if (pack.coordinateSystem !== 'layout-enu-meters') errors.push('coordinateSystem 必须是 layout-enu-meters')
  if (!DATA_STATUS.has(pack.dataStatus)) errors.push('dataStatus 必须是 mock 或 verified')
  if (typeof pack.disclaimer !== 'string' || !pack.disclaimer.trim()) errors.push('disclaimer 必填')
  if (!pack.transport || typeof pack.transport.metro !== 'string') errors.push('transport.metro 必填')
  if (!Array.isArray(pack.grandstands) || pack.grandstands.length === 0) {
    errors.push('grandstands 不能为空')
  } else {
    pack.grandstands.forEach((stand, index) => validateGrandstand(stand, index, pointCount, errors))
  }
  return { ok: errors.length === 0, errors }
}

export { SCORE_KEYS }
