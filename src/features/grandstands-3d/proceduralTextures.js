import { ClampToEdgeWrapping, LinearFilter, RepeatWrapping, SRGBColorSpace } from 'three'

function createCanvas(width, height = width) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

// 固定种子 PRNG，保证天空云团每次重建位置一致。
export function mulberry32(seed) {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

function finishTexture(CanvasTexture, canvas, { repeatS = false } = {}) {
  if (!canvas || !CanvasTexture) return null
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  if (repeatS) {
    texture.wrapS = RepeatWrapping
    texture.wrapT = ClampToEdgeWrapping
  }
  texture.needsUpdate = true
  return texture
}

export function createSkyTexture(CanvasTexture, size = [1024, 512]) {
  const [width, height] = size
  const canvas = createCanvas(width, height)
  if (!canvas) return null
  const ctx = canvas.getContext('2d')
  const gradient = ctx.createLinearGradient(0, 0, 0, height)
  gradient.addColorStop(0, '#7FB0D8')
  gradient.addColorStop(0.42, '#A9CBE4')
  gradient.addColorStop(0.72, '#D6E6F0')
  gradient.addColorStop(1, '#D6E6F0')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, width, height)

  const rand = mulberry32(20270102)
  const clouds = 14 + Math.floor(rand() * 5)
  for (let i = 0; i < clouds; i += 1) {
    const cx = rand() * width
    const cy = (0.18 + rand() * 0.28) * height
    const rx = 28 + rand() * 70
    const ry = 10 + rand() * 18
    const puff = (px, py, radius, alpha) => {
      const glow = ctx.createRadialGradient(px, py, 1, px, py, radius)
      glow.addColorStop(0, `rgba(255,255,255,${alpha})`)
      glow.addColorStop(0.55, `rgba(255,255,255,${alpha * 0.35})`)
      glow.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = glow
      ctx.fillRect(px - radius, py - radius, radius * 2, radius * 2)
    }
    puff(cx, cy, Math.max(rx, ry * 2.2), 0.2 + rand() * 0.16)
    puff(cx + rx * 0.28, cy + 3, Math.max(rx * 0.55, ry * 1.8), 0.14 + rand() * 0.1)
  }
  return finishTexture(CanvasTexture, canvas, { repeatS: true })
}

export function createCheckerTexture(CanvasTexture) {
  const canvas = createCanvas(64, 16)
  if (!canvas) return null
  const ctx = canvas.getContext('2d')
  for (let y = 0; y < 2; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#15171A' : '#F4F1EA'
      ctx.fillRect(x * 8, y * 8, 8, 8)
    }
  }
  return finishTexture(CanvasTexture, canvas)
}

export function createScreenTexture(CanvasTexture) {
  const canvas = createCanvas(512, 288)
  if (!canvas) return null
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#10141c'
  ctx.fillRect(0, 0, 512, 288)
  ctx.strokeStyle = '#d7dde6'
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.moveTo(70, 210)
  ctx.bezierCurveTo(90, 60, 250, 40, 300, 120)
  ctx.bezierCurveTo(360, 210, 430, 80, 450, 150)
  ctx.stroke()
  const dots = ['#C8202F', '#1F3A68', '#F4F1EA', '#7FB0D8', '#E6C84A']
  dots.forEach((color, i) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(90 + i * 70, 150 + (i % 2) * 24, 7, 0, Math.PI * 2)
    ctx.fill()
  })
  ctx.fillStyle = '#1F3A68'
  ctx.fillRect(24, 248, 464, 18)
  ctx.fillStyle = '#C8202F'
  ctx.fillRect(24, 248, 180, 18)
  return finishTexture(CanvasTexture, canvas)
}

export function createGarageNumberTexture(CanvasTexture, bayCount = 24) {
  const cell = 96
  const canvas = createCanvas(bayCount * cell, 128)
  if (!canvas) return null
  const ctx = canvas.getContext('2d')
  for (let i = 0; i < bayCount; i += 1) {
    ctx.fillStyle = '#1F3A68'
    ctx.fillRect(i * cell, 0, cell, 128)
    ctx.fillStyle = '#F4F1EA'
    ctx.font = 'bold 64px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(i + 1), i * cell + cell / 2, 68)
  }
  const texture = finishTexture(CanvasTexture, canvas)
  if (texture) {
    texture.generateMipmaps = false
    texture.minFilter = LinearFilter
  }
  return texture
}

export function createEventStripeTexture(CanvasTexture) {
  const canvas = createCanvas(128, 32)
  if (!canvas) return null
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#1F3A68'
  ctx.fillRect(0, 0, 128, 32)
  ctx.fillStyle = '#C8202F'
  for (let i = -32; i < 160; i += 16) {
    ctx.beginPath()
    ctx.moveTo(i, 32)
    ctx.lineTo(i + 10, 32)
    ctx.lineTo(i + 26, 0)
    ctx.lineTo(i + 16, 0)
    ctx.fill()
  }
  ctx.fillStyle = '#F4F1EA'
  ctx.fillRect(0, 0, 128, 4)
  ctx.fillRect(0, 28, 128, 4)
  return finishTexture(CanvasTexture, canvas)
}
