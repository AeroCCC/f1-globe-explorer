import { describe, expect, it } from 'vitest'
import shanghaiLayout from '../circuit-layouts/data/shanghai.json'
import {
  countPolygonPolylineIntersections,
  polygonSelfIntersects,
  segmentsIntersect,
} from '../circuit-layouts/circuitLayoutMath.js'
import { getStandPolygons } from './grandstandsSchema.js'
import shanghaiPack from './data/shanghai.json'

const OFFICIAL_IDS = [
  'shanghai-a-platinum',
  'shanghai-a-high',
  'shanghai-a-low',
  'shanghai-b',
  'shanghai-e',
  'shanghai-h',
  'shanghai-k',
  'shanghai-grass-c',
  'shanghai-grass-f',
  'shanghai-grass-j',
]

const OFFICIAL_THREE_DAY = {
  'shanghai-a-platinum': 4680,
  'shanghai-a-high': 3280,
  'shanghai-a-low': 2580,
  'shanghai-b': 2180,
  'shanghai-e': 1580,
  'shanghai-h': 1680,
  'shanghai-k': 1680,
  'shanghai-grass-c': 480,
  'shanghai-grass-f': 480,
  'shanghai-grass-j': 480,
}

describe('shanghai grandstand facts', () => {
  it('records the official 2026 zones and does not invent L or B grass', () => {
    const ids = shanghaiPack.grandstands.map((stand) => stand.id)
    const names = shanghaiPack.grandstands.map((stand) => stand.name).join(' ')
    const blob = JSON.stringify(shanghaiPack)

    expect(shanghaiPack.dataStatus).toBe('verified')
    expect(ids).toEqual(OFFICIAL_IDS)
    expect(ids).toHaveLength(10)
    expect(names).not.toMatch(/L\s*看台|L\s*草地|B\s*区草地|B草地/)
    expect(blob).not.toMatch(/shanghai-grass-l|shanghai-l|grandstand-l/)
    expect(blob).not.toMatch(/白金|金区|High Gold|Low Silver/)
  })

  it('keeps 2026 official three-day prices and the 2027 ticketing disclaimer', () => {
    for (const stand of shanghaiPack.grandstands) {
      expect(stand.priceBand.threeDay).toBe(OFFICIAL_THREE_DAY[stand.id])
      expect(stand.priceBand.note).toContain('2027 久事体育官方开票为准')
      expect(stand.visibleSegmentRange.length).toBeGreaterThan(0)
      expect(stand.pitfalls.length).toBeGreaterThan(0)
      expect(stand.pitfalls.every((item) => ['verified', 'community', 'unverified'].includes(item.confidence))).toBe(true)
    }

    expect(shanghaiPack.transport.metro).toContain('花桥')
    expect(shanghaiPack.transport.exitTips.join(' ')).toContain('白银路')
    expect(shanghaiPack.disclaimer).toContain('2027 久事体育官方开票为准')
  })

  it('keeps every Shanghai stand polygon simple and clear of the track polyline', () => {
    for (const stand of shanghaiPack.grandstands) {
      for (const polygon of getStandPolygons(stand)) {
        expect(polygonSelfIntersects(polygon), `${stand.id} 自交`).toBe(false)
        expect(
          countPolygonPolylineIntersections(polygon, shanghaiLayout.points),
          `${stand.id} 与赛道相交`,
        ).toBe(0)
      }
    }
  })

  it('places K opposite H across the track and nearer the T15-T16 return than the back straight', () => {
    const h = shanghaiPack.grandstands.find((stand) => stand.id === 'shanghai-h')
    const k = shanghaiPack.grandstands.find((stand) => stand.id === 'shanghai-k')
    const points = shanghaiLayout.points
    const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
    const minDistanceToRange = (point, start, end) => {
      let min = Infinity
      for (let i = start; i <= end; i += 1) min = Math.min(min, distance(point, points[i]))
      return min
    }
    let crossings = 0
    for (let i = 0; i < points.length; i += 1) {
      if (segmentsIntersect(k.anchor, h.anchor, points[i], points[(i + 1) % points.length])) crossings += 1
    }

    expect(crossings).toBeGreaterThan(0)
    expect(minDistanceToRange(k.anchor, 452, 480)).toBeLessThan(distance(k.anchor, points[412]) - 40)
    expect(k.labelPoint).toEqual(k.anchor)
  })

  it('splits grass seating and roof notes so F and J match C confidence levels', () => {
    for (const id of ['shanghai-grass-c', 'shanghai-grass-f', 'shanghai-grass-j']) {
      const stand = shanghaiPack.grandstands.find((item) => item.id === id)
      expect(stand.pitfalls).toEqual(
        expect.arrayContaining([
          { text: '草坪区无固定座位。', confidence: 'verified' },
          { text: '无顶棚；下雨时草地泥泞，需带雨具。', confidence: 'community' },
        ]),
      )
    }
  })
})
