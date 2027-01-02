import { LinearFilter, LinearMipmapLinearFilter } from 'three'

function createCanvas(size) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  return canvas
}

export function createFenceTexture(CanvasTexture) {
  const canvas = createCanvas(64)
  if (!canvas || !CanvasTexture) return null
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, 64, 64)
  ctx.strokeStyle = 'rgba(226, 232, 238, 0.95)'
  ctx.lineWidth = 2
  for (let i = 0; i <= 64; i += 8) {
    ctx.beginPath()
    ctx.moveTo(i, 0)
    ctx.lineTo(i, 64)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(0, i)
    ctx.lineTo(64, i)
    ctx.stroke()
  }
  ctx.strokeStyle = 'rgba(236, 240, 244, 0.95)'
  ctx.lineWidth = 3
  for (let i = 0; i <= 64; i += 8) {
    ctx.beginPath()
    ctx.moveTo(i, 0)
    ctx.lineTo(i, 64)
    ctx.stroke()
  }
  const texture = new CanvasTexture(canvas)
  texture.wrapS = 1000
  texture.wrapT = 1000
  texture.repeat.set(1, 1)
  texture.generateMipmaps = true
  texture.minFilter = LinearMipmapLinearFilter
  texture.magFilter = LinearFilter
  texture.anisotropy = 8
  texture.needsUpdate = true
  return texture
}
