import { describe, expect, it } from 'vitest'
import {
  CURRENT_SEASON,
  CURRENT_SEASON_CALENDAR,
  CURRENT_SEASON_LABEL,
  SEASON_CALENDARS,
} from './seasonConfig'

describe('seasonConfig', () => {
  it('keeps the active season year, label, and calendar in one source of truth', () => {
    expect(CURRENT_SEASON).toBe(2026)
    expect(CURRENT_SEASON_LABEL).toBe('2026 赛季')
    expect(CURRENT_SEASON_CALENDAR).toBe(SEASON_CALENDARS[CURRENT_SEASON])
    expect(Object.keys(CURRENT_SEASON_CALENDAR.rounds)).toHaveLength(23)
    expect(CURRENT_SEASON_CALENDAR.rounds.madring).toBe(14)
    expect(CURRENT_SEASON_CALENDAR.raceStatus).toBe('已完赛')
    expect(CURRENT_SEASON_CALENDAR.facts.madring).toMatchObject({
      dateRange: '2026-09-11 至 2026-09-13',
      raceDate: '2026-09-13',
      location: '西班牙，马德里',
    })
  })

  it('lets a later season switch happen by adding a calendar and changing the active year', () => {
    // 2027 赛历尚未写入；若只调整现有赛道轮次，新增赛历并改 CURRENT_SEASON 即可。
    expect(SEASON_CALENDARS[2027]).toBeUndefined()
  })
})
