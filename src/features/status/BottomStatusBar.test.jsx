import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BottomStatusBar } from './BottomStatusBar'

describe('BottomStatusBar', () => {
  it('communicates the actual data source and connection state in the desktop status bar', () => {
    const html = renderToStaticMarkup(
      <BottomStatusBar
        circuitCount={23}
        selectedCircuit={{ shortDisplayGrandPrixName: '新加坡站' }}
        dataSource="database"
        connectionStatus="ready"
        drawerOpen
        onSelectedClick={() => {}}
      />,
    )

    expect(html).toContain('数据库')
    expect(html).toContain('DeepSeek')
    expect(html).toContain('在线就绪')
    expect(html).toContain('已加载赛道：<strong>23</strong>')
    expect(html).toContain('<strong>2026 赛季</strong>')
    expect(html).not.toContain('赛季：<strong>2026 赛季</strong>')
  })

  it('shows a fallback state when the frontend is using static seed data', () => {
    const html = renderToStaticMarkup(
      <BottomStatusBar
        circuitCount={23}
        selectedCircuit={null}
        dataSource="static-seed"
        connectionStatus="fallback"
        drawerOpen={false}
        onSelectedClick={() => {}}
      />,
    )

    expect(html).toContain('静态种子')
    expect(html).toContain('本地兜底')
    expect(html).toContain('已加载赛道：<strong>23</strong>')
  })

  it('renders a circuit search trigger beside the selected circuit', () => {
    const html = renderToStaticMarkup(
      <BottomStatusBar
        circuitCount={23}
        selectedCircuit={{ shortDisplayGrandPrixName: '新加坡站' }}
        dataSource="database"
        connectionStatus="ready"
        drawerOpen={false}
        onSelectedClick={() => {}}
        onSearchClick={() => {}}
        searchShortcutLabel="Ctrl+K"
      />,
    )

    expect(html).toContain('搜索赛道')
    expect(html).toContain('Ctrl+K')
    expect(html).toContain('aria-keyshortcuts="Control+K Meta+K"')
    expect(html).toContain('type="button"')
  })

  it('shows the macOS shortcut label when the status bar is told it is on macOS', () => {
    const html = renderToStaticMarkup(
      <BottomStatusBar
        circuitCount={23}
        selectedCircuit={null}
        drawerOpen={false}
        onSelectedClick={() => {}}
        searchShortcutLabel="⌘K"
      />,
    )

    expect(html).toContain('搜索赛道')
    expect(html).toContain('⌘K')
  })
})
