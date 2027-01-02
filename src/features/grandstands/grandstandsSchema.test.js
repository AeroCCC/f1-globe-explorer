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

  it('validates optional view3d fields only when they exist', () => {
    const result = validateGrandstandsPack(shanghaiPack, { pointCount: shanghaiLayout.points.length })
    expect(result.ok).toBe(true)
    expect(shanghaiPack.view3dDefaults.disclaimer3d).toContain('非官方建筑测绘')
    expect(shanghaiPack.grandstands.every((stand) => stand.view3d)).toBe(true)

    const broken = {
      ...shanghaiPack,
      grandstands: [
        {
          ...shanghaiPack.grandstands[0],
          view3d: {
            ...shanghaiPack.grandstands[0].view3d,
            kind: 'balcony',
            side: 'up',
            anchorRange: [0, 9999],
            confidence: { anchorRange: 'guess' },
          },
        },
      ],
    }
    const brokenResult = validateGrandstandsPack(broken, { pointCount: shanghaiLayout.points.length })
    expect(brokenResult.ok).toBe(false)
    expect(brokenResult.errors.some((item) => item.includes('kind'))).toBe(true)
    expect(brokenResult.errors.some((item) => item.includes('side'))).toBe(true)
    expect(brokenResult.errors.some((item) => item.includes('超出轮廓点数'))).toBe(true)
    expect(brokenResult.errors.some((item) => item.includes('confidence'))).toBe(true)
  })
})
