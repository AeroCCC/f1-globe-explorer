import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { attachWebGLContextRecovery, isPageHidden, readDocumentVisibility } from '../../globe/globeRuntime.js'
import { subscribeAppVisibility } from '../../platform/nativeBridge.js'
import { getCanvasFrameloop } from '../../platform/appVisibility.js'
import { loadGrandstands } from '../grandstands/loadGrandstands.js'
import { nextContextLossState } from '../app-state/stageOwner.js'
import { Grandstand3DErrorBoundary } from './Grandstand3DErrorBoundary.jsx'
import { Grandstand3DScene } from './Grandstand3DScene.jsx'
import {
  clampFov,
  clampPitch,
  clampRow,
  enuToThree,
  formatStandHudTitle,
  grassLevelLabel,
  nearestTrackDistanceM,
  readSeatPose,
  relativeScreenBearing,
  visibleCornerLabels,
} from './grandstand3dMath.js'
import { getInitialQualityPreset, nextLowerQuality, resolveQualityTier } from './grandstand3dQuality.js'
import './grandstand3d.css'

const SKY_CLEAR_COLOR = '#8fb4d4'

function FallbackPanel({ message, onClose, onReload }) {
  return (
    <div className="grandstand3dFallback" role="alert">
      <p>{message}</p>
      <div className="grandstand3dFallbackActions">
        {onReload ? (
          <button type="button" onClick={onReload}>
            重新加载 3D
          </button>
        ) : null}
        <button type="button" onClick={onClose}>
          返回 2D 看台图
        </button>
      </div>
    </div>
  )
}

