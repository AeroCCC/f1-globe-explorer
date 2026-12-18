import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { CircuitSearchModal } from './CircuitSearchModal'

const results = [
  {
    circuitId: 'marina_bay',
    seasonRound: 17,
    displayName: '滨海湾街道赛道',
    shortDisplayGrandPrixName: '新加坡站',
    displayCountry: '新加坡',
    city: 'Singapore',
  },
  {
    circuitId: 'sepang',
    seasonRound: 16,
    displayName: '雪邦国际赛道',
    shortDisplayGrandPrixName: '巴林站（雪邦）',
    displayCountry: '马来西亚',
    city: 'Sepang',
  },
]

describe('CircuitSearchModal', () => {
  it('renders nothing while the search is closed', () => {
    expect(
      renderToStaticMarkup(
        <CircuitSearchModal open={false} query="新加坡" results={results} highlightedIndex={0} />,
      ),
    ).toBe('')
  })

  it('renders the ranked circuit results with the active highlight', () => {
    const html = renderToStaticMarkup(
      <CircuitSearchModal open query="新加坡" results={results} highlightedIndex={0} onQueryChange={() => {}} />,
    )

    expect(html).toContain('搜索赛道')
    expect(html).toContain('value="新加坡"')
    expect(html).toContain('滨海湾街道赛道')
    expect(html).toContain('新加坡站')
    expect(html).toContain('雪邦国际赛道')
    expect(html).toContain('circuitSearchBadge')
    expect(html).toContain('isActive')
    expect(html).toContain('aria-selected="true"')
  })

  it('renders an empty state with a control that clears the query', () => {
    const html = renderToStaticMarkup(
      <CircuitSearchModal open query="zzzz" results={[]} highlightedIndex={0} onClearQuery={() => {}} />,
    )

    expect(html).toContain('没有找到匹配的赛道')
    expect(html).toContain('清空关键词')
    expect(html).toContain('type="button"')
  })

  it('renders an explicit close button and keeps the desktop shortcut badge', () => {
    const html = renderToStaticMarkup(
      <CircuitSearchModal open query="" results={results} shortcutLabel="Ctrl+K" onClose={() => {}} />,
    )

    expect(html).toContain('关闭')
    expect(html).toContain('aria-label="关闭搜索"')
    expect(html).toContain('circuitSearchShortcut')
    expect(html).toContain('Ctrl+K')
  })

  it('hides the shortcut badge in the mobile search layout', () => {
    const html = renderToStaticMarkup(
      <CircuitSearchModal
        open
        query="新加坡"
        results={results}
        shortcutLabel="⌘K"
        showShortcut={false}
        onClose={() => {}}
      />,
    )

    expect(html).toContain('aria-label="关闭搜索"')
    expect(html).toContain('滨海湾街道赛道')
    expect(html).not.toContain('circuitSearchShortcut')
    expect(html).not.toContain('⌘K')
    expect(html).not.toContain('Ctrl+K')
  })
})
