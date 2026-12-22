import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { AttachSheet } from './AttachSheet'

const html = renderToStaticMarkup(<AttachSheet />)

/** The tile element itself (open tag + inner html), cut at its own closing tag. */
const tileMatch = html.match(/<div([^>]*aria-disabled="true"[^>]*)>(.*?)<\/div>/s)
const tileAttrs = tileMatch?.[1] ?? ''
const tile = tileMatch?.[2] ?? ''

/**
 * The 2-column grid, from its open tag to the end of the receipt tile.
 * A greedy match to `</div>` would run to the sheet's last closing tag, so cut at the tile instead;
 * the side-by-side test checks that the grid closes right after the tile.
 */
const gridStart = html.search(/<div[^>]*class="[^"]*grid-cols-2/)
const tileEnd = tileMatch ? tileMatch.index! + tileMatch[0].length : -1
const grid = gridStart >= 0 && tileEnd > gridStart ? html.slice(gridStart, tileEnd) : ''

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

  it('hides the visible text from screen readers so the label is not read twice', () => {
    // Walk the tile's tags and note, for each text node, whether an aria-hidden ancestor is open.
    const hiddenStack: boolean[] = []
    const texts: { text: string; hidden: boolean }[] = []
    for (const [, close, attrs, text] of tile.matchAll(/<(\/?)[a-z]+([^>]*)>|([^<]+)/g)) {
      if (text) texts.push({ text, hidden: hiddenStack.includes(true) })
      else if (close) hiddenStack.pop()
      else if (!attrs.endsWith('/')) hiddenStack.push(attrs.includes('aria-hidden="true"'))
    }
    expect(texts.map((t) => t.text)).toEqual(['เร็วๆ นี้', 'ใบเสร็จ', 'ยังใช้งานไม่ได้'])
    expect(texts.every((t) => t.hidden)).toBe(true)
  })
})

describe('AttachSheet layout and unchanged parts', () => {
  it('puts slip and receipt side by side in a 2-column grid, slip first', () => {
    expect(grid).not.toBe('')
    expect(html.slice(tileEnd).startsWith('</div>')).toBe(true)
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

  it('orders the sheet: picture heading, slip and receipt, statement heading, statement button', () => {
    const order = ['>แนบรูปจากเครื่อง<', '<input', 'aria-disabled="true"', '>หรือนำเข้าทั้งรอบบิล<', 'นำเข้า Statement บัตรเครดิต'].map((s) => html.indexOf(s))
    expect(order.every((at) => at >= 0)).toBe(true)
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(html).not.toContain('หรือแนบรูปจากเครื่อง')
  })

  it('keeps the statement import as a full-width button with its description', () => {
    const button = html.match(/<button([^>]*)>((?:(?!<\/button>).)*นำเข้า Statement บัตรเครดิต.*?)<\/button>/s)
    expect(button).not.toBeNull()
    expect(button![1]).toMatch(/\bw-full\b/)
    expect(button![2]).toContain('อัปโหลด PDF ระบบอ่านทุกรายการให้ ไม่ต้องพิมพ์ทีละรายการ')
  })

  it('has no tabindex that would change the keyboard order', () => {
    expect(html.slice(html.indexOf('>แนบรูปจากเครื่อง<'))).not.toMatch(/tabindex/i)
  })
})
