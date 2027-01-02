// 赛博风对比长图：固定 1080×1620，全部矢量重绘，不依赖 devicePixelRatio。
import {
  CURVATURE_CLASS_COLORS,
  closedClassPolylines,
  createSharedScaleProjector,
  pointsToSvgPath,
  sharedScaleSpanM,
} from '../circuit-layouts/circuitLayoutMath.js'
import {
  POSTER_FONT_STACK,
  POSTER_MONO_STACK,
  waitForCanvasFonts,
} from '../share/canvasExport.js'
import {
  buildLayoutCompareMetrics,
  formatDensity,
  formatKmFromMeters,
  formatRatio,
  formatSignedKmFromMeters,
} from './layoutCompare.js'

export const COMPARE_POSTER_WIDTH = 1080
export const COMPARE_POSTER_HEIGHT = 1620
export const COMPARE_POSTER_DISCLAIMER = '赛道轮廓来自开源数据，非官方数据；本产品与 Formula 1 官方无关联。'
export const COMPARE_POSTER_SITE = 'https://f1-globe-zeta.vercel.app'

const LEFT_COLOR = '#3ef0ff'
const RIGHT_COLOR = '#ff4fd8'

function circuitName(circuit) {
  return circuit?.displayName || circuit?.name || '未选择'
}

function drawGrid(ctx, width, height) {
  ctx.fillStyle = '#050914'
  ctx.fillRect(0, 0, width, height)
  ctx.strokeStyle = 'rgba(62, 240, 255, 0.08)'
  ctx.lineWidth = 1
  for (let x = 0; x <= width; x += 40) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, height)
    ctx.stroke()
  }
  for (let y = 0; y <= height; y += 40) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(width, y)
    ctx.stroke()
  }
}

function strokePolyline(ctx, points, project, { color, dashed = false, width = 4 } = {}) {
  if (!points?.length) return
  ctx.beginPath()
  points.forEach((point, index) => {
    const [x, y] = project(point)
    if (index === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  })
  ctx.closePath()
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.setLineDash(dashed ? [14, 10] : [])
  ctx.stroke()
  ctx.setLineDash([])
}

function drawLayout(ctx, layout, project, { color, dashed, curvature }) {
  if (!layout?.points?.length) return
  if (!curvature) {
    strokePolyline(ctx, layout.points, project, { color, dashed, width: 5 })
    return
  }
  const runs = closedClassPolylines(layout.points, layout.classes)
  for (const run of runs) {
    strokePolyline(ctx, run.points, project, {
      color: CURVATURE_CLASS_COLORS[run.className] ?? color,
      dashed,
      width: 5,
    })
  }
}

function drawTrackPanel(ctx, { x, y, size, layout, color, dashed, curvature, scaleSpanM, label }) {
  ctx.fillStyle = 'rgba(8, 16, 32, 0.88)'
  ctx.fillRect(x, y, size, size)
  ctx.strokeStyle = 'rgba(62, 240, 255, 0.28)'
  ctx.lineWidth = 2
  ctx.strokeRect(x, y, size, size)

  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, size, size)
  ctx.clip()
  ctx.translate(x, y)
  const { project } = createSharedScaleProjector({
    width: size,
    height: size,
    padding: 36,
    scaleSpanM,
  })
  drawLayout(ctx, layout, project, { color, dashed, curvature })
  ctx.restore()

  ctx.fillStyle = '#f7fbff'
  ctx.font = `600 28px ${POSTER_FONT_STACK}`
  ctx.fillText(label, x, y - 16)
}

