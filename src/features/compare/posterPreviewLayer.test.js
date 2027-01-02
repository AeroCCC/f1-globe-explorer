import { describe, expect, it } from 'vitest'
import { createPosterPreviewLayer } from './posterPreviewLayer.js'

describe('poster preview layered dismiss', () => {
  it('closes only the preview on the first ESC or Android back, then the compare overlay', () => {
    const layer = createPosterPreviewLayer()
    layer.openCompare()
    layer.openPreview({ imageUrl: 'blob:preview' })

    expect(layer.handleEscape()).toEqual({
      action: 'close-poster-preview',
      previewOpen: false,
      compareOpen: true,
    })

    expect(layer.handleEscape()).toEqual({
      action: 'close-compare',
      previewOpen: false,
      compareOpen: false,
    })

    layer.openCompare()
    layer.openPreview({ imageUrl: 'blob:preview' })

    expect(layer.handleAndroidBack()).toEqual({
      action: 'close-poster-preview',
      previewOpen: false,
      compareOpen: true,
    })

    expect(layer.handleAndroidBack()).toEqual({
      action: 'close-compare',
      previewOpen: false,
      compareOpen: false,
    })
  })
})
