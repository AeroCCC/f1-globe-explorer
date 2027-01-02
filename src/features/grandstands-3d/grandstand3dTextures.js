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
  ctx.strokeStyle = 'rgba(210, 216, 224, 0.85)'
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
  const texture = new CanvasTexture(canvas)
  texture.wrapS = 1000
  texture.wrapT = 1000
  texture.repeat.set(8, 2)
  texture.needsUpdate = true
  return texture
}

export function createKerbTexture(CanvasTexture) {
  const canvas = createCanvas(64)
  if (!canvas || !CanvasTexture) return null
  const ctx = canvas.getContext('2d')
  for (let i = 0; i < 8; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#d7263d' : '#f4f1ea'
    ctx.fillRect(i * 8, 0, 8, 64)
  }
  const texture = new CanvasTexture(canvas)
  texture.wrapS = 1000
  texture.wrapT = 1000
  texture.repeat.set(40, 1)
  texture.needsUpdate = true
  return texture
}
