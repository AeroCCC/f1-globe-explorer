import { describe, expect, it } from 'vitest'
import {
  CURRENT_SEASON,
  CURRENT_SEASON_CALENDAR,
  CURRENT_SEASON_LABEL,
  SEASON_CALENDARS,
  getSeasonCalendar,
} from './seasonConfig'

describe('seasonConfig', () => {
  it('keeps the active season year, label, and calendar in one source of truth', () => {
    expect(CURRENT_SEASON).toBe(2026)
    expect(CURRENT_SEASON_LABEL).toBe('2026 赛季')
    expect(CURRENT_SEASON_CALENDAR).toBe(SEASON_CALENDARS[CURRENT_SEASON])
    expect(getSeasonCalendar()).toBe(CURRENT_SEASON_CALENDAR)
    expect(Object.keys(CURRENT_SEASON_CALENDAR.rounds)).toHaveLength(23)
    expect(CURRENT_SEASON_CALENDAR.rounds.madring).toBe(14)
    expect(CURRENT_SEASON_CALENDAR.facts.madring).toMatchObject({
      dateRange: '2026-09-11 至 2026-09-13',
      raceDate: '2026-09-13',
      location: '西班牙，马德里',
    })
  })

  it('lets a later season switch happen by adding a calendar and changing the active year', () => {
    // 2027 赛历尚未写入；切换时只需新增 SEASON_CALENDARS[2027] 并改 CURRENT_SEASON。
    expect(SEASON_CALENDARS[2027]).toBeUndefined()
    expect(() => getSeasonCalendar(2027)).toThrow('Missing season calendar for 2027')
  })
})
