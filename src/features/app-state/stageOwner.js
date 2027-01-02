// 全应用任意时刻最多只挂 1 个 WebGL Canvas。切换时先落到 none，错开一帧再挂下一个。
export const STAGE_OWNER_GLOBE = 'globe'
export const STAGE_OWNER_NONE = 'none'
export const STAGE_OWNER_GRANDSTAND_3D = 'grandstand3d'

export function createGrandstand3dState() {
  return { open: false, standId: null, section: null, row: null }
}

export function shouldMountGlobeCanvas({ globeStageMode, stageOwner }) {
  return globeStageMode === 'webgl' && stageOwner === STAGE_OWNER_GLOBE
}

export function shouldMountGrandstand3dCanvas({ stageOwner, grandstand3dOpen }) {
  return stageOwner === STAGE_OWNER_GRANDSTAND_3D && grandstand3dOpen === true
}

export function canOfferGrandstand3d({
  webglAvailable = false,
  globeRenderFailed = false,
  sessionDisabled = false,
} = {}) {
  return webglAvailable === true && globeRenderFailed !== true && sessionDisabled !== true
}

export function nextContextLossState({ consecutiveLosses = 0, restored = false } = {}) {
  if (restored) {
    return { consecutiveLosses: 0, sessionDisabled: false }
  }
  const next = consecutiveLosses + 1
  return {
    consecutiveLosses: next,
    sessionDisabled: next >= 2,
  }
}

// 进入 / 退出都先卸载当前 Canvas，再由调用方在 rAF 后挂上下一个 owner。
export function beginStageHandoff(nextOwner) {
  return {
    stageOwner: STAGE_OWNER_NONE,
    pendingOwner: nextOwner,
  }
}

export function completeStageHandoff(pendingOwner) {
  if (pendingOwner === STAGE_OWNER_GRANDSTAND_3D) return STAGE_OWNER_GRANDSTAND_3D
  return STAGE_OWNER_GLOBE
}
