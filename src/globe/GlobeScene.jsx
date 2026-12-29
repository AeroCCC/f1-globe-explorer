import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Preload, Stars, useTexture } from '@react-three/drei'
import { AdditiveBlending, BackSide } from 'three'
import {
  getCameraPositionForViewport,
  getFogRangeForViewport,
  getGlobeRenderProfile,
  getGlobeScaleForViewport,
  getOrbitMaxDistanceForViewport,
  globeConfig,
  resolveGlobeRenderPlatform,
} from './globeConfig'
import {
  attachWebGLContextRecovery,
  clampFrameDelta,
  isPageHidden,
  readDocumentVisibility,
} from './globeRuntime'
import { subscribeAppVisibility } from '../platform/nativeBridge'
import { getCanvasFrameloop } from '../platform/appVisibility'
import { createGlobeWebGLRenderer } from './webglSupport'
import { isMobileViewport, useViewportMode } from '../features/app-state/useViewportMode'
import { GlobeMarker } from './GlobeMarker'
import { getFocusedGlobeRotation } from './geo'
import { refocusGlobeOnCircuit, stepFocusQuaternion } from './globeFocus'

function Earth({
  earthRef,
  circuits,
  selectedCircuitId,
  focusedCircuitId,
  hoveredCircuitId,
  compareCircuitIds = [],
  suppressTooltips = false,
  paused = false,
  renderProfile,
  onHoverCircuit,
  onSelectCircuit,
}) {
  const cloudsRef = useRef()
  const { size } = useThree()
  const globeScale = getGlobeScaleForViewport(size.width, size.height)
  const focusedCircuit = useMemo(
    () => circuits.find((circuit) => circuit.circuitId === focusedCircuitId),
    [circuits, focusedCircuitId],
  )
  const targetRotation = useMemo(() => {
    if (!focusedCircuit) {
      return null
    }

    return getFocusedGlobeRotation(focusedCircuit.latitude, focusedCircuit.longitude)
  }, [focusedCircuit])
  const [initialRotation] = useState(() => targetRotation ?? globeConfig.initialRotation)
  const [earthMap, normalMap, cloudMap] = useTexture([
    globeConfig.textures.color,
    globeConfig.textures.bump,
    globeConfig.textures.clouds,
  ])

  useFrame((_, delta) => {
    if (paused) return

    const frameDelta = clampFrameDelta(delta)

    if (earthRef.current?.quaternion && targetRotation) {
      stepFocusQuaternion(earthRef.current.quaternion, targetRotation, frameDelta, 3.8)
    }

    if (cloudsRef.current) {
      cloudsRef.current.rotation.y += frameDelta * 0.018
    }
  })

  return (
    <group ref={earthRef} rotation={initialRotation} scale={globeScale}>
      <mesh>
        <sphereGeometry args={[2, renderProfile.earthSegments, renderProfile.earthSegments]} />
        <meshStandardMaterial
          map={earthMap}
          normalMap={normalMap}
          roughness={0.72}
          metalness={0.03}
        />
      </mesh>

      <mesh ref={cloudsRef}>
        <sphereGeometry args={[2.018, renderProfile.cloudSegments, renderProfile.cloudSegments]} />
        <meshStandardMaterial
          map={cloudMap}
          transparent
          opacity={0.42}
          depthWrite={false}
        />
      </mesh>

      <mesh scale={1.035}>
        <sphereGeometry args={[2, renderProfile.atmosphereSegments, renderProfile.atmosphereSegments]} />
        <meshBasicMaterial
          color="#5ab8ff"
          transparent
          opacity={0.13}
          side={BackSide}
          blending={AdditiveBlending}
        />
      </mesh>

      {circuits.map((circuit) => {
        const selected = circuit.circuitId === selectedCircuitId
        const compared = compareCircuitIds.includes(circuit.circuitId)

        const hovered =
          circuit.circuitId === hoveredCircuitId || (!isMobileViewport(size.width) && selected)

        return (
          <GlobeMarker
            key={circuit.circuitId}
            circuit={circuit}
            selected={selected}
            compared={compared}
            hovered={hovered}
            paused={paused}
            suppressTooltip={suppressTooltips}
            onHover={onHoverCircuit}
            onSelect={onSelectCircuit}
          />
        )
      })}
    </group>
  )
}