export default function Grandstand3DView({
  circuitId = 'shanghai',
  standId,
  section,
  row,
  onChangeSeat,
  onClose,
  onContextLostTwice,
}) {
  const [payload, setPayload] = useState(null)
  const [loadError, setLoadError] = useState(false)

  useEffect(() => {
    let cancelled = false
    loadGrandstands(circuitId)
      .then((result) => {
        if (cancelled) return
        if (!result) {
          setLoadError(true)
          return
        }
        setPayload(result)
        setLoadError(false)
      })
      .catch(() => {
        if (!cancelled) setLoadError(true)
      })
    return () => {
      cancelled = true
    }
  }, [circuitId])

  const pack = payload?.pack
  const layout = payload?.layout
  const stands = useMemo(() => pack?.grandstands?.filter((stand) => stand.view3d) ?? [], [pack])
  const stand = stands.find((item) => item.id === standId) ?? stands[0]
  const lookRef = useRef({ yaw: 0, pitch: -0.08, fov: 62 })
  const dragRef = useRef(null)
  const pinchRef = useRef(null)
  const [qualityId, setQualityId] = useState(() => getInitialQualityPreset())
  const [paused, setPaused] = useState(() =>
    isPageHidden(readDocumentVisibility(typeof document === 'undefined' ? undefined : document)),
  )
  const [contextLost, setContextLost] = useState(false)
  const [failed, setFailed] = useState(false)
  const [canvasKey, setCanvasKey] = useState(0)
  const lossCountRef = useRef(0)
  const detachRef = useRef(null)
  const glRef = useRef(null)
  const qualityLockRef = useRef(0)
  const quality = resolveQualityTier(qualityId)
  const pose = useMemo(() => {
    if (!layout || !pack || !stand) {
      return { three: [0, 2, 0], yaw: 0, pitch: -0.08, enu: [0, 0], height: 2 }
    }
    return readSeatPose(layout, pack, stand.id, section ?? stand.view3d.defaultView.section, row ?? stand.view3d.defaultView.row)
  }, [layout, pack, row, section, stand])

  useEffect(() => {
    lookRef.current.yaw = pose.yaw
    lookRef.current.pitch = pose.pitch
  }, [pose.pitch, pose.yaw, stand?.id, section, row])

  useEffect(() => subscribeAppVisibility((state) => setPaused(isPageHidden(state))), [])

  useEffect(() => () => detachRef.current?.(), [])

  const hud = useMemo(() => {
    if (!layout || !stand) {
      return { distance: 0, height: 0, corners: [], screenLabel: '附近无大屏幕' }
    }
    const screen = stand.view3d.screens?.[0]
    const screenThree = screen ? enuToThree(screen.point[0], screen.point[1], 8) : null
    return {
      distance: nearestTrackDistanceM(layout.points, pose.enu),
      height: pose.height,
      corners: visibleCornerLabels(stand),
      screenLabel: screen
        ? `${screen.label} · ${relativeScreenBearing(pose.three, pose.yaw, screenThree)}`
        : '附近无大屏幕',
    }
  }, [layout, pose, stand])

  const applySeat = (next) => {
    onChangeSeat?.({
      standId: next.standId ?? stand.id,
      section: next.section ?? section ?? stand.view3d.defaultView.section,
      row: clampRow(
        (stands.find((item) => item.id === (next.standId ?? stand.id)) ?? stand).view3d,
        next.row ?? row ?? stand.view3d.defaultView.row,
      ),
    })
  }

  const handlePointerDown = (event) => {
    dragRef.current = { x: event.clientX, y: event.clientY, yaw: lookRef.current.yaw, pitch: lookRef.current.pitch }
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  const handlePointerMove = (event) => {
    if (!dragRef.current) return
    const dx = event.clientX - dragRef.current.x
    const dy = event.clientY - dragRef.current.y
    lookRef.current.yaw = dragRef.current.yaw - dx * 0.005
    lookRef.current.pitch = clampPitch(dragRef.current.pitch - dy * 0.005)
  }

  const handlePointerUp = () => {
    dragRef.current = null
  }

  const handleWheel = (event) => {
    event.preventDefault()
    lookRef.current.fov = clampFov(lookRef.current.fov + event.deltaY * 0.02)
  }

  const handleTouchMove = (event) => {
    if (event.touches.length !== 2) return
    const dist = Math.hypot(
      event.touches[0].clientX - event.touches[1].clientX,
      event.touches[0].clientY - event.touches[1].clientY,
    )
    if (pinchRef.current) {
      lookRef.current.fov = clampFov(lookRef.current.fov + (pinchRef.current - dist) * 0.04)
    }
    pinchRef.current = dist
  }

  const applySkyClear = (gl) => {
    gl?.setClearColor?.(SKY_CLEAR_COLOR, 1)
  }

  const reloadCanvas = () => {
    setContextLost(false)
    setCanvasKey((current) => current + 1)
  }

  const handleCreated = ({ gl }) => {
    glRef.current = gl
    applySkyClear(gl)
    detachRef.current?.()
    detachRef.current = attachWebGLContextRecovery(gl?.domElement, {
      onLost: () => {
        const next = nextContextLossState({ consecutiveLosses: lossCountRef.current })
        lossCountRef.current = next.consecutiveLosses
        setContextLost(true)
        if (next.sessionDisabled) onContextLostTwice?.()
      },
      onRestored: () => {
        const next = nextContextLossState({ consecutiveLosses: lossCountRef.current, restored: true })
        lossCountRef.current = next.consecutiveLosses
        // 恢复后重设清屏色，并重建 Canvas，避免天空掉回纯黑。
        applySkyClear(glRef.current)
        setContextLost(false)
        setCanvasKey((current) => current + 1)
      },
    })
  }

  const handleAutoDrop = useCallback(() => {
    if (Date.now() < qualityLockRef.current) return
    setQualityId((current) => nextLowerQuality(current))
  }, [])

  if (failed || loadError) {
    return <FallbackPanel message="3D 视野暂不可用，已回到 2D 看台图。" onClose={onClose} />
  }

  if (!pack || !layout || !stand) {
    return (
      <div className="grandstand3dOverlay" role="status">
        <p className="grandstand3dFallback">正在加载 3D 看台视野…</p>
      </div>
    )
  }

  const sections = stand.view3d.sections ?? []
  const isGrass = stand.view3d.kind === 'grass'
  const currentRow = clampRow(stand.view3d, row ?? stand.view3d.defaultView.row)
  const currentSection = section ?? stand.view3d.defaultView.section

  return (
    <Grandstand3DErrorBoundary
      onError={() => setFailed(true)}
      fallback={<FallbackPanel message="3D 视野暂不可用，已回到 2D 看台图。" onClose={onClose} />}
    >
      <div className="grandstand3dOverlay" role="dialog" aria-modal="true" aria-label="3D 第一人称看台视野">
        <div
          className="grandstand3dCanvasWrap"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
          onTouchMove={handleTouchMove}
          onTouchEnd={() => {
            pinchRef.current = null
          }}
        >
          <Canvas
            key={canvasKey}
            className="grandstand3dCanvas"
            dpr={[1, quality.dpr]}
            camera={{ fov: 62, near: 0.1, far: 4000, position: pose.three }}
            frameloop={getCanvasFrameloop(paused)}
            onCreated={handleCreated}
            shadows={quality.shadows ? 'percentage' : false}
            gl={{ antialias: qualityId !== 'low', powerPreference: 'high-performance' }}
          >
            <Grandstand3DScene
              layout={layout}
              pack={pack}
              standId={stand.id}
              section={currentSection}
              row={currentRow}
              lookRef={lookRef}
              qualityId={qualityId}
              paused={paused}
              onAutoQualityDrop={handleAutoDrop}
            />
          </Canvas>
        </div>

        <header className="grandstand3dHud">
          <button type="button" className="grandstand3dBack" onClick={onClose}>
            返回 2D
          </button>
          <div>
            <strong>{formatStandHudTitle(stand, currentSection, currentRow)}</strong>
            <p>距赛道约 {hud.distance.toFixed(0)} m（模拟）</p>
            <p>视点离地约 {hud.height.toFixed(1)} m（模拟）</p>
            <p>分区参考可见范围：{hud.corners.join('、') || '模拟视野'}</p>
            <p>大屏：{hud.screenLabel}</p>
          </div>
          <div className="grandstand3dQuality" role="group" aria-label="画质">
            {['high', 'medium', 'low'].map((id) => (
              <button
                key={id}
                type="button"
                className={qualityId === id ? 'isActive' : ''}
                onClick={() => {
                  qualityLockRef.current = Date.now() + 8000
                  setQualityId(id)
                }}
              >
                {resolveQualityTier(id).label}
              </button>
            ))}
          </div>
        </header>

        <div className="grandstand3dChips" aria-label="切换分区">
          {stands.map((item) => (
            <button
              key={item.id}
              type="button"
              className={item.id === stand.id ? 'isActive' : ''}
              onClick={() =>
                applySeat({
                  standId: item.id,
                  section: item.view3d.defaultView.section,
                  row: item.view3d.defaultView.row,
                })
              }
            >
              {item.shortName}
            </button>
          ))}
        </div>

        <div className="grandstand3dSeatBar">
          {isGrass ? (
            stand.view3d.slopeLevels.map((level) => (
              <button
                key={level}
                type="button"
                className={currentRow === level ? 'isActive' : ''}
                onClick={() => applySeat({ row: level })}
              >
                {grassLevelLabel(level)}
              </button>
            ))
          ) : (
            <>
              <label>
                区
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, sections.length - 1)}
                  value={Math.max(0, sections.findIndex((item) => String(item.id) === String(currentSection)))}
                  onChange={(event) => applySeat({ section: sections[Number(event.target.value)]?.id })}
                />
              </label>
              <label>
                排
                <input
                  type="range"
                  min={stand.view3d.rows.min}
                  max={stand.view3d.rows.max}
                  value={currentRow}
                  onChange={(event) => applySeat({ row: Number(event.target.value) })}
                />
                <button type="button" onClick={() => applySeat({ row: currentRow - 1 })}>
                  −
                </button>
                <input
                  type="number"
                  min={stand.view3d.rows.min}
                  max={stand.view3d.rows.max}
                  value={currentRow}
                  onChange={(event) => applySeat({ row: event.target.value })}
                />
                <button type="button" onClick={() => applySeat({ row: currentRow + 1 })}>
                  +
                </button>
              </label>
            </>
          )}
        </div>

        <p className="grandstand3dDisclaimer">{pack.view3dDefaults?.disclaimer3d}</p>

        {contextLost ? (
          <FallbackPanel
            message="3D 视野正在恢复。若无法恢复，请重新加载或返回 2D 看台图。"
            onClose={onClose}
            onReload={reloadCanvas}
          />
        ) : null}
      </div>
    </Grandstand3DErrorBoundary>
  )
}