export async function drawComparePoster(canvas, {
  leftCircuit,
  rightCircuit,
  leftLayout,
  rightLayout,
  mode = 'side',
  curvature = false,
  siteUrl = COMPARE_POSTER_SITE,
} = {}) {
  if (!canvas) throw new Error('缺少画布')
  canvas.width = COMPARE_POSTER_WIDTH
  canvas.height = COMPARE_POSTER_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建 Canvas 2D 上下文')

  await waitForCanvasFonts()
  drawGrid(ctx, COMPARE_POSTER_WIDTH, COMPARE_POSTER_HEIGHT)

  ctx.fillStyle = '#ff2f45'
  ctx.font = `600 22px ${POSTER_MONO_STACK}`
  ctx.fillText('1V1 LAYOUT', 64, 72)
  ctx.fillStyle = '#f7fbff'
  ctx.font = `700 56px ${POSTER_FONT_STACK}`
  ctx.fillText('赛道对比', 64, 136)

  const scaleSpanM = sharedScaleSpanM([leftLayout, rightLayout])
  const panel = 440
  if (mode === 'overlay') {
    drawTrackPanel(ctx, {
      x: 320,
      y: 220,
      size: 440,
      layout: leftLayout,
      color: LEFT_COLOR,
      dashed: false,
      curvature,
      scaleSpanM,
      label: `${circuitName(leftCircuit)}  ·  ${circuitName(rightCircuit)}`,
    })
    ctx.save()
    ctx.beginPath()
    ctx.rect(320, 220, panel, panel)
    ctx.clip()
    ctx.translate(320, 220)
    const { project } = createSharedScaleProjector({
      width: panel,
      height: panel,
      padding: 36,
      scaleSpanM,
    })
    drawLayout(ctx, rightLayout, project, { color: RIGHT_COLOR, dashed: true, curvature })
    ctx.restore()
  } else {
    drawTrackPanel(ctx, {
      x: 64,
      y: 220,
      size: panel,
      layout: leftLayout,
      color: LEFT_COLOR,
      dashed: false,
      curvature,
      scaleSpanM,
      label: circuitName(leftCircuit),
    })
    drawTrackPanel(ctx, {
      x: 576,
      y: 220,
      size: panel,
      layout: rightLayout,
      color: RIGHT_COLOR,
      dashed: false,
      curvature,
      scaleSpanM,
      label: circuitName(rightCircuit),
    })
  }

  const metrics = buildLayoutCompareMetrics(leftCircuit, rightCircuit, leftLayout, rightLayout)
  const rows = [
    ['轮廓实测长度', formatKmFromMeters(metrics.measuredLength.left), formatKmFromMeters(metrics.measuredLength.right), formatSignedKmFromMeters(metrics.measuredLength.delta)],
    ['直道占比', formatRatio(metrics.straightRatio.left), formatRatio(metrics.straightRatio.right), ''],
    ['弯角密度', formatDensity(metrics.cornerDensity.left), formatDensity(metrics.cornerDensity.right), ''],
    ['种子长度', Number.isFinite(leftCircuit?.lengthKm) ? `${leftCircuit.lengthKm.toFixed(3)} 公里` : '—', Number.isFinite(rightCircuit?.lengthKm) ? `${rightCircuit.lengthKm.toFixed(3)} 公里` : '—', ''],
  ]

  let rowY = 760
  ctx.font = `500 26px ${POSTER_FONT_STACK}`
  for (const [label, left, right, delta] of rows) {
    ctx.fillStyle = 'rgba(255,255,255,0.04)'
    ctx.fillRect(64, rowY, 952, 88)
    ctx.fillStyle = '#c3c7cb'
    ctx.font = `600 22px ${POSTER_MONO_STACK}`
    ctx.fillText(label, 88, rowY + 36)
    ctx.fillStyle = '#f7fbff'
    ctx.font = `600 28px ${POSTER_FONT_STACK}`
    ctx.fillText(left, 88, rowY + 70)
    ctx.fillText(right, 430, rowY + 70)
    ctx.fillStyle = '#3ef0ff'
    ctx.font = `600 24px ${POSTER_MONO_STACK}`
    ctx.fillText(delta, 760, rowY + 70)
    rowY += 104
  }

  ctx.fillStyle = '#9aa3b5'
  ctx.font = `400 22px ${POSTER_FONT_STACK}`
  ctx.fillText(siteUrl, 64, 1508)
  ctx.fillText(COMPARE_POSTER_DISCLAIMER, 64, 1548)
  ctx.font = `400 20px ${POSTER_MONO_STACK}`
  ctx.fillText(mode === 'overlay' ? 'MODE 1:1 OVERLAY' : 'MODE SIDE BY SIDE', 64, 1584)

  return canvas
}

export function comparePosterFilename(leftCircuit, rightCircuit) {
  const left = leftCircuit?.circuitId || 'left'
  const right = rightCircuit?.circuitId || 'right'
  return `f1-compare-${left}-${right}.png`
}

// 给测试用：确认绘制路径不依赖 SVG DOM。
export function layoutPathPreview(layout, projector) {
  return pointsToSvgPath(layout?.points ?? [], projector.project)
}
