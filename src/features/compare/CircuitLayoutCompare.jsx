import { useEffect, useMemo, useState } from 'react'
import {
  CURVATURE_CLASS_COLORS,
  closedClassPolylines,
  createSharedScaleProjector,
  pointsToSvgPath,
  sharedScaleSpanM,
} from '../circuit-layouts/circuitLayoutMath.js'
import { loadCircuitLayout } from '../circuit-layouts/loadCircuitLayout.js'
import { exportCanvasPng, blobToObjectUrl } from '../share/canvasExport.js'
import { ComparePosterPreview } from './ComparePosterPreview.jsx'
import { comparePosterFilename, drawComparePoster } from './comparePoster.js'
import {
  buildLayoutCompareMetrics,
  formatDensity,
  formatKmFromMeters,
  formatRatio,
  formatSignedKmFromMeters,
} from './layoutCompare.js'

const VIEW = 280
const LEFT_COLOR = '#3ef0ff'
const RIGHT_COLOR = '#ff4fd8'
const DISCLAIMER = '赛道轮廓来自开源数据，非官方数据；本产品与 Formula 1 官方无关联。'

function circuitName(circuit) {
  return circuit?.displayName || circuit?.name || '未选择'
}

function LayoutSvg({ layout, scaleSpanM, color, dashed, curvature, title }) {
  const projector = useMemo(
    () => createSharedScaleProjector({ width: VIEW, height: VIEW, padding: 18, scaleSpanM }),
    [scaleSpanM],
  )

  if (!layout?.points?.length) {
    return (
      <div className="circuitLayoutPane">
        <p>{title}</p>
        <div className="circuitLayoutEmpty">轮廓暂不可用</div>
      </div>
    )
  }

  const runs = curvature ? closedClassPolylines(layout.points, layout.classes) : null

  return (
    <div className="circuitLayoutPane">
      <p>{title}</p>
      <svg viewBox={`0 0 ${VIEW} ${VIEW}`} role="img" aria-label={`${title} 真实比例轮廓`}>
        {runs
          ? runs.map((run, index) => (
              <path
                key={`${run.className}-${index}`}
                d={pointsToSvgPath(run.points, projector.project, { close: false })}
                fill="none"
                stroke={CURVATURE_CLASS_COLORS[run.className]}
                strokeWidth="2.4"
                strokeDasharray={dashed ? '6 4' : undefined}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ))
          : (
              <path
                d={pointsToSvgPath(layout.points, projector.project)}
                fill="none"
                stroke={color}
                strokeWidth="2.4"
                strokeDasharray={dashed ? '6 4' : undefined}
                strokeLinejoin="round"
              />
            )}
      </svg>
    </div>
  )
}

