import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account, CustomCategory, Transaction } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.stubGlobal('window', globalThis)
// A server render reads a store's initial state; make the sheet read the state each test sets instead.
vi.mock('../../store/data', async (load) => {
  const real = await load<typeof import('../../store/data')>()
  const useData = Object.assign(<T,>(pick: (s: ReturnType<typeof real.useData.getState>) => T) => pick(real.useData.getState()), real.useData)
  return { ...real, useData }
})

const { useData } = await import('../../store/data')
const { WalletFlowSheet } = await import('./WalletFlowSheet')

// Made-up wallets and amounts.
const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const main = wallet({ id: 'main', name: 'บัญชีหลัก', is_default: true, sort_order: 0, base_amount: 2000 })
const ew = wallet({ id: 'ew', kind: 'ewallet', name: 'วอลเล็ต', sort_order: 4, base_amount: 300, color: 1 })
const saved = wallet({ id: 'save', kind: 'save', type: 'ออมทรัพย์', name: 'เงินเก็บ', sort_order: 9, base_amount: 50 })
const fund = wallet({ id: 'fund', kind: 'invest', type: 'กองทุนรวม', name: 'กองทุน', sort_order: 10 })
const mine = { id: 'c1', label: 'กาแฟ', kind: 'out', color: 2, keywords: [] } as unknown as CustomCategory
const income = { id: 'c2', label: 'ปันผล', kind: 'in', color: 3, keywords: [] } as unknown as CustomCategory

const render = (mode: 'in' | 'out' | 'xfer', walletId = 'main') => renderToStaticMarkup(<WalletFlowSheet walletId={walletId} mode={mode} />)
const text = (html: string) => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ')
const selectedTab = (html: string) => html.match(/<button[^>]*aria-selected="true"[^>]*>([^<]*)<\/button>/)?.[1]

beforeEach(() => {
  useData.setState({ accounts: [main, ew, saved, fund], transactions: [], categories: [mine, income], cards: [] })
})

