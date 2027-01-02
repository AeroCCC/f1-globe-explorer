import { describe, expect, it } from 'vitest'
import { circuitSeed } from '../circuits/circuitSeed'
import { detailSeed } from '../circuits/detailSeed'
import {
  createCompareResourceLoading,
  hasHistoryContent,
  resolveCompareCalendar,
  resolveCompareHistory,
  shouldLoadCompareResource,
} from './circuitCompareResources'

const marinaBay = circuitSeed.find((circuit) => circuit.circuitId === 'marina_bay')
const monaco = circuitSeed.find((circuit) => circuit.circuitId === 'monaco')

describe('circuit compare resources', () => {
  it('loads a resource only when the cache is missing or previously failed', () => {
    expect(shouldLoadCompareResource({}, 'monaco', 'history')).toBe(true)
    expect(
      shouldLoadCompareResource({ monaco: { history: { status: 'ready' } } }, 'monaco', 'history'),
    ).toBe(false)
    expect(
      shouldLoadCompareResource({ monaco: { history: { status: 'loading' } } }, 'monaco', 'history'),
    ).toBe(false)
    expect(
      shouldLoadCompareResource({ monaco: { history: { status: 'error' } } }, 'monaco', 'history'),
    ).toBe(true)
  })

  it('treats empty winner lists as missing history content', () => {
    expect(hasHistoryContent(null)).toBe(false)
    expect(hasHistoryContent({ recentWinners: [], constructorWins: [], driverWins: [], records: [] })).toBe(false)
    expect(hasHistoryContent({ recentWinners: [['2025', '车手', '车队']] })).toBe(true)
  })

  it('falls back to static history and then to an explicit empty state', () => {
    expect(resolveCompareHistory(marinaBay, detailSeed.marina_bay.history).status).toBe('ready')
    expect(resolveCompareHistory(monaco, null)).toMatchObject({
      status: 'empty',
      title: '暂无历史数据',
    })
    expect(resolveCompareHistory(monaco, { recentWinners: [], constructorWins: [], driverWins: [], records: [] })).toMatchObject({
      status: 'empty',
      title: '暂无历史数据',
    })
  })

  it('falls back to the static 2026 calendar when the API payload is missing', () => {
    const calendar = resolveCompareCalendar(monaco, null)

    expect(calendar).toMatchObject({
      status: 'ready',
      season: 2026,
      round: 6,
      raceName: '摩纳哥大奖赛',
    })
  })

  it('creates a loading placeholder for in-flight compare fetches', () => {
    expect(createCompareResourceLoading('history')).toMatchObject({
      status: 'loading',
      title: '正在加载',
    })
    expect(createCompareResourceLoading('calendar').message).toBe('2026 赛季赛历读取中。')
  })
})
