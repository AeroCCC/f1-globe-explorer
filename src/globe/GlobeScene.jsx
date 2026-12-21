import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Preload, Stars, useTexture } from '@react-three/drei'
import { AdditiveBlending, BackSide } from 'three'
import {
  getCameraPositionForViewport,
  getFogRangeForViewport,
  getGlobeScaleForViewport,
  getOrbitMaxDistanceForViewport,
  globeConfig,
} from './globeConfig'
import { isMobileViewport } from '../features/app-state/useViewportMode'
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
    if (earthRef.current?.quaternion && targetRotation) {
      stepFocusQuaternion(earthRef.current.quaternion, targetRotation, delta, 3.8)
    }

    if (cloudsRef.current) {
      cloudsRef.current.rotation.y += delta * 0.018
    }
  })

  return (
    <group ref={earthRef} rotation={initialRotation} scale={globeScale}>
      <mesh>
        <sphereGeometry args={[2, 128, 128]} />
        <meshStandardMaterial
          map={earthMap}
          normalMap={normalMap}
          roughness={0.72}
          metalness={0.03}
        />
      </mesh>

      <mesh ref={cloudsRef}>
        <sphereGeometry args={[2.018, 128, 128]} />
        <meshStandardMaterial
          map={cloudMap}
          transparent
          opacity={0.42}
          depthWrite={false}
        />
      </mesh>

      <mesh scale={1.035}>
        <sphereGeometry args={[2, 96, 96]} />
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
}) {
  const earthRef = useRef(null)
  const [camera] = useState(readInitialCamera)

  return (
    <Canvas
      className="globeCanvas"
      camera={camera}
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true }}
    >
      <color attach="background" args={['#050914']} />
      <ResponsiveFog />
      <SceneLights />
      <ResponsiveCamera />
      <Stars radius={90} depth={48} count={1800} factor={3.2} saturation={0} fade speed={0.35} />

      <Suspense fallback={null}>
        <Earth
          earthRef={earthRef}
          circuits={circuits}
          selectedCircuitId={selectedCircuitId}
          focusedCircuitId={focusedCircuitId}
          hoveredCircuitId={hoveredCircuitId}
          compareCircuitIds={compareCircuitIds}
          suppressTooltips={suppressTooltips}
          onHoverCircuit={onHoverCircuit}
          onSelectCircuit={onSelectCircuit}
        />
        <Preload all />
      </Suspense>

      <ResponsiveOrbitControls onUserControlGlobe={onUserControlGlobe} />
      <GlobeFocusController earthRef={earthRef} focusedCircuitId={focusedCircuitId} />
    </Canvas>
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
