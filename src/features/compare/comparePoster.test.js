import { describe, expect, it } from 'vitest'
import { circuitSeed } from '../circuits/circuitSeed.js'
import {
  COMPARE_POSTER_DISCLAIMER,
  COMPARE_POSTER_HEIGHT,
  COMPARE_POSTER_WIDTH,
  comparePosterFilename,
  drawComparePoster,
} from './comparePoster.js'
import monacoLayout from '../circuit-layouts/data/monaco.json'
import spaLayout from '../circuit-layouts/data/spa.json'

const monaco = circuitSeed.find((circuit) => circuit.circuitId === 'monaco')
const spa = circuitSeed.find((circuit) => circuit.circuitId === 'spa')

function createMockCanvas() {
  const texts = []
  const counts = { closePath: 0 }
  const canvas = {
    width: 0,
    height: 0,
    getContext() {
      return {
        fillRect() {},
        beginPath() {},
        moveTo() {},
        lineTo() {},
        stroke() {},
        closePath() {
          counts.closePath += 1
        },
        setLineDash() {},
        fillText(text) {
          texts.push(String(text))
        },
        save() {},
        restore() {},
        translate() {},
        rect() {},
        clip() {},
        strokeRect() {},
      }
    },
    texts,
    counts,
  }
  return canvas
}

describe('comparePoster', () => {
  it('draws a fixed-size cyber poster with names, metrics, and the unofficial disclaimer', async () => {
    const canvas = createMockCanvas()
    await drawComparePoster(canvas, {
      leftCircuit: monaco,
      rightCircuit: spa,
      leftLayout: monacoLayout,
      rightLayout: spaLayout,
      mode: 'overlay',
      curvature: true,
    })

    expect(canvas.width).toBe(COMPARE_POSTER_WIDTH)
    expect(canvas.height).toBe(COMPARE_POSTER_HEIGHT)
    expect(canvas.texts).toContain('赛道对比')
    expect(canvas.texts.some((text) => text.includes('摩纳哥赛道'))).toBe(true)
    expect(canvas.texts).toContain(COMPARE_POSTER_DISCLAIMER)
    expect(canvas.texts).toContain('MODE 1:1 OVERLAY')
    expect(comparePosterFilename(monaco, spa)).toBe('f1-compare-monaco-spa.png')
  })

  it('does not close curvature segments, so hairpins are not joined by chords', async () => {
    const canvas = createMockCanvas()
    await drawComparePoster(canvas, {
      leftCircuit: monaco,
      rightCircuit: spa,
      leftLayout: monacoLayout,
      rightLayout: spaLayout,
      mode: 'side',
      curvature: true,
    })

    expect(canvas.counts.closePath).toBe(0)
  })
})
