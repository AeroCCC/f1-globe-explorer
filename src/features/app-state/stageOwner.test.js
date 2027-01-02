import { describe, expect, it } from 'vitest'
import {
  STAGE_OWNER_GLOBE,
  STAGE_OWNER_GRANDSTAND_3D,
  STAGE_OWNER_NONE,
  beginStageHandoff,
  canOfferGrandstand3d,
  completeStageHandoff,
  createGrandstand3dState,
  nextContextLossState,
  shouldMountGlobeCanvas,
  shouldMountGrandstand3dCanvas,
} from './stageOwner.js'

describe('stageOwner single WebGL canvas lifecycle', () => {
  it('never mounts globe and grandstand 3D canvases together', () => {
    expect(shouldMountGlobeCanvas({ globeStageMode: 'webgl', stageOwner: STAGE_OWNER_GLOBE })).toBe(true)
    expect(shouldMountGlobeCanvas({ globeStageMode: 'webgl', stageOwner: STAGE_OWNER_NONE })).toBe(false)
    expect(shouldMountGlobeCanvas({ globeStageMode: 'webgl', stageOwner: STAGE_OWNER_GRANDSTAND_3D })).toBe(false)
    expect(shouldMountGrandstand3dCanvas({ stageOwner: STAGE_OWNER_GRANDSTAND_3D, grandstand3dOpen: true })).toBe(true)
    expect(shouldMountGrandstand3dCanvas({ stageOwner: STAGE_OWNER_NONE, grandstand3dOpen: true })).toBe(false)
    expect(shouldMountGlobeCanvas({ globeStageMode: 'fallback-2d', stageOwner: STAGE_OWNER_GLOBE })).toBe(false)
  })

  it('hands off through none so the previous canvas unmounts first', () => {
    expect(beginStageHandoff(STAGE_OWNER_GRANDSTAND_3D)).toEqual({
      stageOwner: STAGE_OWNER_NONE,
      pendingOwner: STAGE_OWNER_GRANDSTAND_3D,
    })
    expect(completeStageHandoff(STAGE_OWNER_GRANDSTAND_3D)).toBe(STAGE_OWNER_GRANDSTAND_3D)
    expect(beginStageHandoff(STAGE_OWNER_GLOBE)).toEqual({
      stageOwner: STAGE_OWNER_NONE,
      pendingOwner: STAGE_OWNER_GLOBE,
    })
    expect(completeStageHandoff(STAGE_OWNER_GLOBE)).toBe(STAGE_OWNER_GLOBE)
  })

  it('survives 20 consecutive open/close cycles without overlapping owners', () => {
    let stageOwner = STAGE_OWNER_GLOBE
    let grandstand3d = createGrandstand3dState()
    expect(stageOwner).toBe(STAGE_OWNER_GLOBE)
    expect(grandstand3d.open).toBe(false)

    for (let i = 0; i < 20; i += 1) {
      const enter = beginStageHandoff(STAGE_OWNER_GRANDSTAND_3D)
      stageOwner = enter.stageOwner
      expect(shouldMountGlobeCanvas({ globeStageMode: 'webgl', stageOwner })).toBe(false)
      expect(shouldMountGrandstand3dCanvas({ stageOwner, grandstand3dOpen: true })).toBe(false)

      grandstand3d = { open: true, standId: 'shanghai-a-low', section: '3', row: 8 }
      stageOwner = completeStageHandoff(enter.pendingOwner)
      expect(stageOwner).toBe(STAGE_OWNER_GRANDSTAND_3D)
      expect(shouldMountGlobeCanvas({ globeStageMode: 'webgl', stageOwner })).toBe(false)
      expect(shouldMountGrandstand3dCanvas({ stageOwner, grandstand3dOpen: grandstand3d.open })).toBe(true)

      const leave = beginStageHandoff(STAGE_OWNER_GLOBE)
      stageOwner = leave.stageOwner
      grandstand3d = { ...grandstand3d, open: false }
      expect(shouldMountGrandstand3dCanvas({ stageOwner, grandstand3dOpen: grandstand3d.open })).toBe(false)
      expect(shouldMountGlobeCanvas({ globeStageMode: 'webgl', stageOwner })).toBe(false)

      stageOwner = completeStageHandoff(leave.pendingOwner)
      expect(stageOwner).toBe(STAGE_OWNER_GLOBE)
      expect(shouldMountGlobeCanvas({ globeStageMode: 'webgl', stageOwner })).toBe(true)
    }
  })

  it('hides the 3D entry without WebGL 2, after globe failure, or after two context losses', () => {
    expect(canOfferGrandstand3d({ webglAvailable: true })).toBe(true)
    expect(canOfferGrandstand3d({ webglAvailable: false })).toBe(false)
    expect(canOfferGrandstand3d({ webglAvailable: true, globeRenderFailed: true })).toBe(false)
    expect(canOfferGrandstand3d({ webglAvailable: true, sessionDisabled: true })).toBe(false)

    const first = nextContextLossState({ consecutiveLosses: 0 })
    expect(first).toEqual({ consecutiveLosses: 1, sessionDisabled: false })
    const second = nextContextLossState({ consecutiveLosses: first.consecutiveLosses })
    expect(second.sessionDisabled).toBe(true)
    expect(nextContextLossState({ consecutiveLosses: 1, restored: true }).consecutiveLosses).toBe(0)
  })
})
