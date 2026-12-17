import { describe, expect, it } from 'vitest'
import { circuitSeed } from '../circuits/circuitSeed'
import { searchCircuits } from './circuitSearch'

function circuit(overrides) {
  return {
    circuitId: 'fixture',
    seasonRound: 50,
    displayName: '',
    chineseName: '',
    name: '',
    displayGrandPrixName: '',
    shortDisplayGrandPrixName: '',
    grandPrixName: '',
    shortGrandPrixName: '',
    displayCountry: '',
    country: '',
    city: '',
    ...overrides,
  }
}

describe('searchCircuits', () => {
  it('matches every supported field, including round aliases and circuit ids', () => {
    const fields = [
      ['displayName', '显示名称'],
      ['chineseName', '中文别名'],
      ['name', 'Unique English Name'],
      ['displayGrandPrixName', '大奖赛全称'],
      ['shortDisplayGrandPrixName', '短站名'],
      ['grandPrixName', 'Unique Grand Prix'],
      ['shortGrandPrixName', 'Unique GP Label'],
      ['displayCountry', '显示国家'],
      ['country', 'UniqueCountry'],
      ['city', 'UniqueCity'],
      ['circuitId', 'unique_circuit'],
    ]

    for (const [field, value] of fields) {
      const match = circuit({ [field]: value, seasonRound: 3, circuitId: field === 'circuitId' ? value : `id-${field}` })
      const other = circuit({ circuitId: 'other', seasonRound: 4, name: 'nothing' })
      expect(searchCircuits([other, match], value).map((item) => item.circuitId)).toEqual([match.circuitId])
      expect(searchCircuits([other, match], `  ${value.toUpperCase()}  `).map((item) => item.circuitId)).toEqual([
        match.circuitId,
      ])
    }

    expect(searchCircuits(circuitSeed, 'sepang').map((item) => item.circuitId)).toEqual(['sepang'])
    expect(searchCircuits(circuitSeed, '  MADRING  ').map((item) => item.circuitId)).toEqual(['madring'])
    expect(searchCircuits(circuitSeed, 'MARINA_BAY').map((item) => item.circuitId)).toEqual(['marina_bay'])
    expect(searchCircuits(circuitSeed, '17').map((item) => item.circuitId)).toEqual(['marina_bay'])
    expect(searchCircuits(circuitSeed, 'R17').map((item) => item.circuitId)).toEqual(['marina_bay'])
    expect(searchCircuits(circuitSeed, 'r17').map((item) => item.circuitId)).toEqual(['marina_bay'])
    expect(searchCircuits(circuitSeed, '第17站').map((item) => item.circuitId)).toEqual(['marina_bay'])
    expect(searchCircuits(circuitSeed, '第 17 站').map((item) => item.circuitId)).toEqual(['marina_bay'])
    expect(searchCircuits(circuitSeed, '  滨海湾街道赛道  ').map((item) => item.circuitId)).toEqual(['marina_bay'])
  })

  it('ranks exact round or circuit id ahead of prefix matches, then substring matches', () => {
    const circuits = [
      circuit({ circuitId: 'substring', seasonRound: 1, name: 'xx silver yy' }),
      circuit({ circuitId: 'prefix-early', seasonRound: 4, name: 'Silverstone Park' }),
      circuit({ circuitId: 'silver', seasonRound: 9, name: 'Elsewhere' }),
      circuit({ circuitId: 'prefix-late', seasonRound: 8, city: 'Silver City' }),
      circuit({ circuitId: 'round-name', seasonRound: 2, name: '17 Racing Circuit' }),
      circuit({ circuitId: 'round', seasonRound: 17, name: 'Marina Bay' }),
    ]

    expect(searchCircuits(circuits, 'silver').map((item) => item.circuitId)).toEqual([
      'silver',
      'prefix-early',
      'prefix-late',
      'substring',
    ])
    expect(searchCircuits(circuits, '17').map((item) => item.circuitId)).toEqual(['round', 'round-name'])
    expect(searchCircuits(circuits, 'R17').map((item) => item.circuitId)).toEqual(['round'])
    expect(searchCircuits(circuits, '第 17 站').map((item) => item.circuitId)).toEqual(['round'])
    expect(searchCircuits(circuitSeed, 'united').map((item) => item.circuitId)).toEqual([
      'miami',
      'silverstone',
      'cota',
      'las_vegas',
      'yas_marina',
    ])
  })

  it('returns every circuit in season order for an empty query and nothing for an unmatched query', () => {
    const originalIds = circuitSeed.map((item) => item.circuitId)

    expect(searchCircuits(circuitSeed, '').map((item) => item.seasonRound)).toEqual(
      Array.from({ length: 23 }, (_, index) => index + 1),
    )
    expect(searchCircuits(circuitSeed, '   ')).toHaveLength(23)
    expect(searchCircuits(circuitSeed, '没有这条赛道')).toEqual([])
    expect(searchCircuits(null, 'sepang')).toEqual([])
    expect(circuitSeed.map((item) => item.circuitId)).toEqual(originalIds)
  })
})
