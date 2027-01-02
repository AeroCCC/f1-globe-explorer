import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { CanvasTexture, DoubleSide } from 'three'
import { clampFrameDelta } from '../../globe/globeRuntime.js'
import { carPose, createCarFleet, expandClasses, stepCars } from './grandstand3dCars.js'
import { disposeObject3D } from './grandstand3dDispose.js'
import {
  createBarrierInstances,
  createFenceRibbon,
  createGrandstandGeometry,
  createGroundGeometry,
  createKerbRibbons,
  createRoofGeometry,
  createRunoffRibbons,
  createTrackRibbon,
} from './grandstand3dGeometry.js'
import {
  buildTrackElevation,
  clampFov,
  clampPitch,
  prefersReducedMotion,
  resolveSeatPose,
} from './grandstand3dMath.js'
import { createFenceTexture } from './grandstand3dTextures.js'
import { createFrameDropMonitor, resolveQualityTier } from './grandstand3dQuality.js'
import { createSceneResources } from './sceneResources.js'
import {
  FOG_COLOR,
  FOG_FAR,
  FOG_NEAR,
  applyToneMapping,
  createSkyDome,
  createVenueLights,
  restoreToneMapping,
} from './skyLighting.js'
import { createPlazaAndPaddock, createTrackMarkings } from './venueTerrain.js'
import { createShanghaiLandmarks } from './shanghaiLandmarks.js'
import { LOTUS_STAND_IDS } from './venueAnchors.js'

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

function SkyFollow({ sky }) {
  const camera = useThree((state) => state.camera)
  useFrame(() => {
    if (sky) sky.position.copy(camera.position)
  })
  return null
}

