const TEXT_FIELDS = [
  'displayName',
  'chineseName',
  'name',
  'displayGrandPrixName',
  'shortDisplayGrandPrixName',
  'grandPrixName',
  'shortGrandPrixName',
  'displayCountry',
  'country',
  'city',
]

const EXACT_RANK = 0
const PREFIX_RANK = 1
const SUBSTRING_RANK = 2

function fieldText(value) {
  if (value == null) return ''
  return String(value).trim().toLowerCase()
}

function compareSeasonRound(left, right) {
  return (Number(left?.seasonRound) || 0) - (Number(right?.seasonRound) || 0)
}

export function parseSeasonRoundQuery(query) {
  const compact = String(query ?? '').trim().toLowerCase().replace(/\s+/g, '')
  const match = compact.match(/^(?:r(\d+)|第(\d+)站|(\d+))$/)
  if (!match) return null

  const round = Number(match[1] || match[2] || match[3])
  if (!Number.isInteger(round) || round <= 0) return null
  return round
}

function rankCircuit(circuit, query) {
  let rank = null
  const round = parseSeasonRoundQuery(query)

  if (round != null && Number(circuit?.seasonRound) === round) {
    rank = EXACT_RANK
  }

  const circuitId = fieldText(circuit?.circuitId)
  if (circuitId && circuitId === query) {
    rank = EXACT_RANK
  }

  for (const field of TEXT_FIELDS) {
    const value = fieldText(circuit?.[field])
    if (!value || !value.includes(query)) continue
    const fieldRank = value.startsWith(query) ? PREFIX_RANK : SUBSTRING_RANK
    rank = rank == null ? fieldRank : Math.min(rank, fieldRank)
  }

  if (circuitId && circuitId.includes(query)) {
    const idRank = circuitId === query ? EXACT_RANK : SUBSTRING_RANK
    rank = rank == null ? idRank : Math.min(rank, idRank)
  }

  return rank
}

export function searchCircuits(circuits, query = '') {
  if (!Array.isArray(circuits)) return []

  const normalizedQuery = String(query ?? '').trim().toLowerCase()
  const byRound = [...circuits].sort(compareSeasonRound)
  if (!normalizedQuery) return byRound

  return byRound
    .map((circuit) => ({ circuit, rank: rankCircuit(circuit, normalizedQuery) }))
    .filter((entry) => entry.rank != null)
    .sort((left, right) => left.rank - right.rank || compareSeasonRound(left.circuit, right.circuit))
    .map((entry) => entry.circuit)
}