describe('WalletFlowSheet', () => {
  it('opens on the tab of the button pressed, with its title and colour', () => {
    const cases = [
      ['in', 'เงินเข้า', 'เพิ่มเงินเข้า', 'บันทึกเงินเข้า', '#059669'],
      ['out', 'จ่ายออก', 'บันทึกรายจ่าย', 'บันทึกรายจ่าย', '#E11D48'],
      ['xfer', 'โอน', 'โอนไปกระเป๋าอื่น', 'โอนเงิน', '#4F46E5'],
    ] as const
    for (const [mode, tab, title, save, color] of cases) {
      const html = render(mode)
      expect(html.match(/role="tab"/g)).toHaveLength(3)
      expect(selectedTab(html)).toBe(tab)
      expect(html).toContain(`<h2 class="text-lg font-bold break-words">${title}</h2>`)
      expect(html).toMatch(new RegExp(`<button type="submit"[^>]*style="background:${color}"[^>]*>${save}</button>`))
      expect(html).toMatch(new RegExp(`<input[^>]*inputMode="decimal"[^>]*style="border-color:${color}`))
    }
  })

  it('says which wallet and its balance under the title', () => {
    expect(text(render('in'))).toContain('เข้า บัญชีหลัก · คงเหลือ ฿2,000')
    expect(text(render('out', 'ew'))).toContain('จาก วอลเล็ต · คงเหลือ ฿300')
    expect(text(render('xfer'))).toContain('จาก บัญชีหลัก · คงเหลือ ฿2,000')
  })

  it('has the quick amounts of each mode', () => {
    expect(text(render('in'))).toContain('฿1,000฿5,000฿15,000')
    expect(text(render('out'))).toContain('฿100฿500฿1,000')
    expect(text(render('xfer'))).toContain('฿100฿500฿1,000')
  })

  it('shows the preview and the note of each mode', () => {
    expect(text(render('in'))).toContain('ยอดใน บัญชีหลัก฿2,000 → ฿2,000')
    expect(text(render('in'))).toContain('นับเป็นรายรับของเดือนนี้ และบวกเข้ายอดของกระเป๋านี้')
    expect(text(render('out'))).toContain('นับเป็นรายจ่ายของเดือนนี้ และหักจากยอดของกระเป๋านี้')
    expect(text(render('xfer'))).toContain('ย้ายเงินระหว่างกระเป๋าของคุณเอง ไม่นับเป็นรายรับหรือรายจ่าย')
  })

  it('money in: where it came from, salary first', () => {
    const html = render('in')
    expect(text(html)).toContain('เงินมาจาก')
    expect(html).toMatch(/aria-pressed="true"[^>]*>เงินเดือน</)
    for (const s of ['งานเสริม', 'ได้รับโอน', 'คืนเงิน', 'อื่นๆ']) expect(html).toContain(`>${s}</button>`)
  })

  it('money out: the title and the design chips, food first, then the user’s own spending categories', () => {
    const html = render('out')
    expect(html).toContain('placeholder="เช่น ข้าวมันไก่, ค่าไฟ"')
    const chips = [...html.matchAll(/aria-pressed="(true|false)"[^>]*>([^<]*)<\/button>/g)].map((m) => [m[2], m[1]])
    expect(chips).toEqual([
      ['อาหาร', 'true'],
      ['เดินทาง', 'false'],
      ['ช้อปปิ้ง', 'false'],
      ['บิล', 'false'],
      ['อื่นๆ', 'false'],
      ['กาแฟ', 'false'],
    ])
  })

  it('transfer: every other wallet, savings included, investments not, with its balance', () => {
    const html = render('xfer')
    const options = [...html.matchAll(/role="radio"[^>]*>(.*?)<\/button>/g)].map((m) => text(m[1]))
    expect(options).toEqual(['วอลเล็ต฿300', 'เงินเก็บ฿50'])
    expect(html).toContain('background:#7C3AED')
  })

  it('transfer with no other wallet says so', () => {
    useData.setState({ accounts: [main] })
    expect(text(render('xfer'))).toContain('ยังไม่มีกระเป๋าอื่น')
  })

  it('warns before saving when the wallet is below zero already, but not for money in', () => {
    const below = { id: 'x', tx_date: new Date().toISOString(), type: 'EXPENSE', amount: 2500, payment_method: 'CASH_TRANSFER', account_id: null, to_account_id: null, metadata: {} } as unknown as Transaction
    useData.setState({ transactions: [below] })
    const warning = 'ยอดใน บัญชีหลัก ติดลบอยู่ ฿500 ลองแก้ยอดยกมาให้ตรงกับยอดจริง'
    expect(render('out')).toMatch(new RegExp(`role="status"[^>]*>${warning}<`))
    expect(render('xfer')).toContain(warning)
    expect(render('in')).not.toContain(warning)
    expect(render('out')).toMatch(/text-rose-700">-฿500</)
  })

  it('shows no error before save is pressed', () => {
    for (const mode of ['in', 'out', 'xfer'] as const) expect(render(mode)).not.toContain('role="alert"')
  })

  it('JJ-86: opens with the destination already picked when given toId, still changeable', () => {
    const html = renderToStaticMarkup(<WalletFlowSheet walletId="main" mode="xfer" toId="save" />)
    const checked = [...html.matchAll(/<button[^>]*role="radio"[^>]*aria-checked="true"[^>]*>(.*?)<\/button>/g)].map((m) => text(m[1]))
    expect(checked).toHaveLength(1)
    expect(checked[0]).toContain('เงินเก็บ')
    expect(html.match(/role="radio"/g)?.length).toBeGreaterThan(1)
  })

  it('says so when the wallet is gone', () => {
    expect(text(render('out', 'nope'))).toContain('ไม่พบกระเป๋านี้')
    expect(text(render('out', 'fund'))).toContain('ไม่พบกระเป๋านี้')
  })
})
