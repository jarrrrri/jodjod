// JJ-54: "สรุปบัตรทุกใบ" page. Fake data only (JJ-50 worked example, today 20 Dec 2569).
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand/vanilla'
import type { CreditCard, Transaction } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.stubGlobal('window', globalThis)
vi.stubGlobal('history', { pushState: () => {}, replaceState: () => {}, go: () => {} })
// Rendering on the "server" reads a store's initial state: make the stores read the state set by each test.
vi.mock('zustand', async () => {
  const { useSyncExternalStore } = await import('react')
  const { createStore } = await import('zustand/vanilla')
  return {
    create: (init: StateCreator<unknown>) => {
      const api = createStore(init)
      const useStore = (select = (s: unknown) => s) => useSyncExternalStore(api.subscribe, () => select(api.getState()), () => select(api.getState()))
      return Object.assign(useStore, api)
    },
  }
})

const { useData } = await import('../../store/data')
const { useUi } = await import('../../store/ui')
const { AllCardsSummary } = await import('./AllCardsSummary')

const TODAY = new Date(2026, 11, 20, 12)
const at = (m: number, day: number) => new Date(2026, m, day, 12).toISOString()
const card = (over: Partial<CreditCard>): CreditCard => ({
  id: 'c', user_id: 'u', bank_name: 'Fake Bank', card_name: 'Fake Card', last_four_digits: '0000', card_color: '#000000',
  credit_limit: 80000, initial_balance: 0, interest_rate: 16, statement_day: 3, due_day: 23, is_pinned: false, sort_order: 0, limit_group: null, created_at: '', ...over,
})
let seq = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++seq}`, user_id: 'u', tx_date: at(11, 20), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'x', amount: 100,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null, is_edited: false, metadata: {}, created_at: '', ...over,
})
const charge = (cardId: string, amount: number, date: string) => tx({ amount, tx_date: date, payment_method: 'CREDIT_CARD', card_id: cardId })
const pay = (cardId: string, amount: number, date: string) =>
  tx({ type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', amount, tx_date: date, card_id: cardId, metadata: { payment: { pay_type: 'custom', installment_amount: 0, installments: [] } } })

const A = card({ id: 'A', card_name: 'บัตรเอ', statement_day: 3, due_day: 23, initial_balance: 9300 })
const B = card({ id: 'B', card_name: 'บัตรบี', statement_day: 24, due_day: 10, credit_limit: 30000 })
const C = card({ id: 'C', card_name: 'บัตรซี', statement_day: 10, due_day: 25, credit_limit: 20000, created_at: at(11, 18) })
const example: Transaction[] = [
  charge('A', 400, at(11, 1)),
  charge('A', 300, at(11, 3)),
  charge('A', 1000, at(11, 4)),
  charge('A', 800, at(11, 20)),
  charge('B', 3000, at(10, 10)),
  pay('B', 3000, at(11, 8)),
  charge('B', 1000, at(11, 5)),
  charge('B', 1500, at(11, 15)),
  charge('C', 400, at(11, 19)),
  tx({ amount: 3000, tx_date: at(11, 2) }),
  tx({ amount: 2000, tx_date: at(11, 12) }),
]

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const section = (html: string, label: string) => text(html.match(new RegExp(`<section aria-label="${label}".*?</section>`, 's'))?.[0] ?? '')
const render = (year = 2026, month = 11) => renderToStaticMarkup(<AllCardsSummary year={year} month={month} onBack={() => {}} />)

beforeEach(() => {
  useUi.setState({ today: TODAY })
  useData.setState({ cards: [A, B, C], transactions: example, installments: [], subscriptions: [], loans: [], accounts: [], status: 'ready' })
})

describe('AllCardsSummary, worked example', () => {
  it('(ก) ฿10,000 · 1 ใบ · ครบ 23 ธ.ค. · ครบถัดไป 23 ธ.ค. ฿10,000', () => {
    const s = section(render(), 'บิลที่ยังต้องจ่าย')
    expect(s).toContain('บิลที่ยังต้องจ่ายทั้งหมด ฿10,000')
    expect(s).toContain('1 ใบ · ครบ 23 ธ.ค.')
    expect(s).not.toContain('–')
    expect(s).toContain('ครบถัดไป 23 ธ.ค. ฿10,000')
  })

  it('(ข) 5,000 / 700 / 0 / ~4,700 and ใช้ไป ฿10,400', () => {
    const s = section(render(), 'ยอดใช้แยกตามการตัดเงิน')
    expect(s).toContain('จ่ายสด/โอน ฿5,000')
    expect(s).toContain('รูดบัตรอยู่ในบิลแล้ว ฿700')
    expect(s).toContain('งวดผ่อนในบิล ฿0')
    expect(s).toContain('ยังไม่ตัดรอบบิล ~฿4,700')
    expect(s).toContain('ใช้ไป ฿10,400')
  })

  it('(ค) B faded and paid, then A ~฿10,000 in 3 days; C not listed', () => {
    const html = render()
    const s = section(html, 'ต้องจ่ายวันไหน')
    expect(s.indexOf('บัตรบี')).toBeLessThan(s.indexOf('บัตรเอ'))
    expect(s).toContain('10 ธ.ค. บัตรบี บิลตัดยอด 24 พ.ย. จ่ายครบแล้ว')
    expect(s).toContain('23 ธ.ค. บัตรเอ บิลตัดยอด 3 ธ.ค. ~฿10,000 อีก 3 วัน')
    expect(s).not.toContain('บัตรซี')
    expect(html).toMatch(/data-paid="true" class="[^"]*opacity-60/)
  })

  it('(ง) B → A → C by next statement date', () => {
    const s = section(render(), 'ตัดยอดรอบถัดไป')
    expect(s).toContain('บัตรบี ตัดยอด 24 ธ.ค. · ครบกำหนด 10 ม.ค. ~฿2,500')
    expect(s).toContain('บัตรเอ ตัดยอด 3 ม.ค. · ครบกำหนด 23 ม.ค. ~฿1,800')
    expect(s).toContain('บัตรซี ตัดยอด 10 ม.ค. · ครบกำหนด 25 ม.ค. ~฿400')
    expect(s.indexOf('บัตรบี')).toBeLessThan(s.indexOf('บัตรเอ'))
    expect(s.indexOf('บัตรเอ')).toBeLessThan(s.indexOf('บัตรซี'))
  })

  it('(จ) per card lines, C has no bill, รวมทุกใบ ฿5,400', () => {
    const s = section(render(), 'แต่ละใบใช้ไปเท่าไหร่เดือนนี้')
    expect(s).toContain('บัตรเอ ฿2,500 ตัดยอดวันที่ 3 · ครบกำหนดวันที่ 23 ยอดรูดรอบนี้ ~฿1,800 ครบกำหนดชำระ 23 ธ.ค. · ต้องจ่าย ~฿10,000')
    expect(s).toContain('บัตรบี ฿2,500 ตัดยอดวันที่ 24 · ครบกำหนดวันที่ 10 ยอดรูดรอบนี้ ~฿2,500 บิลครบกำหนด 10 ธ.ค. · จ่ายครบแล้ว')
    expect(s).toContain('บัตรซี ฿400 ตัดยอดวันที่ 10 · ครบกำหนดวันที่ 25 ยอดรูดรอบนี้ ~฿400 ยังไม่มีบิล')
    expect(s).toContain('รวมทุกใบ ฿5,400')
  })
})

describe('AllCardsSummary, states', () => {
  it('every bill paid: "ไม่มีบิลที่ยังต้องจ่าย"', () => {
    useData.setState({ transactions: [...example, pay('A', 10000, at(11, 19))] })
    expect(section(render(), 'บิลที่ยังต้องจ่าย')).toContain('ไม่มีบิลที่ยังต้องจ่าย')
  })

  it('overdue bill shows "ครบกำหนดไปแล้ว N วัน"', () => {
    useUi.setState({ today: new Date(2026, 11, 26, 12) })
    expect(section(render(), 'ต้องจ่ายวันไหน')).toContain('ครบกำหนดไปแล้ว 3 วัน')
  })

  it('a card deleted from the store leaves the page', () => {
    useData.setState({ cards: [B, C], transactions: example.filter((t) => t.card_id !== 'A') })
    expect(render()).not.toContain('บัตรเอ')
  })

  it('a deleted card\'s charges show as one "บัตรที่ลบแล้ว" row before รวมทุกใบ', () => {
    const orphan = tx({ amount: 600, tx_date: at(11, 6), payment_method: 'CREDIT_CARD', card_id: null })
    useData.setState({ transactions: [...example, orphan] })
    const s = section(render(), 'แต่ละใบใช้ไปเท่าไหร่เดือนนี้')
    expect(s).toContain('บัตรซี ฿400 ตัดยอดวันที่ 10 · ครบกำหนดวันที่ 25 ยอดรูดรอบนี้ ~฿400 ยังไม่มีบิล บัตรที่ลบแล้ว ฿600 รวมทุกใบ ฿6,000')
  })

  it('no deleted card rows: no "บัตรที่ลบแล้ว" row', () => {
    expect(render()).not.toContain('บัตรที่ลบแล้ว')
  })

  it('past month: no (ค), (ง) or "ยังไม่ตัดรอบบิล"', () => {
    const html = render(2026, 10)
    expect(html).not.toContain('ต้องจ่ายวันไหน')
    expect(html).not.toContain('ตัดยอดรอบถัดไป')
    expect(html).not.toContain('ยังไม่ตัดรอบบิล')
    expect(html).toContain('พฤศจิกายน 2569')
    expect(section(html, 'แต่ละใบใช้ไปเท่าไหร่เดือนนั้น')).toContain('บัตรบี ฿3,000')
  })

  it('has a back button to the summary', () => {
    expect(render()).toContain('aria-label="กลับไปสรุปรายเดือน"')
  })
})
