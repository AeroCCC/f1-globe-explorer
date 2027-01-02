import { Group, Mesh } from 'three'
import { expandClasses } from './grandstand3dCars.js'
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
import { resolveQualityTier } from './grandstand3dQuality.js'
import { createSceneResources } from './sceneResources.js'
import { createShanghaiLandmarks } from './shanghaiLandmarks.js'
import { createSkyDome } from './skyLighting.js'
import { LOTUS_STAND_IDS } from './venueAnchors.js'
import { createPlazaAndPaddock, createTrackMarkings } from './venueTerrain.js'

export const DRAW_CALL_BUDGET = { high: 140, medium: 100, low: 70 }

export function countDrawableMeshes(root) {
  let count = 0
  root?.traverse?.((node) => {
    if (node.isMesh || node.isLine || node.isLineSegments) count += 1
  })
  return count
}

// 统计与运行时场景一致的命令式 mesh / InstancedMesh / LineSegments 数量。
export function assembleShanghaiScene({ layout, pack, elevations, qualityId }) {
  const quality = resolveQualityTier(qualityId)
  const resources = createSceneResources()
  const points = layout.points
  const classes = expandClasses(layout)
  const root = new Group()
  const addGeo = (geometry) => {
    if (geometry) root.add(new Mesh(geometry))
  }
  root.add(createSkyDome(quality, resources))
  addGeo(createGroundGeometry())
  addGeo(createTrackRibbon(points, elevations))
  const kerbs = createKerbRibbons(points, elevations, classes)
  addGeo(kerbs.left)
  addGeo(kerbs.right)
  const runoff = createRunoffRibbons(points, elevations)
  addGeo(runoff.left)
  addGeo(runoff.right)
  addGeo(createFenceRibbon(points, elevations, 1))
  addGeo(createFenceRibbon(points, elevations, -1))
  for (const stand of pack.grandstands.filter((item) => item.view3d)) {
    addGeo(createGrandstandGeometry(points, elevations, stand))
    if (!LOTUS_STAND_IDS.includes(stand.id)) addGeo(createRoofGeometry(points, elevations, stand))
  }
  if (quality.barriers !== 'simple') {
    const stride = quality.barriers === 'all' ? 3 : 6
    root.add(createBarrierInstances(points, elevations, { stride, side: 1 }))
    root.add(createBarrierInstances(points, elevations, { stride, side: -1 }))
  }
  root.add(createPlazaAndPaddock(points, quality, resources))
  root.add(createTrackMarkings(layout, elevations, resources))
  root.add(createShanghaiLandmarks({ points, elevations, pack, quality, resources }).group)
  // 赛车本体、尾灯与拖尾各 1 个 mesh。
  const carMeshes = quality.carCount * 3
  return { root, resources, drawables: countDrawableMeshes(root) + carMeshes }
}
