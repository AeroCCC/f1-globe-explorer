import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { circuitSeed } from '../circuits/circuitSeed'
import { CircuitCompareModal } from './CircuitCompareModal'

const monaco = circuitSeed.find((circuit) => circuit.circuitId === 'monaco')
const spa = circuitSeed.find((circuit) => circuit.circuitId === 'spa')

const readyHistory = {
  status: 'ready',
  recentWinners: [['2025', '夏尔·勒克莱尔', '法拉利']],
  constructorWins: [{ name: '法拉利', wins: 3 }],
  driverWins: [{ name: '夏尔·勒克莱尔', wins: 2 }],
  records: [['最长连胜', '示例']],
}

const readyCalendar = {
  status: 'ready',
  season: 2026,
  round: 6,
  raceName: '摩纳哥大奖赛',
  dateRange: '2026-06-05 至 2026-06-07',
  raceDate: '2026-06-07',
  location: '摩纳哥，摩纳哥',
  raceStatus: '已完赛',
}

const emptyHistory = {
  status: 'empty',
  title: '暂无历史数据',
  message: '该赛道暂无可用的历史战绩。',
}

function renderModal(props = {}) {
  return renderToStaticMarkup(
    <CircuitCompareModal
      open
      circuits={circuitSeed}
      compareIds={['monaco', 'spa']}
      leftCircuit={monaco}
      rightCircuit={spa}
      leftHistory={readyHistory}
      rightHistory={readyHistory}
      leftCalendar={readyCalendar}
      rightCalendar={{ ...readyCalendar, round: 10, raceName: '比利时大奖赛' }}
      onClose={() => {}}
      onSwap={() => {}}
      onClear={() => {}}
      onSlotChange={() => {}}
      onLocate={() => {}}
      {...props}
    />,
  )
}

describe('CircuitCompareModal', () => {
  it('renders nothing while the compare overlay is closed', () => {
    expect(renderToStaticMarkup(<CircuitCompareModal open={false} circuits={circuitSeed} compareIds={[]} />)).toBe('')
  })

  it('renders dual slots, static ratings, and core comparison sections on desktop', () => {
    const html = renderModal()

    expect(html).toContain('赛道对比')
    expect(html).toContain('circuitCompareModal')
    expect(html).toContain('摩纳哥赛道')
    expect(html).toContain('斯帕-弗朗科尔尚赛道')
    expect(html).toContain('静态参考评级')
    expect(html).toContain('超车难度')
    expect(html).toContain('安全车概率')
    expect(html).toContain('赛道轮廓')
    expect(html).toContain('并排')
    expect(html).toContain('1:1 叠放')
    expect(html).toContain('曲率着色')
    expect(html).toContain('生成对比长图')
    expect(html).toContain('核心规格')
    expect(html).toContain('标签与特性')
    expect(html).toContain('历史战绩')
    expect(html).toContain('互换')
    expect(html).toContain('清空')
    expect(html).toContain('关闭')
    expect(html).not.toContain('分享对比')
    expect(html).toContain('定位到地球')
    expect(html).toContain('barList')
    expect(html).toContain('夏尔·勒克莱尔')
    expect(html).toContain('车手胜场')
    expect(html).toContain('2026 赛季轮次')
  })

  it('renders a second-slot selector and empty history state when data is missing', () => {
    const html = renderModal({
      compareIds: ['monaco'],
      rightCircuit: null,
      rightHistory: emptyHistory,
      rightCalendar: { status: 'empty', title: '暂无赛历', message: '等待赛历数据。' },
      leftHistory: emptyHistory,
    })

    expect(html).toContain('选择第 2 条赛道')
    expect(html).toContain('暂无历史数据')
    expect(html).toContain('该赛道暂无可用的历史战绩。')
  })

  it('uses the compact mobile sheet layout without dropping comparison content', () => {
    const html = renderModal({ isMobile: true })

    expect(html).toContain('circuitCompareModal isMobile')
    expect(html).toContain('circuitCompareGrid')
    expect(html).toContain('摩纳哥赛道')
    expect(html).toContain('静态参考评级')
  })
})
