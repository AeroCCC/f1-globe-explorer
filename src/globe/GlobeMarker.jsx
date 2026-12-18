import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending } from 'three'
import { latLngToVector3 } from './geo'
import { GlobeTooltip } from './GlobeTooltip'
import { MARKER_HIT_RADIUS, isMarkerDrag, shouldIgnoreMarkerHover } from './markerPointer'
import { getMarkerVisualState } from './markerVisuals'

export function GlobeMarker({ circuit, selected, hovered, onHover, onSelect }) {
  const coreRef = useRef()
  const haloRef = useRef()
  const ringRef = useRef()
  const pointerSessionRef = useRef(null)

  useEffect(() => () => pointerSessionRef.current?.release(), [])
  const position = useMemo(
    () => latLngToVector3(circuit.latitude, circuit.longitude, selected ? 2.072 : 2.058),
    [circuit.latitude, circuit.longitude, selected],
  )

  useFrame(({ clock }) => {
    const visual = getMarkerVisualState({ selected, hovered, elapsed: clock.elapsedTime })

    if (coreRef.current) {
      const scale = visual.coreRadius / 0.032
      coreRef.current.scale.setScalar(scale)
    }

    if (haloRef.current) {
      const scale = visual.haloRadius / 0.046
      haloRef.current.scale.setScalar(scale)
      haloRef.current.material.opacity = visual.haloOpacity
    }

    if (ringRef.current) {
      ringRef.current.scale.setScalar(visual.ringScale)
      ringRef.current.material.opacity = visual.ringOpacity
    }
  })

  const handlePointerDown = (event) => {
    event.stopPropagation()
    pointerSessionRef.current?.release()

    const start = readClientPoint(event)
    if (!start || typeof window === 'undefined') {
      pointerSessionRef.current = null
      return
    }

    const pointerId = event.nativeEvent?.pointerId ?? event.pointerId
    pointerSessionRef.current = trackMarkerPointer({
      start,
      pointerId,
      onSelect: () => onSelect(circuit.circuitId),
    })
  }

  const handlePointerOver = (event) => {
    event.stopPropagation()
    if (shouldIgnoreMarkerHover(readPointerType(event))) return
    onHover(circuit.circuitId)
  }

  const handlePointerOut = (event) => {
    event.stopPropagation()
    if (shouldIgnoreMarkerHover(readPointerType(event))) return
    onHover(null)
  }

  return (
    <group position={position}>
      <mesh
        userData={{ circuitId: circuit.circuitId }}
        onPointerDown={handlePointerDown}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      >
        <sphereGeometry args={[MARKER_HIT_RADIUS, 16, 16]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      <mesh ref={ringRef}>
        <sphereGeometry args={[0.095, 32, 32]} />
        <meshBasicMaterial
          color="#e10600"
          transparent
          opacity={selected ? 0.2 : 0}
          depthWrite={false}
          blending={AdditiveBlending}
        />
      </mesh>

      <mesh ref={coreRef}>
        <sphereGeometry args={[0.032, 24, 24]} />
        <meshBasicMaterial color={selected ? '#ff2f45' : '#f7fbff'} />
      </mesh>

      <mesh ref={haloRef}>
        <sphereGeometry args={[0.046, 24, 24]} />
        <meshBasicMaterial
          color={selected ? '#ff2f45' : '#5ab8ff'}
          transparent
          opacity={selected ? 0.32 : 0.18}
          depthWrite={false}
          blending={AdditiveBlending}
        />
      </mesh>

      {hovered ? <GlobeTooltip circuit={circuit} /> : null}
    </group>
  )
}

function readPointerType(event) {
  return event.pointerType ?? event.nativeEvent?.pointerType
}

function readClientPoint(event) {
  return clientPoint(event?.nativeEvent) ?? clientPoint(event)
}

function clientPoint(event) {
  if (!event || !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return null
  return { x: event.clientX, y: event.clientY }
}

function trackMarkerPointer({ start, pointerId, onSelect }) {
  const handlePointerUp = (nativeEvent) => {
    if (!matchesPointer(pointerId, nativeEvent)) return
    release()
    if (isMarkerDrag(start, { x: nativeEvent.clientX, y: nativeEvent.clientY })) return
    onSelect()
  }

  const handlePointerCancel = (nativeEvent) => {
    if (!matchesPointer(pointerId, nativeEvent)) return
    release()
  }

  const release = () => {
    window.removeEventListener('pointerup', handlePointerUp)
    window.removeEventListener('pointercancel', handlePointerCancel)
  }

  window.addEventListener('pointerup', handlePointerUp)
  window.addEventListener('pointercancel', handlePointerCancel)
  return { release }
}

function matchesPointer(pointerId, nativeEvent) {
  return pointerId == null || nativeEvent?.pointerId === pointerId
}