function SceneLights() {
  const lighting = globeConfig.lighting

  return (
    <>
      <ambientLight intensity={lighting.ambientIntensity} />
      <hemisphereLight args={[lighting.hemisphereSky, lighting.hemisphereGround, lighting.hemisphereIntensity]} />
      <directionalLight position={lighting.keyPosition} intensity={lighting.keyIntensity} />
      <pointLight position={lighting.rimPosition} color={lighting.rimColor} intensity={lighting.rimIntensity} />
    </>
  )
}

function GlobeFocusController({ earthRef, focusedCircuitId }) {
  const camera = useThree((state) => state.camera)
  const controls = useThree((state) => state.controls)
  const width = useThree((state) => state.size.width)
  const height = useThree((state) => state.size.height)
  const previousFocusedCircuitId = useRef(focusedCircuitId)

  useFrame(() => {
    if (previousFocusedCircuitId.current === focusedCircuitId) return
    if (focusedCircuitId && (!earthRef.current || !controls)) return

    // OrbitControls moves the camera. Circuit focus rotates the earth against the
    // default camera, so a new focus bakes that orbit into the earth and eases back.
    if (focusedCircuitId && earthRef.current) {
      refocusGlobeOnCircuit(
        earthRef.current,
        camera,
        controls,
        getCameraPositionForViewport(width, height),
      )
    }

    previousFocusedCircuitId.current = focusedCircuitId
  }, -2)

  return null
}

function ResponsiveOrbitControls({ onUserControlGlobe }) {
  const width = useThree((state) => state.size.width)
  const height = useThree((state) => state.size.height)

  return (
    <OrbitControls
      makeDefault
      target={[0, 0, 0]}
      enablePan={globeConfig.controls.enablePan}
      enableDamping={globeConfig.controls.enableDamping}
      dampingFactor={globeConfig.controls.dampingFactor}
      rotateSpeed={globeConfig.controls.rotateSpeed}
      zoomSpeed={globeConfig.controls.zoomSpeed}
      minDistance={globeConfig.controls.minDistance}
      maxDistance={getOrbitMaxDistanceForViewport(width, height)}
      onStart={onUserControlGlobe}
    />
  )
}

function ResponsiveCamera() {
  const camera = useThree((state) => state.camera)
  const controls = useThree((state) => state.controls)
  const width = useThree((state) => state.size.width)
  const height = useThree((state) => state.size.height)
  const controlsRef = useRef(null)
  const appliedPositionRef = useRef(null)

  useEffect(() => {
    controlsRef.current = controls
  }, [controls])

  useEffect(() => {
    const [x, y, z] = getCameraPositionForViewport(width, height)
    const previous = appliedPositionRef.current
    if (previous && previous[0] === x && previous[1] === y && previous[2] === z) return

    appliedPositionRef.current = [x, y, z]
    camera.position.set(x, y, z)
    camera.lookAt(0, 0, 0)
    camera.updateProjectionMatrix()
    controlsRef.current?.update?.()
  }, [camera, height, width])

  return null
}

function ResponsiveFog() {
  const width = useThree((state) => state.size.width)
  const height = useThree((state) => state.size.height)
  const [fogNear, fogFar] = getFogRangeForViewport(width, height)

  return <fog attach="fog" color="#050914" near={fogNear} far={fogFar} />
}

function GlobeRecoveryOverlay({ onReload }) {
  return (
    <div className="globeRecoveryOverlay" role="status" aria-live="polite">
      <p>3D 地球正在恢复渲染…</p>
      <button type="button" onClick={onReload}>
        重新加载视图
      </button>
    </div>
  )
}

