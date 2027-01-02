import { describe, expect, it } from 'vitest'
import shanghaiPack from './data/shanghai.json'
import shanghaiLayout from '../circuit-layouts/data/shanghai.json'
import { validateGrandstandsPack } from './grandstandsSchema.js'

describe('grandstandsSchema', () => {
  it('accepts the verified Shanghai pack against the layout point count', () => {
    const result = validateGrandstandsPack(shanghaiPack, { pointCount: shanghaiLayout.points.length })
    expect(result.ok).toBe(true)
    expect(result.errors).toEqual([])
  })

  it('rejects a pack with a broken visible range or missing disclaimer', () => {
    const broken = {
      ...shanghaiPack,
      disclaimer: '',
      grandstands: [
        {
          ...shanghaiPack.grandstands[0],
          visibleSegmentRange: [[0, 9999]],
        },
      ],
    }
    const result = validateGrandstandsPack(broken, { pointCount: shanghaiLayout.points.length })
    expect(result.ok).toBe(false)
    expect(result.errors.some((item) => item.includes('disclaimer'))).toBe(true)
    expect(result.errors.some((item) => item.includes('超出轮廓点数'))).toBe(true)
  })
})
