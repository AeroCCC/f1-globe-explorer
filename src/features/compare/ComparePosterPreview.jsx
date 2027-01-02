import { ANDROID_SAVE_HINT } from '../share/canvasExport.js'

export function ComparePosterPreview({ open, imageUrl, hint = ANDROID_SAVE_HINT, onClose }) {
  if (!open || !imageUrl) return null

  return (
    <div className="comparePosterPreview" role="dialog" aria-modal="true" aria-label="对比长图预览">
      <div className="comparePosterPreviewCard">
        <p className="comparePosterPreviewHint">{hint}</p>
        <img src={imageUrl} alt="赛道对比长图" />
        <button type="button" onClick={() => onClose?.()}>
          关闭预览
        </button>
      </div>
    </div>
  )
}
