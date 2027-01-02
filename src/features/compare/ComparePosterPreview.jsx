import { useState } from 'react'
import { buildCompareSharePayload, shareContent } from '../../platform/nativeBridge.js'
import { ANDROID_SAVE_HINT } from '../share/canvasExport.js'
import { buildCircuitCompareModel } from './circuitCompare.js'

export function ComparePosterPreview({
  open,
  imageUrl,
  hint = ANDROID_SAVE_HINT,
  leftCircuit = null,
  rightCircuit = null,
  onClose,
}) {
  const [shareFeedback, setShareFeedback] = useState('')

  if (!open || !imageUrl) return null

  const handleShareText = async () => {
    const payload = buildCompareSharePayload(
      leftCircuit,
      rightCircuit,
      buildCircuitCompareModel(leftCircuit, rightCircuit),
    )
    const shared = await shareContent(payload)
    if (shared) {
      setShareFeedback('已唤起分享')
      return
    }
    try {
      await navigator.clipboard?.writeText?.(payload.text)
      setShareFeedback('已复制摘要')
    } catch {
      setShareFeedback('分享未完成')
    }
  }

  return (
    <div className="comparePosterPreview" role="dialog" aria-modal="true" aria-label="对比长图预览">
      <div className="comparePosterPreviewCard">
        <p className="comparePosterPreviewHint">{hint}</p>
        <img src={imageUrl} alt="赛道对比长图" />
        <div className="comparePosterPreviewActions">
          <button type="button" onClick={() => void handleShareText()}>
            分享文字
          </button>
          <button type="button" onClick={() => onClose?.()}>
            关闭预览
          </button>
        </div>
        {shareFeedback ? <p className="comparePosterPreviewFeedback">{shareFeedback}</p> : null}
      </div>
    </div>
  )
}
