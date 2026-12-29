import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { GlobeErrorBoundary } from './GlobeErrorBoundary'

describe('GlobeErrorBoundary', () => {
  it('marks the tree as failed after a WebGL render error', () => {
    expect(GlobeErrorBoundary.getDerivedStateFromError(new Error('WebGL init failed'))).toEqual({
      hasError: true,
    })
  })

  it('renders the 2D fallback when forced, without mounting the 3D children', () => {
    const html = renderToStaticMarkup(
      <GlobeErrorBoundary forceFallback fallback={<p>2D 赛道列表兜底</p>}>
        <p>3D 地球</p>
      </GlobeErrorBoundary>,
    )

    expect(html).toContain('2D 赛道列表兜底')
    expect(html).not.toContain('3D 地球')
  })
})
