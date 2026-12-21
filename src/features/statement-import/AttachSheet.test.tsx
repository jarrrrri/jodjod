import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { AttachSheet } from './AttachSheet'

const html = renderToStaticMarkup(<AttachSheet />)

/** The tile element itself (open tag + inner html), cut at its own closing tag. */
const tileMatch = html.match(/<div([^>]*aria-disabled="true"[^>]*)>(.*?)<\/div>/s)
const tileAttrs = tileMatch?.[1] ?? ''
const tile = tileMatch?.[2] ?? ''

/** The 2-column grid, cut at its own closing tag (it holds no nested div). */
const gridMatch = html.match(/<div[^>]*class="[^"]*grid-cols-2[^"]*"[^>]*>(.*)<\/div>/s)
const grid = gridMatch?.[1] ?? ''

describe('AttachSheet receipt tile', () => {
  it('renders exactly one disabled tile', () => {
    expect(tileMatch).not.toBeNull()
    expect(html.match(/aria-disabled="true"/g)).toHaveLength(1)
  })

  it('has the receipt title and secondary text inside the tile', () => {
    expect(tile).toContain('ใบเสร็จ')
    expect(tile).toContain('ยังใช้งานไม่ได้')
  })

  it('shows the coming-soon badge at the top right of the tile', () => {
    const badge = tile.match(/<span([^>]*)>เร็วๆ นี้<\/span>/)
    expect(badge).not.toBeNull()
    expect(badge![1]).toMatch(/\babsolute\b/)
    expect(badge![1]).toMatch(/-top-\d/)
    expect(badge![1]).toMatch(/\bright-\d/)
    expect(tileAttrs).toMatch(/\brelative\b/)
  })

  it('uses a grey dashed border and is not clickable', () => {
    expect(tileAttrs).toContain('border-dashed')
    expect(tileAttrs).toMatch(/border-slate-\d+/)
    expect(tileAttrs).not.toMatch(/border-(indigo|emerald|red|blue)/)
    expect(tileAttrs).toContain('cursor-not-allowed')
    expect(tileAttrs).not.toContain('cursor-pointer')
  })

  it('is not a button, label, link or form control and has no handlers', () => {
    expect(tileMatch![0]).toMatch(/^<div/)
    expect(tile).not.toMatch(/<(input|button|a|label|select|textarea)\b/)
    expect(tileMatch![0]).not.toMatch(/onclick|href=|tabindex="0"/i)
  })

  it('has an accessible label that tells the tile is unavailable', () => {
    expect(tileAttrs).toContain('aria-label="ใบเสร็จ ยังใช้งานไม่ได้ เร็วๆ นี้"')
  })
})

describe('AttachSheet layout and unchanged parts', () => {
  it('puts slip and receipt side by side in a 2-column grid, slip first', () => {
    expect(gridMatch).not.toBeNull()
    const slipAt = grid.indexOf('สลิปจากธนาคาร')
    const receiptAt = grid.indexOf('aria-disabled="true"')
    expect(slipAt).toBeGreaterThanOrEqual(0)
    expect(receiptAt).toBeGreaterThan(slipAt)
  })

  it('keeps exactly one file input, the slip one, accepting images', () => {
    expect(html.match(/<input/g)).toHaveLength(1)
    const input = html.match(/<input[^>]*>/)![0]
    expect(input).toContain('type="file"')
    expect(input).toContain('accept="image/*"')
    expect(input).toContain('aria-label="แนบสลิปจากธนาคาร เลือกรูปจากแกลเลอรี"')
    expect(grid.indexOf('<input')).toBeLessThan(grid.indexOf('aria-disabled="true"'))
  })

  it('keeps the statement import button before the grid', () => {
    const at = html.indexOf('นำเข้า Statement บัตรเครดิต')
    expect(at).toBeGreaterThanOrEqual(0)
    expect(at).toBeLessThan(html.indexOf('grid-cols-2'))
    expect(html).toContain('หรือแนบรูปจากเครื่อง')
    expect(html).toMatch(/<button[^>]*>(?:(?!<\/button>).)*นำเข้า Statement บัตรเครดิต/s)
  })
})
