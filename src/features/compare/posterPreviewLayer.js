import { getAndroidBackButtonAction } from '../../platform/androidBackButton.js'
import { getCompareEscapeAction } from './circuitCompare.js'

// 海报预览的单一真相源：打开/关闭时同步改 ref，ESC 与返回键立刻读到最新层。
export function createPosterPreviewLayer() {
  const previewRef = { current: null }
  const compareOpenRef = { current: false }

  const isPreviewOpen = () => Boolean(previewRef.current?.imageUrl)

  return {
    previewRef,
    compareOpenRef,
    openCompare() {
      compareOpenRef.current = true
    },
    openPreview(preview) {
      previewRef.current = preview?.imageUrl ? preview : null
    },
    closePreview() {
      previewRef.current = null
    },
    closeCompare() {
      previewRef.current = null
      compareOpenRef.current = false
    },
    snapshot() {
      return {
        previewOpen: isPreviewOpen(),
        compareOpen: compareOpenRef.current,
      }
    },
    handleEscape() {
      const action = getCompareEscapeAction({
        posterPreviewOpen: isPreviewOpen(),
        compareOpen: compareOpenRef.current,
      })
      if (action === 'close-poster-preview') previewRef.current = null
      if (action === 'close-compare') {
        previewRef.current = null
        compareOpenRef.current = false
      }
      return { action, ...this.snapshot() }
    },
    handleAndroidBack() {
      const action = getAndroidBackButtonAction({
        posterPreviewOpen: isPreviewOpen(),
        compareOpen: compareOpenRef.current,
      })
      if (action.type === 'close-poster-preview') previewRef.current = null
      if (action.type === 'close-compare') {
        previewRef.current = null
        compareOpenRef.current = false
      }
      return { action: action.type, ...this.snapshot() }
    },
  }
}
