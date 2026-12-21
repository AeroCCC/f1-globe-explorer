import { describe, expect, it } from 'vitest'
import { getMarkerVisualState } from './markerVisuals'

describe('compared marker visuals', () => {
  it('highlights compared markers more strongly than idle markers', () => {
    const compared = getMarkerVisualState({ selected: false, compared: true, hovered: false, elapsed: 1.5 })
    const idle = getMarkerVisualState({ selected: false, compared: false, hovered: false, elapsed: 1.5 })
    const selected = getMarkerVisualState({ selected: true, compared: true, hovered: false, elapsed: 1.5 })

    expect(compared.coreRadius).toBeGreaterThan(idle.coreRadius)
    expect(compared.haloOpacity).toBeGreaterThan(idle.haloOpacity)
    expect(compared.ringOpacity).toBeGreaterThan(idle.ringOpacity)
    expect(selected.coreRadius).toBeGreaterThanOrEqual(compared.coreRadius)
  })
})
