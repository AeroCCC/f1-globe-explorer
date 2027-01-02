// ESC 分层：3D 看台 → 海报预览 → 2D 看台指南 → 搜索（忽略，由搜索层自己处理）→ 对比 → 抽屉。
export function getLayeredEscapeAction({
  grandstand3dOpen = false,
  posterPreviewOpen = false,
  grandstandGuideOpen = false,
  searchOpen = false,
  compareOpen = false,
  drawerOpen = false,
} = {}) {
  if (grandstand3dOpen) return 'close-grandstand-3d'
  if (posterPreviewOpen) return 'close-poster-preview'
  if (grandstandGuideOpen) return 'close-grandstand-guide'
  if (searchOpen) return 'ignore'
  if (compareOpen) return 'close-compare'
  if (drawerOpen) return 'close-drawer'
  return 'none'
}
