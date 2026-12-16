import { describe, expect, it } from 'vitest'
import { getCircuitCalendar } from '../../../server/services/circuitService.js'
import { circuitSeed } from './circuitSeed.js'
import { detailSeed } from './detailSeed.js'

const official2026Calendar = [
  ['albert_park', 1, '2026-03-06 至 2026-03-08', '2026-03-08', '澳大利亚，墨尔本'],
  ['shanghai', 2, '2026-03-13 至 2026-03-15', '2026-03-15', '中国，上海'],
  ['suzuka', 3, '2026-03-27 至 2026-03-29', '2026-03-29', '日本，铃鹿'],
  ['miami', 4, '2026-05-01 至 2026-05-03', '2026-05-03', '美国，迈阿密加登斯'],
  ['gilles_villeneuve', 5, '2026-05-22 至 2026-05-24', '2026-05-24', '加拿大，蒙特利尔'],
  ['monaco', 6, '2026-06-05 至 2026-06-07', '2026-06-07', '摩纳哥，摩纳哥'],
  ['barcelona_catalunya', 7, '2026-06-12 至 2026-06-14', '2026-06-14', '西班牙，蒙特梅洛'],
  ['red_bull_ring', 8, '2026-06-26 至 2026-06-28', '2026-06-28', '奥地利，施皮尔贝格'],
  ['silverstone', 9, '2026-07-03 至 2026-07-05', '2026-07-05', '英国，银石'],
  ['spa', 10, '2026-07-17 至 2026-07-19', '2026-07-19', '比利时，斯帕'],
  ['hungaroring', 11, '2026-07-24 至 2026-07-26', '2026-07-26', '匈牙利，布达佩斯'],
  ['zandvoort', 12, '2026-08-21 至 2026-08-23', '2026-08-23', '荷兰，赞德沃特'],
  ['monza', 13, '2026-09-04 至 2026-09-06', '2026-09-06', '意大利，蒙扎'],
  ['madring', 14, '2026-09-11 至 2026-09-13', '2026-09-13', '西班牙，马德里'],
  ['baku', 15, '2026-09-24 至 2026-09-26', '2026-09-26', '阿塞拜疆，巴库'],
  ['sepang', 16, '2026-10-02 至 2026-10-04', '2026-10-04', '马来西亚，雪邦'],
  ['marina_bay', 17, '2026-10-09 至 2026-10-11', '2026-10-11', '新加坡，新加坡'],
  ['cota', 18, '2026-10-23 至 2026-10-25', '2026-10-25', '美国，奥斯汀'],
  ['hermanos_rodriguez', 19, '2026-10-30 至 2026-11-01', '2026-11-01', '墨西哥，墨西哥城'],
  ['interlagos', 20, '2026-11-06 至 2026-11-08', '2026-11-08', '巴西，圣保罗'],
  ['las_vegas', 21, '2026-11-19 至 2026-11-21', '2026-11-21', '美国，拉斯维加斯'],
  ['lusail', 22, '2026-11-27 至 2026-11-29', '2026-11-29', '卡塔尔，卢赛尔'],
  ['yas_marina', 23, '2026-12-04 至 2026-12-06', '2026-12-06', '阿联酋，阿布扎比'],
]

describe('2026 season calendar consistency', () => {
  it('gives every current circuit a completed calendar that matches the official round and dates', () => {
    expect(official2026Calendar).toHaveLength(circuitSeed.length)

    for (const [circuitId, round, dateRange, raceDate, location] of official2026Calendar) {
      const circuit = circuitSeed.find((item) => item.circuitId === circuitId)
      const calendar = detailSeed[circuitId]?.calendar
      const apiCalendar = getCircuitCalendar(circuitId)

      expect(circuit, circuitId).toBeTruthy()
      expect(circuit.seasonRound).toBe(round)
      expect(calendar).toMatchObject({
        season: 2026,
        round,
        raceName: circuit.displayGrandPrixName,
        dateRange,
        raceDate,
        location,
        raceStatus: '已完赛',
      })
      expect(apiCalendar.data).toMatchObject({
        circuitId,
        round,
        dateRange,
        raceDate,
        raceStatus: '已完赛',
      })
      expect(apiCalendar.meta.source).toBe('static-seed')
    }
  })
})