export function GlobeScene({
  circuits = [],
  selectedCircuitId,
  focusedCircuitId,
  hoveredCircuitId,
  compareCircuitIds = [],
  suppressTooltips = false,
  onHoverCircuit,
  onSelectCircuit,
  onUserControlGlobe,
  onRenderFailure,
}) {
  const earthRef = useRef(null)
  const detachContextRef = useRef(null)
  const [camera] = useState(readInitialCamera)
  const isMobile = useViewportMode()
  // 把运行时平台一并传入：原生 Android 平板即使宽于 768px 也使用移动 3D 档。
  const renderPlatform = resolveGlobeRenderPlatform()
  const renderProfile = useMemo(
    () => getGlobeRenderProfile({ isMobile, platform: renderPlatform }),
    [isMobile, renderPlatform],
  )
  const [animationsPaused, setAnimationsPaused] = useState(() =>
    isPageHidden(readDocumentVisibility(typeof document === 'undefined' ? undefined : document)),
  )
  const [contextLost, setContextLost] = useState(false)
  const [canvasKey, setCanvasKey] = useState(0)

  useEffect(() => {
    // 同时覆盖浏览器 visibilitychange 与原生 iOS / Android appStateChange；卸载时必须跑完返回的清理函数。
    return subscribeAppVisibility((visibilityState) => {
      setAnimationsPaused(isPageHidden(visibilityState))
    })
  }, [])

  useEffect(() => {
    return () => {
      detachContextRef.current?.()
      detachContextRef.current = null
    }
  }, [canvasKey])

  const handleCanvasCreated = ({ gl }) => {
    detachContextRef.current?.()
    detachContextRef.current = attachWebGLContextRecovery(gl?.domElement, {
      onLost: () => setContextLost(true),
      onRestored: () => setContextLost(false),
    })
  }

  const handleReloadView = () => {
    setContextLost(false)
    setCanvasKey((current) => current + 1)
  }

  return (
    <>
      <Canvas
        key={canvasKey}
        className="globeCanvas"
        camera={camera}
        dpr={renderProfile.dpr}
        gl={(defaultProps) => createGlobeWebGLRenderer(defaultProps, onRenderFailure)}
        // 后台把 frameloop 切到 never，真正停掉 R3F 循环；回前台再恢复 always。
        frameloop={getCanvasFrameloop(animationsPaused)}
        onCreated={handleCanvasCreated}
      >
        <color attach="background" args={['#050914']} />
        <ResponsiveFog />
        <SceneLights />
        <ResponsiveCamera />
        <Stars
          radius={90}
          depth={48}
          count={renderProfile.starsCount}
          factor={3.2}
          saturation={0}
          fade
          speed={0.35}
        />

        <Suspense fallback={null}>
          <Earth
            earthRef={earthRef}
            circuits={circuits}
            selectedCircuitId={selectedCircuitId}
            focusedCircuitId={focusedCircuitId}
            hoveredCircuitId={hoveredCircuitId}
            compareCircuitIds={compareCircuitIds}
            suppressTooltips={suppressTooltips}
            paused={animationsPaused}
            renderProfile={renderProfile}
            onHoverCircuit={onHoverCircuit}
            onSelectCircuit={onSelectCircuit}
          />
          <Preload all />
        </Suspense>

        <ResponsiveOrbitControls onUserControlGlobe={onUserControlGlobe} />
        <GlobeFocusController earthRef={earthRef} focusedCircuitId={focusedCircuitId} />
      </Canvas>
      {contextLost ? <GlobeRecoveryOverlay onReload={handleReloadView} /> : null}
    </>
  )
}

function readInitialCamera() {
  const position =
    typeof window === 'undefined'
      ? globeConfig.camera.position
      : getCameraPositionForViewport(window.innerWidth, window.innerHeight)

  return {
    position,
    fov: globeConfig.camera.fov,
  }
}
