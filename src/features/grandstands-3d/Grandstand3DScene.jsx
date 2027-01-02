import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { CanvasTexture, DoubleSide } from 'three'
import { clampFrameDelta } from '../../globe/globeRuntime.js'
import { carPose, createCarFleet, expandClasses, stepCars } from './grandstand3dCars.js'
import { disposeObject3D, disposeTracked } from './grandstand3dDispose.js'
import {
  createBarrierInstances,
  createFenceRibbon,
  createGrandstandGeometry,
  createGroundGeometry,
  createKerbRibbons,
  createRoofGeometry,
  createRunoffRibbons,
  createTrackRibbon,
  pitBuildingBoxes,
} from './grandstand3dGeometry.js'
import {
  buildTrackElevation,
  clampFov,
  clampPitch,
  enuToThree,
  prefersReducedMotion,
  resolveSeatPose,
} from './grandstand3dMath.js'
import { createFenceTexture, createKerbTexture } from './grandstand3dTextures.js'
import { createFrameDropMonitor, resolveQualityTier } from './grandstand3dQuality.js'

function LookCamera({ pose, lookRef, reducedMotion }) {
  const camera = useThree((state) => state.camera)
  const cameraRef = useRef(camera)
  const target = useRef(pose)

  useEffect(() => {
    cameraRef.current = camera
    target.current = pose
  }, [camera, pose])

  useFrame((_, delta) => {
    const viewCamera = cameraRef.current
    const look = lookRef.current
    const next = target.current
    const mix = reducedMotion ? 1 : 1 - Math.exp(-clampFrameDelta(delta) * 6)
    viewCamera.position.x += (next.three[0] - viewCamera.position.x) * mix
    viewCamera.position.y += (next.three[1] - viewCamera.position.y) * mix
    viewCamera.position.z += (next.three[2] - viewCamera.position.z) * mix
    const yaw = look.yaw
    const pitch = clampPitch(look.pitch)
    const lookX = viewCamera.position.x + Math.sin(yaw) * Math.cos(pitch)
    const lookY = viewCamera.position.y + Math.sin(pitch)
    const lookZ = viewCamera.position.z + Math.cos(yaw) * Math.cos(pitch)
    viewCamera.lookAt(lookX, lookY, lookZ)
    const fov = clampFov(look.fov)
    if (Math.abs(viewCamera.fov - fov) > 0.05) {
      viewCamera.fov = fov
      viewCamera.updateProjectionMatrix()
    }
  })

  return null
}

function Cars({ points, elevations, classes, count, paused }) {
  const group = useRef()
  const trailGroup = useRef()
  const fleet = useRef(createCarFleet(count, points.length))

  useEffect(() => {
    fleet.current = createCarFleet(count, points.length)
  }, [count, points.length])

  useFrame((_, delta) => {
    if (paused || !group.current) return
    fleet.current = stepCars(fleet.current, { classes, dt: clampFrameDelta(delta) })
    fleet.current.forEach((car, index) => {
      const pose = carPose(points, elevations, car.distance)
      const node = group.current.children[index]
      if (node) {
        node.position.set(...pose.three)
        node.rotation.y = pose.yaw
      }
      const trail = trailGroup.current?.children[index]
      if (!trail) return
      const trailPose = carPose(points, elevations, car.distance - 1.8)
      trail.position.set(...trailPose.three)
      trail.rotation.y = trailPose.yaw
    })
  })

  return (
    <>
      <group ref={group}>
        {Array.from({ length: count }, (_, index) => (
          <group key={index}>
            <mesh>
              <boxGeometry args={[2.1, 0.7, 4.8]} />
              <meshStandardMaterial color="#3d4658" roughness={0.38} />
            </mesh>
            <mesh position={[0, 0.08, 2.2]}>
              <boxGeometry args={[1.4, 0.16, 0.16]} />
              <meshStandardMaterial color="#ff3b4a" emissive="#ff3b4a" emissiveIntensity={1.8} />
            </mesh>
          </group>
        ))}
      </group>
      <group ref={trailGroup}>
        {Array.from({ length: count }, (_, index) => (
          <mesh key={`trail-${index}`}>
            <boxGeometry args={[1.1, 0.08, 3.4]} />
            <meshBasicMaterial color="#ff6b6b" transparent opacity={0.4} depthWrite={false} />
          </mesh>
        ))}
      </group>
    </>
  )
}

