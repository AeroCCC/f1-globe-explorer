import { describe, expect, it, vi } from 'vitest'
import {
  ANDROID_SAVE_HINT,
  EXPORT_FAIL_MESSAGE,
  exportCanvasPng,
} from './canvasExport.js'

function createCanvas(blob) {
  return {
    toBlob(callback) {
      callback(blob)
    },
  }
}

describe('canvasExport', () => {
  it('downloads a PNG on web when file share is unavailable', async () => {
    const clicks = []
    const revoked = []
    const blob = { type: 'image/png' }
    const result = await exportCanvasPng(createCanvas(blob), {
      filename: 'f1-compare-monaco-spa.png',
      isNativeAndroid: () => false,
      navigator: {},
      File,
      URL: {
        createObjectURL: () => 'blob:compare',
        revokeObjectURL: (url) => {
          revoked.push(url)
        },
      },
      document: {
        createElement: () => ({
          click() {
            clicks.push(this.download)
          },
          remove() {},
        }),
        body: { appendChild() {} },
      },
    })

    expect(result).toMatchObject({ ok: true, mode: 'download' })
    expect(clicks).toEqual(['f1-compare-monaco-spa.png'])
    expect(revoked).toEqual([])
    await new Promise((resolve) => setTimeout(resolve, 1100))
    expect(revoked).toEqual(['blob:compare'])
  })

  it('prefers navigator.share when the browser can share files', async () => {
    const share = vi.fn(async () => {})
    const blob = { type: 'image/png' }
    const result = await exportCanvasPng(createCanvas(blob), {
      filename: 'f1-compare-monaco-spa.png',
      isNativeAndroid: () => false,
      File,
      navigator: {
        canShare: () => true,
        share,
      },
    })

    expect(result.mode).toBe('share')
    expect(share).toHaveBeenCalledTimes(1)
  })

  it('falls back to an Android preview instead of download', async () => {
    const preview = vi.fn()
    const blob = { type: 'image/png' }
    const result = await exportCanvasPng(createCanvas(blob), {
      isNativeAndroid: () => true,
      onAndroidPreview: preview,
    })

    expect(result).toMatchObject({ ok: true, mode: 'android-preview', hint: ANDROID_SAVE_HINT })
    expect(preview).toHaveBeenCalledWith(blob)
  })

  it('returns a screenshot fallback message when toBlob yields empty', async () => {
    const result = await exportCanvasPng(createCanvas(null), {
      isNativeAndroid: () => false,
    })
    expect(result).toMatchObject({ ok: false, mode: 'failed', message: EXPORT_FAIL_MESSAGE })
  })
})
