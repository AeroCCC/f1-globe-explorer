import { describe, expect, it } from 'vitest'
import shanghaiLayout from '../circuit-layouts/data/shanghai.json'
import shanghaiPack from '../grandstands/data/shanghai.json'
import { buildTrackElevation } from './grandstand3dMath.js'
import {
  countTriangles,
  createGrandstandGeometry,
  createKerbRibbons,
  createRoofGeometry,
  createTrackRibbon,
} from './grandstand3dGeometry.js'

describe('grandstand 3D geometry budget', () => {
  it('keeps procedural scene triangles under 25000', () => {
    const elevations = buildTrackElevation(shanghaiLayout.points, shanghaiPack.view3dDefaults.elevationProfile)
    let triangles = countTriangles(createTrackRibbon(shanghaiLayout.points, elevations))
    const kerbs = createKerbRibbons(shanghaiLayout.points, elevations)
    triangles += countTriangles(kerbs.left) + countTriangles(kerbs.right)
    for (const stand of shanghaiPack.grandstands) {
      triangles += countTriangles(createGrandstandGeometry(shanghaiLayout.points, elevations, stand))
      triangles += countTriangles(createRoofGeometry(shanghaiLayout.points, elevations, stand))
    }
    expect(triangles).toBeGreaterThan(1000)
    expect(triangles).toBeLessThanOrEqual(25000)
  })

  it('winds the track ribbon so the racing surface faces upward', () => {
    const elevations = buildTrackElevation(shanghaiLayout.points, shanghaiPack.view3dDefaults.elevationProfile)
    const track = createTrackRibbon(shanghaiLayout.points, elevations)
    const pos = track.getAttribute('position')
    const idx = track.getIndex()
    const i0 = idx.getX(0)
    const i1 = idx.getX(1)
    const i2 = idx.getX(2)
    const ux = pos.getX(i1) - pos.getX(i0)
    const uz = pos.getZ(i1) - pos.getZ(i0)
    const vx = pos.getX(i2) - pos.getX(i0)
    const vz = pos.getZ(i2) - pos.getZ(i0)
    expect(uz * vx - ux * vz).toBeGreaterThan(0)
  })
})
