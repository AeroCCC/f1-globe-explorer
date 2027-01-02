const SCORE_KEYS = ['overtakingView', 'photoSpot', 'shelter', 'beginnerFriendly']
const PITFALL_CONFIDENCE = new Set(['verified', 'community', 'unverified'])
const DATA_STATUS = new Set(['mock', 'verified'])
const CATEGORIES = new Set(['grandstand', 'grandstand_section', 'grass'])
const VIEW3D_KINDS = new Set(['grandstand', 'grass'])
const VIEW3D_SIDES = new Set(['left', 'right'])
const VIEW3D_CONFIDENCE = new Set(['verified', 'verified-2004', 'community', 'approx'])
const GRASS_SLOPE_LEVELS = new Set(['bottom', 'middle', 'top'])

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
  if (stand.view3d != null) validateView3d(stand.view3d, pointCount, errors, `${path}.view3d`)
}

function validateConfidenceMap(confidence, errors, path) {
  if (confidence == null) return
  if (typeof confidence !== 'object') {
    errors.push(`${path} 必须是对象`)
    return
  }
  for (const [key, value] of Object.entries(confidence)) {
    if (!VIEW3D_CONFIDENCE.has(value)) errors.push(`${path}.${key} confidence 非法`)
  }
}

function validateView3d(view3d, pointCount, errors, path) {
  if (!view3d || typeof view3d !== 'object') {
    errors.push(`${path} 必须是对象`)
    return
  }
  if (!VIEW3D_KINDS.has(view3d.kind)) errors.push(`${path}.kind 必须是 grandstand 或 grass`)
  if (!VIEW3D_SIDES.has(view3d.side)) errors.push(`${path}.side 必须是 left 或 right`)
  validateRange(view3d.anchorRange, pointCount, errors, `${path}.anchorRange`)
  if (!isFiniteNumber(view3d.setbackMeters) || view3d.setbackMeters < 8 || view3d.setbackMeters > 80) {
    errors.push(`${path}.setbackMeters 超出范围`)
  }
  if (!isFiniteNumber(view3d.baseElevation)) errors.push(`${path}.baseElevation 必须是数字`)
  if (!view3d.roof || typeof view3d.roof.enabled !== 'boolean') errors.push(`${path}.roof.enabled 必填`)
  if (view3d.kind === 'grass') {
    if (!Array.isArray(view3d.slopeLevels) || view3d.slopeLevels.some((level) => !GRASS_SLOPE_LEVELS.has(level))) {
      errors.push(`${path}.slopeLevels 必须是 bottom/middle/top`)
    }
  } else {
    if (!view3d.rows || !Number.isInteger(view3d.rows.min) || !Number.isInteger(view3d.rows.max) || view3d.rows.min < 1 || view3d.rows.max < view3d.rows.min) {
      errors.push(`${path}.rows 必须是合法排数范围`)
    }
    if (!isFiniteNumber(view3d.riserHeight) || view3d.riserHeight <= 0) errors.push(`${path}.riserHeight 必须为正数`)
    if (!isFiniteNumber(view3d.treadDepth) || view3d.treadDepth <= 0) errors.push(`${path}.treadDepth 必须为正数`)
  }
  if (!Array.isArray(view3d.sections) || view3d.sections.length === 0) errors.push(`${path}.sections 不能为空`)
  if (!Array.isArray(view3d.screens)) errors.push(`${path}.screens 必须是数组`)
  if (!view3d.defaultView || view3d.defaultView.section == null || view3d.defaultView.row == null) {
    errors.push(`${path}.defaultView 必填`)
  }
  validateConfidenceMap(view3d.confidence, errors, `${path}.confidence`)
}

function validateView3dDefaults(defaults, pointCount, errors) {
  if (defaults == null) return
  if (typeof defaults !== 'object') {
    errors.push('view3dDefaults 必须是对象')
    return
  }
  if (!isFiniteNumber(defaults.eyeHeightSeatedM) || defaults.eyeHeightSeatedM <= 0) {
    errors.push('view3dDefaults.eyeHeightSeatedM 必须为正数')
  }
  if (!isFiniteNumber(defaults.eyeHeightStandingM) || defaults.eyeHeightStandingM <= 0) {
    errors.push('view3dDefaults.eyeHeightStandingM 必须为正数')
  }
  if (typeof defaults.disclaimer3d !== 'string' || !defaults.disclaimer3d.trim()) {
    errors.push('view3dDefaults.disclaimer3d 必填')
  }
  const profile = defaults.elevationProfile
  if (profile != null) {
    if (!isFiniteNumber(profile.peakElevationM)) errors.push('view3dDefaults.elevationProfile.peakElevationM 必须是数字')
    if (profile.confidence != null && !VIEW3D_CONFIDENCE.has(profile.confidence)) {
      errors.push('view3dDefaults.elevationProfile.confidence 非法')
    }
    if (Number.isInteger(pointCount)) {
      for (const key of ['climbStartIndex', 'peakIndex', 'fallEndIndex']) {
        if (profile[key] != null && (!Number.isInteger(profile[key]) || profile[key] < 0 || profile[key] >= pointCount)) {
          errors.push(`view3dDefaults.elevationProfile.${key} 超出轮廓点数`)
        }
      }
    }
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
  validateView3dDefaults(pack.view3dDefaults, pointCount, errors)
  if (!Array.isArray(pack.grandstands) || pack.grandstands.length === 0) {
    errors.push('grandstands 不能为空')
  } else {
    pack.grandstands.forEach((stand, index) => validateGrandstand(stand, index, pointCount, errors))
  }
  return { ok: errors.length === 0, errors }
}

export { SCORE_KEYS }
