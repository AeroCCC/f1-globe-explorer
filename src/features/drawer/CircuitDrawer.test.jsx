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
  it('keeps the generate button available on the AI tab when no other circuit is generating', () => {
    const html = renderToStaticMarkup(
      <CircuitDrawer
        circuit={monaco}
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
