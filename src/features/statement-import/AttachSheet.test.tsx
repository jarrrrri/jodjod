import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.stubGlobal('window', globalThis)

const { AttachSheet } = await import('./AttachSheet')
const { ATTACH_FEATURES } = await import('./attachFeatures')

const html = renderToStaticMarkup(<AttachSheet />)

/** The disabled tiles (open tag attrs + inner html), each cut at its own closing tag: they hold only spans. */
const tiles = [...html.matchAll(/<div([^>]*aria-disabled="true"[^>]*)>(.*?)<\/div>/gs)]
const tileOf = (title: string) => tiles.find((m) => m[1].includes(`aria-label="${title} `))
const receipt = tileOf('ใบเสร็จ')
/** The bank statement entry is a button since JJ-44. */
const bank = html.match(/<button[^>]*>(?:(?!<\/button>).)*นำเข้า Statement บัญชีธนาคาร.*?<\/button>/s)

/**
 * The 2-column grid, from its open tag to the end of the receipt tile.
 * A greedy match to `</div>` would run to the sheet's last closing tag, so cut at the tile instead;
 * the side-by-side test checks that the grid closes right after the tile.
 */
const gridStart = html.search(/<div[^>]*class="[^"]*grid-cols-2/)
const tileEnd = receipt ? receipt.index! + receipt[0].length : -1
const grid = gridStart >= 0 && tileEnd > gridStart ? html.slice(gridStart, tileEnd) : ''

describe('AttachSheet coming-soon tiles', () => {
  it('renders exactly one disabled tile, the receipt; the bank statement is a button', () => {
    expect(html.match(/aria-disabled="true"/g)).toHaveLength(1)
    expect(receipt).toBeDefined()
    expect(bank).toBeDefined()
  })

  it('keeps the receipt off in main, decided in one place', () => {
    expect(ATTACH_FEATURES).toEqual({ receipt: false, bankStatement: true })
  })
})

describe.each([
  ['ใบเสร็จ', () => receipt],
])('AttachSheet %s tile', (title, get) => {
  const match = () => get()!
  const attrs = () => match()[1]
  const inner = () => match()[2]

  it('has the title and secondary text inside the tile', () => {
    expect(inner()).toContain(`>${title}<`)
    expect(inner()).toContain('ยังใช้งานไม่ได้')
  })

  it('shows the coming-soon badge at the top right of the tile', () => {
    const badge = inner().match(/<span([^>]*)>เร็วๆ นี้<\/span>/)
    expect(badge).not.toBeNull()
    expect(badge![1]).toMatch(/\babsolute\b/)
    expect(badge![1]).toMatch(/-top-\d/)
    expect(badge![1]).toMatch(/\bright-\d/)
    expect(badge![1]).toContain('bg-slate-200')
    expect(badge![1]).toContain('text-slate-600')
    expect(attrs()).toMatch(/\brelative\b/)
  })

  it('uses a grey dashed border, readable grey text and is not clickable', () => {
    expect(attrs()).toContain('border-dashed')
    expect(attrs()).toContain('border-slate-300')
    expect(attrs()).toContain('bg-slate-50')
    expect(attrs()).toContain('text-slate-500')
    expect(attrs()).not.toContain('text-slate-400')
    expect(attrs()).not.toMatch(/border-(indigo|emerald|red|blue)/)
    expect(attrs()).toContain('cursor-not-allowed')
    expect(attrs()).not.toContain('cursor-pointer')
  })

  it('is a group, not a button, label, link or form control, and has no handlers or tab stop', () => {
    expect(match()[0]).toMatch(/^<div/)
    expect(attrs()).toContain('role="group"')
    expect(inner()).not.toMatch(/<(input|button|a|label|select|textarea)\b/)
    expect(match()[0]).not.toMatch(/onclick|href=|tabindex/i)
  })

  it('has an accessible label that tells the tile is unavailable', () => {
    expect(attrs()).toContain(`aria-label="${title} ยังใช้งานไม่ได้ เร็วๆ นี้"`)
  })

  it('hides the visible text from screen readers so the label is not read twice', () => {
    // Walk the tile's tags and note, for each text node, whether an aria-hidden ancestor is open.
    const hiddenStack: boolean[] = []
    const texts: { text: string; hidden: boolean }[] = []
    for (const [, close, tagAttrs, text] of inner().matchAll(/<(\/?)[a-z]+([^>]*)>|([^<]+)/g)) {
      if (text) texts.push({ text, hidden: hiddenStack.includes(true) })
      else if (close) hiddenStack.pop()
      else if (!tagAttrs.endsWith('/')) hiddenStack.push(tagAttrs.includes('aria-hidden="true"'))
    }
    expect(texts.map((t) => t.text)).toEqual(['เร็วๆ นี้', title, 'ยังใช้งานไม่ได้'])
    expect(texts.every((t) => t.hidden)).toBe(true)
  })
})

describe('AttachSheet layout and unchanged parts', () => {
  it('puts slip and receipt side by side in a 2-column grid, slip first', () => {
    expect(grid).not.toBe('')
    expect(html.slice(tileEnd).startsWith('</div>')).toBe(true)
    const slipAt = grid.indexOf('สลิปจากธนาคาร')
    const receiptAt = grid.indexOf('aria-label="ใบเสร็จ ')
    expect(slipAt).toBeGreaterThanOrEqual(0)
    expect(receiptAt).toBeGreaterThan(slipAt)
  })

  it('keeps exactly one file input, the slip one, accepting images', () => {
    expect(html.match(/type="file"/g)).toHaveLength(1)
    const input = html.match(/<input[^>]*type="file"[^>]*>/)![0]
    expect(input).toContain('type="file"')
    expect(input).toContain('accept="image/*"')
    expect(input).toContain('aria-label="แนบสลิปจากธนาคาร เลือกรูปจากแกลเลอรี"')
    expect(grid.indexOf('<input')).toBeLessThan(grid.indexOf('aria-disabled="true"'))
  })

  it('orders the sheet: picture heading, slip and receipt, statement heading, card statement, bank statement', () => {
    const order = [
      '>แนบรูปจากเครื่อง<',
      '<input',
      'aria-label="ใบเสร็จ ',
      '>หรือนำเข้าทั้งเดือนจาก Statement<',
      'นำเข้า Statement บัตรเครดิต',
      '>นำเข้า Statement บัญชีธนาคาร<',
    ].map((s) => html.indexOf(s))
    expect(order.every((at) => at >= 0)).toBe(true)
    expect(order).toEqual([...order].sort((a, b) => a - b))
  })

  it('puts the bank statement tile outside the 2-column grid, after the card statement button', () => {
    expect(grid).not.toContain('บัญชีธนาคาร')
    expect(bank!.index!).toBeGreaterThan(html.indexOf('</button>', html.indexOf('นำเข้า Statement บัตรเครดิต')))
  })

  it('uses the new wording only', () => {
    expect(html).toContain('>เลือกจากแกลเลอรี<')
    for (const old of ['หรือนำเข้าทั้งรอบบิล', 'อ่านยอด วันที่ เวลาให้', 'หรือแนบรูปจากเครื่อง']) expect(html).not.toContain(old)
  })

  it('shows nothing of the slip result before a slip is picked', () => {
    for (const text of ['slip-caption', 'บันทึกสลิปเข้าแชท', 'หมวดที่ตรวจพบ', 'จ่ายด้วย', 'role="status"', 'role="alert"']) expect(html).not.toContain(text)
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
