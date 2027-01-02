import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ComparePosterPreview } from './ComparePosterPreview.jsx'

describe('ComparePosterPreview', () => {
  it('shows the Android long-press save hint and the poster image', () => {
    const html = renderToStaticMarkup(
      <ComparePosterPreview open imageUrl="blob:preview" onClose={() => {}} />,
    )
    expect(html).toContain('长按图片保存到相册')
    expect(html).toContain('blob:preview')
    expect(html).toContain('关闭预览')
    expect(html).toContain('分享文字')
  })

  it('renders nothing when closed', () => {
    expect(renderToStaticMarkup(<ComparePosterPreview open={false} imageUrl="blob:preview" />)).toBe('')
  })
})