export function Grandstand3DScene({
  layout,
  pack,
  standId,
  section,
  row,
  lookRef,
  qualityId,
  paused,
  onAutoQualityDrop,
}) {
  const rootRef = useRef()
  const resourcesRef = useRef([])
  const dropMonitor = useRef(createFrameDropMonitor())
  const quality = resolveQualityTier(qualityId)
  const reducedMotion = prefersReducedMotion()
  const points = layout.points
  const elevations = useMemo(
    () => buildTrackElevation(points, pack.view3dDefaults?.elevationProfile),
    [pack.view3dDefaults, points],
  )
  const classes = useMemo(() => expandClasses(layout), [layout])
  const stand = pack.grandstands.find((item) => item.id === standId) ?? pack.grandstands[0]
  const pose = useMemo(
    () =>
      resolveSeatPose({
        points,
        elevations,
        view3d: stand.view3d,
        defaults: pack.view3dDefaults,
        section,
        row,
      }),
    [elevations, pack.view3dDefaults, points, row, section, stand.view3d],
  )

  const world = useMemo(() => {
    const tracked = []
    const ground = createGroundGeometry(points)
    const track = createTrackRibbon(points, elevations)
    const kerbs = createKerbRibbons(points, elevations)
    const runoff = createRunoffRibbons(points, elevations)
    const fenceL = createFenceRibbon(points, elevations, 1)
    const fenceR = createFenceRibbon(points, elevations, -1)
    const stands = pack.grandstands
      .filter((item) => item.view3d)
      .map((item) => ({
        id: item.id,
        geometry: createGrandstandGeometry(points, elevations, item),
        roof: createRoofGeometry(points, elevations, item),
        grass: item.view3d.kind === 'grass',
      }))
    const fenceMap = quality.fence === 'texture' ? createFenceTexture(CanvasTexture) : null
    const kerbMap = createKerbTexture(CanvasTexture)
    tracked.push(ground, track, kerbs.left, kerbs.right, runoff.left, runoff.right, fenceL, fenceR, fenceMap, kerbMap)
    stands.forEach((item) => {
      tracked.push(item.geometry, item.roof)
    })
    return { ground, track, kerbs, runoff, fenceL, fenceR, stands, fenceMap, kerbMap, tracked: tracked.filter(Boolean) }
  }, [elevations, pack.grandstands, points, quality.fence])

  useEffect(() => {
    resourcesRef.current = world.tracked
    const root = rootRef.current
    return () => {
      disposeTracked(resourcesRef.current)
      disposeObject3D(root)
    }
  }, [world])

  useFrame((_, delta) => {
    if (paused) return
    if (dropMonitor.current.push(delta * 1000)) onAutoQualityDrop?.()
  })

  const barrierStride = quality.barriers === 'all' ? 3 : quality.barriers === 'visible' ? 6 : 10
  const barriers = useMemo(() => {
    if (quality.barriers === 'simple') return []
    return [createBarrierInstances(points, elevations, { stride: barrierStride, side: 1 }), createBarrierInstances(points, elevations, { stride: barrierStride, side: -1 })]
  }, [barrierStride, elevations, points, quality.barriers])

  useEffect(() => {
    return () => {
      barriers.forEach((mesh) => {
        mesh.geometry?.dispose?.()
        mesh.material?.dispose?.()
        mesh.dispose?.()
      })
    }
  }, [barriers])

  const screens = stand.view3d?.screens ?? []

  return (
    <group ref={rootRef}>
      <color attach="background" args={['#8fb4d4']} />
      <hemisphereLight args={['#e7f2ff', '#7d8b62', 1.05]} />
      <directionalLight position={[80, 120, 40]} intensity={1.35} />
      <mesh geometry={world.ground}>
        <meshStandardMaterial color="#6f8a4d" roughness={0.95} />
      </mesh>
      <mesh geometry={world.track}>
        <meshStandardMaterial color="#2b2f36" roughness={0.8} />
      </mesh>
      <mesh geometry={world.kerbs.left}>
        <meshStandardMaterial map={world.kerbMap} vertexColors={!world.kerbMap} color="#ffffff" />
      </mesh>
      <mesh geometry={world.kerbs.right}>
        <meshStandardMaterial map={world.kerbMap} vertexColors={!world.kerbMap} color="#ffffff" />
      </mesh>
      <mesh geometry={world.runoff.left}>
        <meshStandardMaterial color="#6f8f4e" />
      </mesh>
      <mesh geometry={world.runoff.right}>
        <meshStandardMaterial color="#c2b280" />
      </mesh>
      {quality.fence === 'simple' ? (
        <>
          <mesh geometry={world.fenceL}>
            <meshStandardMaterial color="#c5ced6" transparent opacity={0.28} depthWrite={false} side={DoubleSide} />
          </mesh>
          <mesh geometry={world.fenceR}>
            <meshStandardMaterial color="#c5ced6" transparent opacity={0.28} depthWrite={false} side={DoubleSide} />
          </mesh>
        </>
      ) : (
        <>
          <mesh geometry={world.fenceL}>
            <meshStandardMaterial map={world.fenceMap} transparent depthWrite={false} side={DoubleSide} />
          </mesh>
          <mesh geometry={world.fenceR}>
            <meshStandardMaterial map={world.fenceMap} transparent depthWrite={false} side={DoubleSide} />
          </mesh>
        </>
      )}
      {barriers.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
      {world.stands.map((item) => (
        <group key={item.id}>
          <mesh geometry={item.geometry}>
            <meshStandardMaterial color={item.grass ? '#7ea36a' : '#8d939c'} roughness={0.7} />
          </mesh>
          {item.roof ? (
            <mesh geometry={item.roof}>
              <meshStandardMaterial color="#d9dee6" roughness={0.4} side={DoubleSide} />
            </mesh>
          ) : null}
        </group>
      ))}
      {pitBuildingBoxes().map((box) => {
        const three = enuToThree(box.center[0], box.center[1], box.size[1] / 2)
        return (
          <mesh key={box.center.join(',')} position={three}>
            <boxGeometry args={box.size} />
            <meshStandardMaterial color="#5c6570" />
          </mesh>
        )
      })}
      {screens.map((screen) => {
        const three = enuToThree(screen.point[0], screen.point[1], 8)
        return (
          <mesh key={screen.id} position={three}>
            <boxGeometry args={[10, 6, 0.4]} />
            <meshStandardMaterial color="#11151c" emissive="#3ef0ff" emissiveIntensity={0.35} />
          </mesh>
        )
      })}
      <Cars points={points} elevations={elevations} classes={classes} count={quality.carCount} paused={paused} />
      <LookCamera pose={pose} lookRef={lookRef} reducedMotion={reducedMotion} />
    </group>
  )
}
