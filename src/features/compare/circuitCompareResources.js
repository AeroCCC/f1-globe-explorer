import { CURRENT_SEASON, CURRENT_SEASON_LABEL } from '../circuits/circuitSeed'
import { detailSeed } from '../circuits/detailSeed'

const settledStatuses = ['ready', 'empty', 'loading']

export function shouldLoadCompareResource(resourcesByCircuit, circuitId, resourceKey) {
  if (!circuitId || !resourceKey) return false
  return !settledStatuses.includes(resourcesByCircuit[circuitId]?.[resourceKey]?.status)
}

export function mergeCompareResource(resourcesByCircuit, circuitId, resourceKey, resource) {
  return {
    ...resourcesByCircuit,
    [circuitId]: {
      ...resourcesByCircuit[circuitId],
      [resourceKey]: resource,
    },
  }
}

export function createCompareResourceLoading(resourceKey) {
  return {
    status: 'loading',
    title: '正在加载',
    message: resourceKey === 'calendar' ? `${CURRENT_SEASON_LABEL}赛历读取中。` : '历史战绩读取中。',
  }
}

export function createCompareResourceError(error) {
  return {
    status: 'error',
    title: '加载失败',
    message: error instanceof Error ? error.message : '对比数据读取失败',
  }
}

export function hasHistoryContent(history) {
  if (!history || typeof history !== 'object') return false

  return ['recentWinners', 'constructorWins', 'driverWins', 'records'].some(
    (key) => Array.isArray(history[key]) && history[key].length > 0,
  )
}

export function resolveCompareHistory(circuit, apiHistory) {
  if (hasHistoryContent(apiHistory)) {
    return {
      status: 'ready',
      recentWinners: apiHistory.recentWinners ?? [],
      constructorWins: apiHistory.constructorWins ?? [],
      driverWins: apiHistory.driverWins ?? [],
      records: apiHistory.records ?? [],
    }
  }

  const seedHistory = circuit?.circuitId ? detailSeed[circuit.circuitId]?.history : null
  if (hasHistoryContent(seedHistory)) {
    return {
      status: 'ready',
      recentWinners: seedHistory.recentWinners ?? [],
      constructorWins: seedHistory.constructorWins ?? [],
      driverWins: seedHistory.driverWins ?? [],
      records: seedHistory.records ?? [],
    }
  }

  return {
    status: 'empty',
    title: '暂无历史数据',
    message: '该赛道暂无可用的历史战绩。',
  }
}

export function resolveCompareCalendar(circuit, apiCalendar) {
  if (apiCalendar && (apiCalendar.round || apiCalendar.raceDate || apiCalendar.dateRange)) {
    return {
      status: 'ready',
      season: apiCalendar.season ?? CURRENT_SEASON,
      round: apiCalendar.round ?? circuit?.seasonRound ?? '待公布',
      raceName: apiCalendar.raceName ?? circuit?.displayGrandPrixName ?? '待公布',
      dateRange: apiCalendar.dateRange ?? '待公布',
      raceDate: apiCalendar.raceDate ?? '待公布',
      location: apiCalendar.location ?? formatCircuitLocation(circuit),
      raceStatus: apiCalendar.raceStatus ?? '待确认',
    }
  }

  const seedCalendar = circuit?.circuitId ? detailSeed[circuit.circuitId]?.calendar : null
  if (seedCalendar) {
    return {
      status: 'ready',
      ...seedCalendar,
    }
  }

  if (!circuit) {
    return {
      status: 'empty',
      title: '暂无赛历',
      message: `请选择赛道后查看 ${CURRENT_SEASON_LABEL}赛期。`,
    }
  }

  return {
    status: 'ready',
    season: CURRENT_SEASON,
    round: circuit.seasonRound ?? '待公布',
    raceName: circuit.displayGrandPrixName,
    dateRange: '待公布',
    raceDate: '待公布',
    location: formatCircuitLocation(circuit),
    raceStatus: '待确认',
  }
}

function formatCircuitLocation(circuit) {
  if (!circuit) return '待公布'
  return `${circuit.displayCountry ?? circuit.country ?? ''}，${circuit.city ?? ''}`.replace(/^，|，$/g, '') || '待公布'
}
