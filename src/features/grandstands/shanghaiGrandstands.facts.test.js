import { describe, expect, it } from 'vitest'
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
})
