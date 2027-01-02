import { describe, expect, it } from 'vitest'
import shanghaiLayout from '../circuit-layouts/data/shanghai.json'
import shanghaiPack from '../grandstands/data/shanghai.json'
import {
  buildTrackElevation,
  clampFov,
  clampPitch,
  clampRow,
  detectSide,
  eyeHeightForStand,
  formatStandHudTitle,
  maxAdjacentGrade,
  maxDownhillGrade,
  maxUphillGrade,
  nearestTrackDistanceM,
  resolveSeatPose,
} from './grandstand3dMath.js'
import { createFrameDropMonitor, nextLowerQuality, resolveQualityTier } from './grandstand3dQuality.js'
import { createCarFleet, expandClasses, stepCars } from './grandstand3dCars.js'
import { CLASS_SPEED_KMH } from './grandstand3dMath.js'

const points = shanghaiLayout.points
const profile = shanghaiPack.view3dDefaults.elevationProfile

describe('grandstand 3D math', () => {
  it('builds a smooth elevation profile peaking near 6.74 m with grade ≤ 8%', () => {
    const elevation = buildTrackElevation(points, profile)
    const peak = Math.max(...elevation)
    const trough = Math.min(...elevation)
    expect(peak - trough).toBeGreaterThan(6.5)
    expect(peak - trough).toBeLessThan(7.0)
    expect(maxAdjacentGrade(points, elevation)).toBeLessThanOrEqual(0.0801)
    expect(maxUphillGrade(points, elevation)).toBeLessThanOrEqual(0.0301)
    expect(maxDownhillGrade(points, elevation)).toBeLessThanOrEqual(0.0801)
    expect(elevation[profile.peakIndex]).toBeGreaterThan(6.4)
  })

  it('formats grass HUD titles in Chinese without internal slope ids', () => {
    for (const stand of shanghaiPack.grandstands.filter((item) => item.view3d.kind === 'grass')) {
      for (const level of stand.view3d.slopeLevels) {
        const title = formatStandHudTitle(stand, stand.view3d.defaultView.section, level)
        expect(title).toContain(stand.shortName)
        expect(title).not.toMatch(/bottom|middle|top/)
      }
    }
    const grass = shanghaiPack.grandstands.find((item) => item.id === 'shanghai-grass-c')
    expect(formatStandHudTitle(grass, '1', 'bottom')).toBe('C草 · 坡底')
    expect(formatStandHudTitle(grass, '1', 'middle')).toBe('C草 · 坡中')
    expect(formatStandHudTitle(grass, '1', 'top')).toBe('C草 · 坡顶')
  })

  it('keeps every Shanghai stand on the same side as its 2D anchor and facing the track', () => {
    const elevation = buildTrackElevation(points, profile)
    for (const stand of shanghaiPack.grandstands) {
      expect(detectSide(points, stand.anchor), stand.id).toBe(stand.view3d.side)
      const pose = resolveSeatPose({
        points,
        elevations: elevation,
        view3d: stand.view3d,
        defaults: shanghaiPack.view3dDefaults,
        section: stand.view3d.defaultView.section,
        row: stand.view3d.defaultView.row,
      })
      expect(pose.trackDistance).toBeGreaterThan(7)
      expect(nearestTrackDistanceM(points, pose.enu)).toBeGreaterThan(7)
      const toTrackX = points[pose.trackIndex][0] - pose.enu[0]
      const toTrackY = points[pose.trackIndex][1] - pose.enu[1]
      expect(Math.hypot(toTrackX, toTrackY)).toBeGreaterThan(7)
    }
  })

  it('raises eye height monotonically with row or grass slope', () => {
    for (const stand of shanghaiPack.grandstands) {
      if (stand.view3d.kind === 'grass') {
        const bottom = eyeHeightForStand(stand.view3d, shanghaiPack.view3dDefaults, 'bottom')
        const middle = eyeHeightForStand(stand.view3d, shanghaiPack.view3dDefaults, 'middle')
        const top = eyeHeightForStand(stand.view3d, shanghaiPack.view3dDefaults, 'top')
        expect(middle).toBeGreaterThan(bottom)
        expect(top).toBeGreaterThan(middle)
      } else {
        const low = eyeHeightForStand(stand.view3d, shanghaiPack.view3dDefaults, stand.view3d.rows.min)
        const high = eyeHeightForStand(stand.view3d, shanghaiPack.view3dDefaults, stand.view3d.rows.max)
        expect(high).toBeGreaterThan(low)
        expect(clampRow(stand.view3d, 0)).toBe(stand.view3d.rows.min)
        expect(clampRow(stand.view3d, 999)).toBe(stand.view3d.rows.max)
      }
    }
  })

  it('clamps look pitch and FOV, and drops quality after sustained frame drops', () => {
    expect(clampPitch(3)).toBeCloseTo((85 * Math.PI) / 180)
    expect(clampFov(12)).toBe(40)
    expect(resolveQualityTier('high').carCount).toBe(5)
    expect(nextLowerQuality('high')).toBe('medium')
    const monitor = createFrameDropMonitor({ thresholdMs: 30, streak: 3, warmupFrames: 0 })
    expect(monitor.push(40)).toBe(false)
    expect(monitor.push(40)).toBe(false)
    expect(monitor.push(40)).toBe(true)
  })

  it('drives cars at class-based speeds around the closed lap', () => {
    expect(CLASS_SPEED_KMH.straight).toBe(315)
    const classes = expandClasses(shanghaiLayout)
    let cars = createCarFleet(4, points.length)
    for (let i = 0; i < 30; i += 1) {
      cars = stepCars(cars, { classes, dt: 0.05 })
    }
    expect(cars).toHaveLength(4)
    expect(cars.every((car) => car.speed > 0)).toBe(true)
  })
})
