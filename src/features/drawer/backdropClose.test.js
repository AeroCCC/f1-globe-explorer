import { describe, expect, it } from 'vitest'
import { shouldCloseDrawerBackdrop } from './backdropClose'

describe('drawer backdrop close', () => {
  it('ignores a ghost click that did not start with a backdrop pointer down', () => {
    expect(shouldCloseDrawerBackdrop(false, 1)).toBe(false)
    expect(shouldCloseDrawerBackdrop(false, 2)).toBe(false)
  })

  it('closes after a real backdrop pointer down and click', () => {
    expect(shouldCloseDrawerBackdrop(true, 1)).toBe(true)
  })

  it('closes for a keyboard click even without a pointer down', () => {
    expect(shouldCloseDrawerBackdrop(false, 0)).toBe(true)
  })
})
