import { describe, expect, it } from 'vitest'
import { hasGrandstands, listRegisteredGrandstandCircuits } from './grandstandsRegistry.js'
import { hasCircuitLayout, listRegisteredLayoutIds } from '../circuit-layouts/circuitLayoutRegistry.js'

describe('grandstands registry', () => {
  it('only exposes circuits that actually have grandstand data', () => {
    expect(listRegisteredGrandstandCircuits()).toEqual(['shanghai'])
    expect(hasGrandstands('shanghai')).toBe(true)
    expect(hasGrandstands('monaco')).toBe(false)
    expect(hasGrandstands('')).toBe(false)
  })

  it('still resolves the Shanghai layout used by the grandstand map', () => {
    expect(hasCircuitLayout('shanghai')).toBe(true)
    expect(listRegisteredLayoutIds()).toContain('shanghai')
  })
})
