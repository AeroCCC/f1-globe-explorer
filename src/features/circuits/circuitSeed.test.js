import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { circuitSeed, CURRENT_SEASON } from './circuitSeed'
import { CURRENT_SEASON_CALENDAR, CURRENT_SEASON_LABEL, SEASON_CALENDARS } from './seasonConfig'

const requiredFields = [
  'circuitId',
  'name',
  'grandPrixName',
  'shortGrandPrixName',
  'country',
  'city',
  'region',
  'latitude',
  'longitude',
  'trackType',
  'lengthKm',
  'turns',
  'firstGrandPrix',
  'isCurrentSeason',
  'seasonRound',
  'tags',
  'overview',
  'characteristics',
]

const official2026Rounds = {
  albert_park: 1,
  shanghai: 2,
  suzuka: 3,
  miami: 4,
  gilles_villeneuve: 5,
  monaco: 6,
  barcelona_catalunya: 7,
  red_bull_ring: 8,
  silverstone: 9,
  spa: 10,
  hungaroring: 11,
  zandvoort: 12,
  monza: 13,
  madring: 14,
  baku: 15,
  sepang: 16,
  marina_bay: 17,
  cota: 18,
  hermanos_rodriguez: 19,
  interlagos: 20,
  las_vegas: 21,
  lusail: 22,
  yas_marina: 23,
}

const official2026CircuitOrder = Object.entries(official2026Rounds)
  .sort((left, right) => left[1] - right[1])
  .map(([circuitId]) => circuitId)

describe('circuitSeed', () => {
  it('contains the current official 2026 race circuits used by the globe', () => {
    expect(CURRENT_SEASON).toBe(2026)
    expect(circuitSeed).toHaveLength(23)
    expect(circuitSeed.map((circuit) => circuit.circuitId)).toEqual(official2026CircuitOrder)
    expect(circuitSeed.map((circuit) => circuit.circuitId)).not.toContain('bahrain')
    expect(circuitSeed.map((circuit) => circuit.circuitId)).not.toContain('jeddah')
  })

  it('assigns seasonRound from an explicit round table instead of array index', () => {
    const source = readFileSync(new URL('./circuitSeed.js', import.meta.url), 'utf8')
    const seasonSource = readFileSync(new URL('./seasonConfig.js', import.meta.url), 'utf8')

    expect(seasonSource).toMatch(/SEASON_CALENDARS/)
    expect(source).toMatch(/CURRENT_SEASON_CALENDAR/)
    expect(source).not.toMatch(/seasonRound:\s*index\s*\+\s*1/)
    expect(CURRENT_SEASON_LABEL).toBe('2026 赛季')
    expect(CURRENT_SEASON_CALENDAR.rounds).toEqual(official2026Rounds)
    expect(SEASON_CALENDARS[2026].year).toBe(2026)

    for (const circuit of circuitSeed) {
      expect(circuit.seasonRound).toBe(official2026Rounds[circuit.circuitId])
    }

    expect(new Set(circuitSeed.map((circuit) => circuit.seasonRound))).toEqual(
      new Set(official2026CircuitOrder.map((_, index) => index + 1)),
    )
  })

  it('places the Bahrain Grand Prix at Sepang and Singapore at round 17', () => {
    expect(circuitSeed.find((circuit) => circuit.circuitId === 'sepang')).toMatchObject({
      seasonRound: 16,
      name: 'Sepang International Circuit',
      grandPrixName: 'Bahrain Grand Prix in Malaysia',
      displayGrandPrixName: '巴林大奖赛（马来西亚）',
      shortDisplayGrandPrixName: '巴林站（雪邦）',
      country: 'Malaysia',
      displayCountry: '马来西亚',
      city: 'Sepang',
      latitude: 2.76083,
      longitude: 101.738,
      lengthKm: 5.543,
      isCurrentSeason: true,
    })
    expect(circuitSeed.find((circuit) => circuit.circuitId === 'marina_bay')?.seasonRound).toBe(17)
  })

  it('defines complete and unique circuit records for marker rendering', () => {
    const ids = new Set()

    for (const circuit of circuitSeed) {
      for (const field of requiredFields) {
        expect(circuit, `${circuit.circuitId} missing ${field}`).toHaveProperty(field)
      }

      expect(ids.has(circuit.circuitId)).toBe(false)
      ids.add(circuit.circuitId)
      expect(circuit.latitude).toBeGreaterThanOrEqual(-90)
      expect(circuit.latitude).toBeLessThanOrEqual(90)
      expect(circuit.longitude).toBeGreaterThanOrEqual(-180)
      expect(circuit.longitude).toBeLessThanOrEqual(180)
      expect(circuit.lengthKm).toBeGreaterThan(0)
      expect(circuit.turns).toBeGreaterThan(0)
      expect(circuit.seasonRound).toBeGreaterThan(0)
      expect(circuit.tags.length).toBeGreaterThan(0)
      expect(circuit.characteristics.length).toBeGreaterThan(0)
    }
  })

  it('keeps Marina Bay as the default selected circuit', () => {
    expect(circuitSeed.find((circuit) => circuit.circuitId === 'marina_bay')).toMatchObject({
      name: 'Marina Bay Street Circuit',
      displayName: '滨海湾街道赛道',
      grandPrixName: 'Singapore Grand Prix',
      displayGrandPrixName: '新加坡大奖赛',
      shortDisplayGrandPrixName: '新加坡站',
      displayCountry: '新加坡',
      latitude: 1.2914,
      longitude: 103.864,
      lengthKm: 4.940,
    })
  })

  it('provides localized display content for every visible circuit field', () => {
    for (const circuit of circuitSeed) {
      expect(circuit.displayName).toMatch(/[\u4e00-\u9fff]/)
      expect(circuit.displayGrandPrixName).toMatch(/[\u4e00-\u9fff]/)
      expect(circuit.shortDisplayGrandPrixName).toMatch(/[\u4e00-\u9fff]/)
      expect(circuit.displayCountry).toMatch(/[\u4e00-\u9fff]/)
      expect(circuit.trackTypeLabel).toMatch(/[\u4e00-\u9fff]/)
      expect(circuit.tags.every((tag) => /[\u4e00-\u9fff]/.test(tag))).toBe(true)
      expect(circuit.overview).toMatch(/[\u4e00-\u9fff]/)
      expect(circuit.characteristics.every(([label, value]) => /[\u4e00-\u9fff]/.test(label + value))).toBe(true)
    }
  })
})
