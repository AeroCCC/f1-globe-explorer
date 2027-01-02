// 对比页轮廓指标：长度差用轮廓实测，弯角密度用 seed 弯角 / seed 长度，避免估计误差。

export function seedCornerDensity(circuit) {
  const turns = Number(circuit?.turns)
  const lengthKm = Number(circuit?.lengthKm)
  if (!Number.isFinite(turns) || !Number.isFinite(lengthKm) || lengthKm <= 0) return null
  return turns / lengthKm
}

export function formatKmFromMeters(meters, digits = 3) {
  if (!Number.isFinite(meters)) return '—'
  return `${(meters / 1000).toFixed(digits)} 公里`
}

export function formatRatio(value) {
  if (!Number.isFinite(value)) return '—'
  return `${(value * 100).toFixed(1)}%`
}

export function formatDensity(value) {
  if (!Number.isFinite(value)) return '—'
  return `${value.toFixed(2)} /km`
}

export function formatSignedKmFromMeters(deltaM) {
  if (!Number.isFinite(deltaM)) return '—'
  if (deltaM === 0) return '持平'
  const km = deltaM / 1000
  return `${km > 0 ? '+' : ''}${km.toFixed(3)} 公里`
}

export function buildLayoutCompareMetrics(leftCircuit, rightCircuit, leftLayout, rightLayout) {
  const leftLengthM = Number.isFinite(leftLayout?.measuredLengthM) ? leftLayout.measuredLengthM : null
  const rightLengthM = Number.isFinite(rightLayout?.measuredLengthM) ? rightLayout.measuredLengthM : null
  const leftStraight = Number.isFinite(leftLayout?.stats?.straightRatio) ? leftLayout.stats.straightRatio : null
  const rightStraight = Number.isFinite(rightLayout?.stats?.straightRatio) ? rightLayout.stats.straightRatio : null
  const leftDensity = seedCornerDensity(leftCircuit)
  const rightDensity = seedCornerDensity(rightCircuit)

  return {
    measuredLength: {
      left: leftLengthM,
      right: rightLengthM,
      delta: Number.isFinite(leftLengthM) && Number.isFinite(rightLengthM) ? leftLengthM - rightLengthM : null,
    },
    straightRatio: {
      left: leftStraight,
      right: rightStraight,
      delta:
        Number.isFinite(leftStraight) && Number.isFinite(rightStraight) ? leftStraight - rightStraight : null,
    },
    cornerDensity: {
      left: leftDensity,
      right: rightDensity,
      delta: Number.isFinite(leftDensity) && Number.isFinite(rightDensity) ? leftDensity - rightDensity : null,
    },
  }
}
