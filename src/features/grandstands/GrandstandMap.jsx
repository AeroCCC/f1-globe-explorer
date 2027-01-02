import {
  createEqualScaleProjector,
  pointsToSvgPath,
  polygonArea,
  sliceClosedRange,
} from '../circuit-layouts/circuitLayoutMath.js'
import { getGrandstandVisualState } from './grandstandsFilter.js'
import { getStandPolygons } from './grandstandsSchema.js'

const MAP_WIDTH = 640
const MAP_HEIGHT = 560

function polygonPath(points, project) {
  return pointsToSvgPath(points, project, { close: true })
}

function standArea(stand) {
  return getStandPolygons(stand).reduce((sum, polygon) => sum + polygonArea(polygon), 0)
}

function polygonCentroid(points) {
  const sum = points.reduce((acc, [x, y]) => [acc[0] + x, acc[1] + y], [0, 0])
  return [sum[0] / points.length, sum[1] / points.length]
}

export function GrandstandMap({
  layout,
  grandstands,
  selectedId,
  budgetId,
  onSelect,
}) {
  if (!layout?.points?.length) {
    return <p className="grandstandMapEmpty">赛道轮廓加载失败，仍可从列表查看看台信息。</p>
  }

  const extraPoints = grandstands.flatMap((stand) => getStandPolygons(stand).flat())
  const { project } = createEqualScaleProjector(layout.points.concat(extraPoints), {
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    padding: 28,
  })
  const selected = grandstands.find((stand) => stand.id === selectedId) ?? null
  // 面积大的先画，A 铂金等小分区后画，避免被 A 上整块盖住点不到。
  const ordered = [...grandstands].sort((a, b) => standArea(b) - standArea(a))

  return (
    <svg
      className="grandstandMap"
      viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
      role="img"
      aria-label="看台与赛道轮廓示意图"
    >
      <path className="grandstandTrack" d={pointsToSvgPath(layout.points, project)} />
      {selected?.visibleSegmentRange?.map((range, index) => (
        <path
          key={`${selected.id}-${index}`}
          className="grandstandVisibleSegment"
          d={pointsToSvgPath(sliceClosedRange(layout.points, range[0], range[1]), project, { close: false })}
        />
      ))}
      {ordered.map((stand) => {
        const visual = getGrandstandVisualState({ stand, selectedId, budgetId })
        const className = [
          'grandstandShape',
          stand.category === 'grass' ? 'isGrass' : '',
          visual.selected ? 'isSelected' : '',
          visual.matched && budgetId !== 'all' ? 'isMatched' : '',
          visual.dimmed ? 'isDimmed' : '',
        ]
          .filter(Boolean)
          .join(' ')

        return (
          <g key={stand.id}>
            {getStandPolygons(stand).map((polygon, index) => {
              const labelSource = stand.labelPoint ?? polygonCentroid(polygon)
              const [ax, ay] = project(labelSource)
              return (
                <g key={`${stand.id}-${index}`}>
                  <path
                    className={className}
                    d={polygonPath(polygon, project)}
                    onClick={() => onSelect?.(stand.id)}
                  >
                    <title>{stand.name}</title>
                  </path>
                  <text
                    className={stand.id === 'shanghai-a-platinum' ? 'grandstandLabel isCompact' : 'grandstandLabel'}
                    x={ax}
                    y={ay}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    pointerEvents="none"
                  >
                    {stand.shortName}
                  </text>
                </g>
              )
            })}
          </g>
        )
      })}
    </svg>
  )
}
