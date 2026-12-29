import { isPageHidden } from '../globe/globeRuntime'

// 合并 document.visibilityState 与原生 appStateChange，任一来源判定后台即视为 hidden。
export function mergeAppVisibility({ documentVisibility = 'visible', nativeActive = true } = {}) {
  if (isPageHidden(documentVisibility) || nativeActive === false) {
    return 'hidden'
  }

  return 'visible'
}

// 相同合并结果不重复下发，避免 visibilitychange 与 appStateChange 连发造成暂停 / 恢复抖动。
export function shouldEmitMergedVisibility(previousVisibility, nextVisibility) {
  return previousVisibility !== nextVisibility
}

export function createAppVisibilityMerger({
  documentVisibility = 'visible',
  nativeActive = true,
} = {}) {
  let currentDocumentVisibility = documentVisibility
  let currentNativeActive = nativeActive
  let lastEmitted = mergeAppVisibility({
    documentVisibility: currentDocumentVisibility,
    nativeActive: currentNativeActive,
  })

  const read = () =>
    mergeAppVisibility({
      documentVisibility: currentDocumentVisibility,
      nativeActive: currentNativeActive,
    })

  const commit = () => {
    const next = read()
    if (!shouldEmitMergedVisibility(lastEmitted, next)) {
      return null
    }

    lastEmitted = next
    return next
  }

  return {
    read,
    updateDocument(visibilityState) {
      currentDocumentVisibility = visibilityState ?? 'visible'
      return commit()
    },
    updateNative(isActive) {
      currentNativeActive = isActive !== false
      return commit()
    },
  }
}

// 后台必须真正停掉 R3F 渲染循环；仅暂停地球自转仍会让 Canvas 继续跑帧。
export function getCanvasFrameloop(paused) {
  return paused ? 'never' : 'always'
}
