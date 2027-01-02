import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { circuitSeed } from '../circuits/circuitSeed'
import { CircuitDrawer } from './CircuitDrawer'

const monaco = circuitSeed.find((circuit) => circuit.circuitId === 'monaco')

describe('CircuitDrawer compare entry', () => {
  it('shows the add-to-compare action in the drawer without a start button when the list is empty', () => {
    const html = renderToStaticMarkup(
      <CircuitDrawer
        circuit={monaco}
        open
        activeTab="overview"
        onTabChange={() => {}}
        onClose={() => {}}
        compareIds={[]}
        onToggleCompare={() => {}}
        onOpenCompare={() => {}}
      />,
    )

    expect(html).toContain('加入对比')
    expect(html).toContain('2026 赛季')
    expect(html).not.toContain('开始对比')
    expect(html).toContain('drawerCompareActions')
    expect(html).not.toContain('分享')
  })

  it('shows joined state and a start-compare action after a circuit is added', () => {
    const html = renderToStaticMarkup(
      <CircuitDrawer
        circuit={monaco}
        open
        activeTab="overview"
        onTabChange={() => {}}
        onClose={() => {}}
        compareIds={['monaco']}
        onToggleCompare={() => {}}
        onOpenCompare={() => {}}
      />,
    )

    expect(html).toContain('已加入对比（1/2）')
    expect(html).toContain('开始对比（1/2）')
  })
})

describe('CircuitDrawer AI generate action', () => {
  it('hides the generate button when the cached insight is already available', () => {
    const html = renderToStaticMarkup(
      <CircuitDrawer
        circuit={{
          ...monaco,
          aiInsight: {
            status: 'ready',
            cached: true,
            generationAvailable: false,
            modelName: 'deepseek-v4-flash',
            generatedAt: '2026-06-03T00:00:00.000Z',
            insight: {
              summary: '缓存总结',
              trackFeature: '缓存特点',
              carSetup: '缓存调校',
              tyreAndBrakeLoad: '缓存轮胎',
              overtakingAndRacePace: '缓存超车',
              driverRequirement: '缓存车手',
              strategyRisk: '缓存策略',
              dataConfidence: '高',
              dataNotes: '缓存说明',
            },
          },
        }}
        open
        activeTab="ai"
        onTabChange={() => {}}
        onClose={() => {}}
        compareIds={[]}
        onToggleCompare={() => {}}
        onOpenCompare={() => {}}
      />,
    )

    expect(html).toContain('缓存总结')
    expect(html).not.toContain('生成 AI 分析')
  })

  it('shows a pending engineering note and hides the generate button when public generation is closed', () => {
    const html = renderToStaticMarkup(
      <CircuitDrawer
        circuit={{
          ...monaco,
          aiInsight: {
            status: 'ready',
            cached: false,
            generationAvailable: false,
            modelName: '静态预览',
            generatedAt: '等待生成',
            insight: {
              summary: '静态预览总结',
              trackFeature: '静态特点',
              carSetup: '静态调校',
              tyreAndBrakeLoad: '静态轮胎',
              overtakingAndRacePace: '静态超车',
              driverRequirement: '静态车手',
              strategyRisk: '静态策略',
              dataConfidence: '低',
              dataNotes: '静态说明',
            },
          },
        }}
        open
        activeTab="ai"
        onTabChange={() => {}}
        onClose={() => {}}
        compareIds={[]}
        onToggleCompare={() => {}}
        onOpenCompare={() => {}}
      />,
    )

    expect(html).toContain('工程解读准备中')
    expect(html).not.toContain('生成 AI 分析')
  })

  it('keeps the generate button available only when public generation is explicitly enabled', () => {
    const html = renderToStaticMarkup(
      <CircuitDrawer
        circuit={{
          ...monaco,
          aiInsight: {
            status: 'ready',
            cached: false,
            generationAvailable: true,
            modelName: '静态预览',
            generatedAt: '等待生成',
            insight: {
              summary: '静态预览总结',
              trackFeature: '静态特点',
              carSetup: '静态调校',
              tyreAndBrakeLoad: '静态轮胎',
              overtakingAndRacePace: '静态超车',
              driverRequirement: '静态车手',
              strategyRisk: '静态策略',
              dataConfidence: '低',
              dataNotes: '静态说明',
            },
          },
        }}
        open
        activeTab="ai"
        onTabChange={() => {}}
        onClose={() => {}}
        compareIds={[]}
        onToggleCompare={() => {}}
        onOpenCompare={() => {}}
      />,
    )

    expect(html).toContain('生成 AI 分析')
    expect(html).not.toContain('正在生成其他赛道分析')
  })
})
