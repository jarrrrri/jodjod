import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SuggestPopover } from './SuggestPopover'

const html = renderToStaticMarkup(<SuggestPopover items={['Grabwin', 'Grabfood']} typed="Gra" onPick={() => {}} onDismiss={() => {}} />)

describe('SuggestPopover', () => {
  it('is a labelled listbox opening upward with a header', () => {
    expect(html).toContain('role="listbox"')
    expect(html).toContain('aria-label="รายการที่จดบ่อย"')
    expect(html).toContain('bottom-full')
    expect(html).toContain('จดบ่อย')
  })

  it('shows one option per name with the typed prefix in bold and a 44px X', () => {
    expect(html.match(/role="option"/g)).toHaveLength(2)
    expect(html).toContain('<b>Gra</b>bwin')
    expect(html).toContain('aria-label="ไม่แนะนำ Grabwin อีก"')
    expect(html).toContain('size-11')
    expect(html).toContain('min-h-11')
  })
})
