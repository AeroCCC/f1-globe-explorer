import {
  createEqualScaleProjector,
  pointsToSvgPath,
  sliceClosedRange,
} from '../circuit-layouts/circuitLayoutMath.js'
import { getGrandstandVisualState } from './grandstandsFilter.js'

const MAP_WIDTH = 640
const MAP_HEIGHT = 560
const LABEL_NUDGE = {
  'shanghai-a-platinum': [0, -11],
  'shanghai-a-high': [0, 12],
  'shanghai-a-low': [18, 0],
}

function polygonPath(points, project) {
  return pointsToSvgPath(points, project, { close: true })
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

  const extraPoints = grandstands.flatMap((stand) => stand.shape?.points ?? [])
  const { project } = createEqualScaleProjector(layout.points.concat(extraPoints), {
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    padding: 28,
  })
  const selected = grandstands.find((stand) => stand.id === selectedId) ?? null

  return (
    <svg
      className="grandstandMap"
      viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
      role="img"
      aria-label="上海站看台与赛道轮廓示意图"
    >
      <path className="grandstandTrack" d={pointsToSvgPath(layout.points, project)} />
      {selected?.visibleSegmentRange?.map((range, index) => (
        <path
          key={`${selected.id}-${index}`}
          className="grandstandVisibleSegment"
          d={pointsToSvgPath(sliceClosedRange(layout.points, range[0], range[1]), project, { close: false })}
        />
      ))}
      {grandstands.map((stand) => {
        const visual = getGrandstandVisualState({ stand, selectedId, budgetId })
        const [ax, ay] = project(stand.anchor)
        const [nx, ny] = LABEL_NUDGE[stand.id] ?? [0, 0]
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
            <path
              className={className}
              d={polygonPath(stand.shape.points, project)}
              onClick={() => onSelect?.(stand.id)}
            >
              <title>{stand.name}</title>
            </path>
            <text className="grandstandLabel" x={ax + nx} y={ay + ny} textAnchor="middle" dominantBaseline="middle" pointerEvents="none">
              {stand.shortName}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