export function CircuitLayoutCompare({
  leftCircuit = null,
  rightCircuit = null,
  layouts: injectedLayouts = null,
  defaultMode = 'side',
  defaultCurvature = false,
  onPreviewOpenChange,
  onRegisterPreviewClose,
}) {
  const [mode, setMode] = useState(defaultMode)
  const [curvature, setCurvature] = useState(defaultCurvature)
  const [loadState, setLoadState] = useState({ status: 'idle', left: null, right: null })
  const [exportMessage, setExportMessage] = useState('')
  const [preview, setPreview] = useState({ open: false, url: null })

  const leftId = leftCircuit?.circuitId ?? null
  const rightId = rightCircuit?.circuitId ?? null

  useEffect(() => {
    if (injectedLayouts) return undefined

    let cancelled = false
    async function load() {
      if (!leftId && !rightId) {
        setLoadState({ status: 'empty', left: null, right: null })
        return
      }
      setLoadState({ status: 'loading', left: null, right: null })
      try {
        const [left, right] = await Promise.all([
          leftId ? loadCircuitLayout(leftId) : Promise.resolve(null),
          rightId ? loadCircuitLayout(rightId) : Promise.resolve(null),
        ])
        if (cancelled) return
        if (!left && !right) {
          setLoadState({ status: 'error', left: null, right: null })
          return
        }
        setLoadState({ status: 'ready', left, right })
      } catch {
        if (!cancelled) setLoadState({ status: 'error', left: null, right: null })
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [injectedLayouts, leftId, rightId])

  useEffect(() => {
    return () => {
      if (preview.url) URL.revokeObjectURL(preview.url)
    }
  }, [preview.url])

  useEffect(() => {
    onPreviewOpenChange?.(preview.open)
    return () => onPreviewOpenChange?.(false)
  }, [onPreviewOpenChange, preview.open])

  const closePreview = () => {
    setPreview((current) => {
      if (current.url) URL.revokeObjectURL(current.url)
      return { open: false, url: null }
    })
  }

  useEffect(() => {
    onRegisterPreviewClose?.(closePreview)
    return () => onRegisterPreviewClose?.(null)
  })

  const resolvedState = injectedLayouts
    ? { status: 'ready', left: injectedLayouts.left ?? null, right: injectedLayouts.right ?? null }
    : loadState

  // 轮廓加载失败时隐藏整块，不影响现有对比内容。
  if (resolvedState.status === 'error' || resolvedState.status === 'empty') return null

  const leftLayout = resolvedState.left
  const rightLayout = resolvedState.right
  const scaleSpanM = sharedScaleSpanM([leftLayout, rightLayout])
  const metrics = buildLayoutCompareMetrics(leftCircuit, rightCircuit, leftLayout, rightLayout)
  const canExport = Boolean(leftLayout && rightLayout && leftCircuit && rightCircuit)

  const handleExport = async () => {
    setExportMessage('')
    try {
      const canvas = document.createElement('canvas')
      await drawComparePoster(canvas, {
        leftCircuit,
        rightCircuit,
        leftLayout,
        rightLayout,
        mode,
        curvature,
      })
      const result = await exportCanvasPng(canvas, {
        filename: comparePosterFilename(leftCircuit, rightCircuit),
        onAndroidPreview: (blob) => {
          const url = blobToObjectUrl(blob)
          setPreview({ open: true, url })
        },
      })
      if (!result.ok) setExportMessage(result.message)
      else if (result.mode === 'android-preview') setExportMessage(result.hint)
    } catch {
      setExportMessage('导出失败，请截图保存')
    }
  }

  return (
    <section className="circuitCompareSection circuitLayoutCompare" aria-label="赛道轮廓">
      <h3>赛道轮廓</h3>
      <p className="circuitCompareNote">两站共用同一米制比例尺，北向上，不做拉伸。长度差按轮廓实测。</p>

      <div className="circuitLayoutToolbar">
        <div className="circuitLayoutToggle" role="group" aria-label="轮廓排列">
          <button type="button" className={mode === 'side' ? 'isActive' : ''} onClick={() => setMode('side')}>
            并排
          </button>
          <button
            type="button"
            className={mode === 'overlay' ? 'isActive' : ''}
            onClick={() => setMode('overlay')}
            disabled={!leftLayout || !rightLayout}
          >
            1:1 叠放
          </button>
        </div>
        <div className="circuitLayoutToggle" role="group" aria-label="轮廓着色">
          <button type="button" className={!curvature ? 'isActive' : ''} onClick={() => setCurvature(false)}>
            单色
          </button>
          <button type="button" className={curvature ? 'isActive' : ''} onClick={() => setCurvature(true)}>
            曲率着色
          </button>
        </div>
        <button type="button" onClick={() => void handleExport()} disabled={!canExport}>
          生成对比长图
        </button>
      </div>

      {resolvedState.status === 'loading' || resolvedState.status === 'idle' ? (
        <p className="circuitCompareNote">轮廓读取中…</p>
      ) : mode === 'overlay' && leftLayout && rightLayout ? (
        <div className="circuitLayoutOverlay">
          <svg viewBox={`0 0 ${VIEW} ${VIEW}`} role="img" aria-label="1:1 叠放轮廓">
            <LayoutOverlayPaths
              layout={leftLayout}
              scaleSpanM={scaleSpanM}
              color={LEFT_COLOR}
              dashed={false}
              curvature={curvature}
            />
            <LayoutOverlayPaths
              layout={rightLayout}
              scaleSpanM={scaleSpanM}
              color={RIGHT_COLOR}
              dashed
              curvature={curvature}
            />
          </svg>
          <p className="circuitLayoutLegend">
            <span>{circuitName(leftCircuit)} 实线</span>
            <span>{circuitName(rightCircuit)} 虚线</span>
          </p>
        </div>
      ) : (
        <div className="circuitLayoutSide">
          <LayoutSvg
            layout={leftLayout}
            scaleSpanM={scaleSpanM}
            color={LEFT_COLOR}
            dashed={false}
            curvature={curvature}
            title={circuitName(leftCircuit)}
          />
          {rightCircuit ? (
            <LayoutSvg
              layout={rightLayout}
              scaleSpanM={scaleSpanM}
              color={RIGHT_COLOR}
              dashed={false}
              curvature={curvature}
              title={circuitName(rightCircuit)}
            />
          ) : null}
        </div>
      )}

      {curvature ? (
        <p className="circuitLayoutLegend">
          <span className="isStraight">直道</span>
          <span className="isMedium">中速弯</span>
          <span className="isHeavy">重刹弯</span>
        </p>
      ) : null}

      <div className="circuitLayoutMetrics">
        <MetricChip
          label="实测长度差"
          value={formatSignedKmFromMeters(metrics.measuredLength.delta)}
          detail={`${formatKmFromMeters(metrics.measuredLength.left)} / ${formatKmFromMeters(metrics.measuredLength.right)}`}
        />
        <MetricChip
          label="直道占比"
          value={`${formatRatio(metrics.straightRatio.left)} / ${formatRatio(metrics.straightRatio.right)}`}
        />
        <MetricChip
          label="弯角密度"
          value={`${formatDensity(metrics.cornerDensity.left)} / ${formatDensity(metrics.cornerDensity.right)}`}
        />
      </div>

      {exportMessage ? <p className="circuitCompareNote">{exportMessage}</p> : null}
      <p className="circuitLayoutDisclaimer">{DISCLAIMER}</p>

      <ComparePosterPreview
        open={preview.open}
        imageUrl={preview.url}
        leftCircuit={leftCircuit}
        rightCircuit={rightCircuit}
        onClose={closePreview}
      />
    </section>
  )
}

function LayoutOverlayPaths({ layout, scaleSpanM, color, dashed, curvature }) {
  const projector = createSharedScaleProjector({ width: VIEW, height: VIEW, padding: 18, scaleSpanM })
  if (!layout?.points?.length) return null
  if (!curvature) {
    return (
      <path
        d={pointsToSvgPath(layout.points, projector.project)}
        fill="none"
        stroke={color}
        strokeWidth="2.4"
        strokeDasharray={dashed ? '6 4' : undefined}
      />
    )
  }
  return closedClassPolylines(layout.points, layout.classes).map((run, index) => (
    <path
      key={`${layout.circuitId}-${run.className}-${index}`}
      d={pointsToSvgPath(run.points, projector.project, { close: false })}
      fill="none"
      stroke={CURVATURE_CLASS_COLORS[run.className]}
      strokeWidth="2.4"
      strokeDasharray={dashed ? '6 4' : undefined}
    />
  ))
}

function MetricChip({ label, value, detail }) {
  return (
    <div className="circuitLayoutMetric">
      <span>{label}</span>
      <strong>{value}</strong>
      {detail ? <em>{detail}</em> : null}
    </div>
  )
}
