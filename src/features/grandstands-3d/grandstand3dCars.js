import { CLASS_SPEED_KMH, classSpeedMps, enuToThree, wrapIndex } from './grandstand3dMath.js'

export function expandClasses(layout) {
  const classes = Array.from({ length: layout.points.length }, () => 'straight')
  for (const [name, start, end] of layout.classes ?? []) {
    for (let i = start; i <= end && i < classes.length; i += 1) classes[i] = name
  }
  return classes
}

export function createCarFleet(count, pointCount) {
  return Array.from({ length: count }, (_, index) => ({
    id: index,
    distance: (index / count) * pointCount,
    speed: classSpeedMps('straight'),
  }))
}

// 按曲率分级目标速度，前后向平滑加减速。
export function stepCars(cars, { classes, spacingM = 10, dt = 0.016 }) {
  const count = classes.length
  return cars.map((car) => {
    const index = wrapIndex(Math.floor(car.distance), count)
    const target = classSpeedMps(classes[index])
    const accel = target > car.speed ? 18 : 28
    const nextSpeed = car.speed + Math.sign(target - car.speed) * Math.min(Math.abs(target - car.speed), accel * dt)
    const nextDistance = car.distance + (nextSpeed * dt) / spacingM
    return { ...car, speed: nextSpeed, distance: nextDistance }
  })
}

export function carPose(points, elevations, distance) {
  const count = points.length
  const wrapped = ((distance % count) + count) % count
  const index = Math.floor(wrapped)
  const frac = wrapped - index
  const next = wrapIndex(index + 1, count)
  const x = points[index][0] + (points[next][0] - points[index][0]) * frac
  const y = points[index][1] + (points[next][1] - points[index][1]) * frac
  const elev = (elevations[index] ?? 0) * (1 - frac) + (elevations[next] ?? 0) * frac
  const three = enuToThree(x, y, elev + 0.35)
  const yaw = Math.atan2(points[next][0] - points[index][0], -(points[next][1] - points[index][1]))
  return { three, yaw }
}

export { CLASS_SPEED_KMH }