function Cars({ points, elevations, classes, count, paused, shadows }) {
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
            <mesh castShadow={shadows} receiveShadow={shadows}>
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
  const resourcesRef = useRef(createSceneResources())
  const dropMonitor = useRef(createFrameDropMonitor())
  const quality = resolveQualityTier(qualityId)
  const reducedMotion = prefersReducedMotion()
  const gl = useThree((state) => state.gl)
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
    const resources = createSceneResources()
    const ground = resources.track(createGroundGeometry())
    const track = resources.track(createTrackRibbon(points, elevations))
    const kerbs = createKerbRibbons(points, elevations, classes)
    resources.track(kerbs.left)
    resources.track(kerbs.right)
    const runoff = createRunoffRibbons(points, elevations)
    resources.track(runoff.left)
    resources.track(runoff.right)
    const fenceL = resources.track(createFenceRibbon(points, elevations, 1))
    const fenceR = resources.track(createFenceRibbon(points, elevations, -1))
    const stands = pack.grandstands
      .filter((item) => item.view3d)
      .map((item) => ({
        id: item.id,
        geometry: resources.track(createGrandstandGeometry(points, elevations, item)),
        roof: LOTUS_STAND_IDS.includes(item.id) ? null : resources.track(createRoofGeometry(points, elevations, item)),
        grass: item.view3d.kind === 'grass',
      }))
    const fenceMap = quality.fence === 'texture' ? resources.track(createFenceTexture(CanvasTexture)) : null
    const sky = createSkyDome(quality, resources)
    const lights = createVenueLights(quality, resources)
    const terrain = createPlazaAndPaddock(points, quality, resources)
    const markings = createTrackMarkings(layout, elevations, resources)
    const landmarks = createShanghaiLandmarks({ points, elevations, pack, quality, resources })
    return { ground, track, kerbs, runoff, fenceL, fenceR, stands, fenceMap, sky, lights, terrain, markings, landmarks, resources }
  }, [classes, elevations, layout, pack, points, quality])

  useEffect(() => {
    resourcesRef.current = world.resources
    const previousTone = applyToneMapping(gl)
    const root = rootRef.current
    return () => {
      restoreToneMapping(gl, previousTone)
      world.resources.disposeAll()
      disposeObject3D(root)
    }
  }, [gl, world])

  useFrame((_, delta) => {
    if (paused) return
    if (dropMonitor.current.push(delta * 1000)) onAutoQualityDrop?.()
  })

  const barrierStride = quality.barriers === 'all' ? 3 : quality.barriers === 'visible' ? 6 : 10
  const barriers = useMemo(() => {
    if (quality.barriers === 'simple') return []
    return [
      createBarrierInstances(points, elevations, { stride: barrierStride, side: 1 }),
      createBarrierInstances(points, elevations, { stride: barrierStride, side: -1 }),
    ]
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

  const shadows = Boolean(quality.shadows)

  return (
    <group ref={rootRef}>
      <fog attach="fog" args={[FOG_COLOR, FOG_NEAR, FOG_FAR]} />
      <primitive object={world.sky} />
      <primitive object={world.lights.hemi} />
      <primitive object={world.lights.sun} />
      <primitive object={world.lights.target} />
      <SkyFollow sky={world.sky} />
      <mesh geometry={world.ground} receiveShadow={shadows}>
        <meshStandardMaterial color="#A9BE86" roughness={0.95} />
      </mesh>
      <mesh geometry={world.track} receiveShadow={shadows}>
        <meshStandardMaterial color="#2b2f36" roughness={0.8} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
      </mesh>
      <mesh geometry={world.kerbs.left} receiveShadow={shadows}>
        <meshStandardMaterial vertexColors color="#ffffff" roughness={0.7} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
      </mesh>
      <mesh geometry={world.kerbs.right} receiveShadow={shadows}>
        <meshStandardMaterial vertexColors color="#ffffff" roughness={0.7} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
      </mesh>
      <mesh geometry={world.runoff.left} receiveShadow={shadows}>
        <meshStandardMaterial color="#6f8f4e" />
      </mesh>
      <mesh geometry={world.runoff.right} receiveShadow={shadows}>
        <meshStandardMaterial color="#D8CBA8" />
      </mesh>
      {quality.fence === 'simple' ? (
        <>
          <mesh geometry={world.fenceL} castShadow={false}>
            <meshStandardMaterial color="#c5ced6" transparent opacity={0.28} depthWrite={false} side={DoubleSide} />
          </mesh>
          <mesh geometry={world.fenceR} castShadow={false}>
            <meshStandardMaterial color="#c5ced6" transparent opacity={0.28} depthWrite={false} side={DoubleSide} />
          </mesh>
        </>
      ) : (
        <>
          <mesh geometry={world.fenceL} castShadow={false}>
            <meshStandardMaterial map={world.fenceMap} transparent opacity={0.55} alphaTest={0.15} depthWrite={false} side={DoubleSide} />
          </mesh>
          <mesh geometry={world.fenceR} castShadow={false}>
            <meshStandardMaterial map={world.fenceMap} transparent opacity={0.55} alphaTest={0.15} depthWrite={false} side={DoubleSide} />
          </mesh>
        </>
      )}
      {barriers.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
      {world.stands.map((item) => (
        <group key={item.id}>
          <mesh geometry={item.geometry} castShadow={shadows} receiveShadow={shadows}>
            <meshStandardMaterial color={item.grass ? '#7ea36a' : '#8d939c'} roughness={0.7} />
          </mesh>
          {item.roof ? (
            <mesh geometry={item.roof} castShadow={shadows} receiveShadow={shadows}>
              <meshStandardMaterial color="#d9dee6" roughness={0.4} side={DoubleSide} />
            </mesh>
          ) : null}
        </group>
      ))}
      <primitive object={world.terrain} />
      <primitive object={world.markings} />
      <primitive object={world.landmarks.group} />
      <Cars points={points} elevations={elevations} classes={classes} count={quality.carCount} paused={paused} shadows={shadows} />
      <LookCamera pose={pose} lookRef={lookRef} reducedMotion={reducedMotion} />
    </group>
  )
}
