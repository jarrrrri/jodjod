// JJ-51: the cards tab and card detail by billing cycle, on the worked example of JJ-50.
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CreditCard, Loan, Transaction } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.stubGlobal('window', globalThis)

// On the server zustand reads each store's initial state. Read the state set by the test instead.
const { useSyncExternalStore } = React
const useLiveSnapshot: typeof useSyncExternalStore = (subscribe, getSnapshot) => useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
Object.assign(React, { useSyncExternalStore: useLiveSnapshot })
afterAll(() => Object.assign(React, { useSyncExternalStore }))

const { useData } = await import('../../store/data')
const { useUi } = await import('../../store/ui')
const { CardsTab } = await import('./CardsTab')
const { PaySheet } = await import('./PaySheet')
const { cardView } = await import('../../lib/calculators')

// Fake data only. Today 20 Dec 2569; months are 0-based.
const TODAY = new Date(2026, 11, 20, 12)
const at = (m: number, day: number) => new Date(2026, m, day, 12).toISOString()
const card = (over: Partial<CreditCard>): CreditCard => ({
  id: 'c', user_id: 'u', bank_name: 'ธนาคารตัวอย่าง', card_name: 'บัตร', last_four_digits: '0000', card_color: '#000000',
  credit_limit: 80000, initial_balance: 0, interest_rate: 16, statement_day: 3, due_day: 23, is_pinned: false, sort_order: 0, limit_group: null, created_at: '', ...over,
})
let seq = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++seq}`, user_id: 'u', tx_date: at(11, 20), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'x', amount: 100,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null, is_edited: false, metadata: {}, created_at: '', ...over,
})
const charge = (cardId: string, amount: number, date: string, over: Partial<Transaction> = {}) => tx({ amount, tx_date: date, payment_method: 'CREDIT_CARD', card_id: cardId, ...over })
const pay = (cardId: string, amount: number, date: string) =>
  tx({ type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', amount, tx_date: date, card_id: cardId, metadata: { payment: { pay_type: 'custom', installment_amount: 0, installments: [] } } })

const A = card({ id: 'A', card_name: 'บัตรเอ', initial_balance: 9300, sort_order: 0 })
const B = card({ id: 'B', card_name: 'บัตรบี', statement_day: 24, due_day: 10, credit_limit: 30000, sort_order: 1 })
const C = card({ id: 'C', card_name: 'บัตรซี', statement_day: 10, due_day: 25, credit_limit: 20000, sort_order: 2 })
const carLoan: Loan = {
  id: 'l', user_id: 'u', type: 'car', name: 'รถทดลอง', lender: null, base_balance: 300000, monthly_amount: 6200, due_day: 28, interest_rate: null,
  total_months: 48, paid_months: 10, sort_order: 0, created_at: '',
}
const example = [
  charge('A', 400, at(11, 1)), charge('A', 300, at(11, 3)), charge('A', 1000, at(11, 4)), charge('A', 800, at(11, 20)),
  charge('B', 3000, at(10, 10)), pay('B', 3000, at(11, 8)), charge('B', 1000, at(11, 5)), charge('B', 1500, at(11, 15)),
  charge('C', 400, at(11, 19)),
]

const show = (cardId: string, over: { transactions?: Transaction[]; today?: Date; cards?: CreditCard[]; loans?: Loan[] } = {}) => {
  useUi.setState({ today: over.today ?? TODAY, accountTab: 'cards', debtTab: 'card', cardId, sheets: [] })
  useData.setState({ cards: over.cards ?? [A, B, C], loans: over.loans ?? [carLoan], transactions: over.transactions ?? example, installments: [], subscriptions: [], accounts: [], status: 'ready' } as never)
  return renderToStaticMarkup(<CardsTab />)
}
/** Text of the page without tags. */
const text = (html: string) => html.replace(/<[^>]+>/g, '')
/** The text of one carousel card. */
const carouselCard = (html: string, name: string) => text(html.match(new RegExp(`aria-label="ดูรายละเอียดบัตร ${name}".*?</button>`))?.[0] ?? '')
const section = (html: string, label: string) => text(html.match(new RegExp(`<section aria-label="${label}".*?</section>`))?.[0] ?? '')

beforeEach(() => {
  seq = 0
})

describe('cards tab (worked example)', () => {
  it('top box: ฿16,200 to pay, next due 23 ธ.ค.', () => {
    const page = text(show('A'))
    expect(page).toContain('บิลที่ยังต้องจ่าย (บัตร + สินเชื่อ)')
    expect(page).toContain('ครบถัดไป 23 ธ.ค.฿16,200')
    expect(page).not.toContain('ต้องจ่ายบัตรและสินเชื่อเดือนนี้')
  })

  it('carousel: A "จ่าย ~฿10,000", B "จ่ายครบแล้ว", C "ยังไม่มีบิล"', () => {
    const html = show('A')
    expect(carouselCard(html, 'บัตรเอ')).toContain('จ่าย ~฿10,000')
    expect(carouselCard(html, 'บัตรบี')).toContain('จ่ายครบแล้ว')
    expect(carouselCard(html, 'บัตรซี')).toContain('ยังไม่มีบิล')
  })

  it('card A: latest bill, this cycle and วงเงินว่าง', () => {
    const html = show('A')
    const bill = section(html, 'บิลล่าสุด')
    expect(bill).toContain('ต้องจ่ายรอบนี้~฿10,000')
    expect(bill).toContain('ขั้นต่ำของบิลนี้฿800')
    expect(bill).toContain('บิลวันที่ 3 ธ.ค. 69 · ครบกำหนดจ่าย 23 ธ.ค. 69 · อีก 3 วัน')
    expect(bill).toContain('ดอกเบี้ยรอบหน้า ~฿133 (ประมาณ) ไม่บวกเข้ายอดหนี้ในแอป')
    expect(bill).toContain('ชำระบิล')
    const cycle = section(html, 'ยอดรูดรอบนี้')
    expect(cycle).toContain('~฿1,800')
    expect(cycle).toContain('ตัดยอด 3 ม.ค. 70 · ครบกำหนด 23 ม.ค. 70')
    expect(section(html, 'วงเงิน')).toContain('วงเงินคงเหลือ฿68,200')
  })

  it('card C: no bill yet, first bill 10 ม.ค. 70, ~฿400 this cycle', () => {
    const html = show('C')
    const bill = section(html, 'บิลล่าสุด')
    expect(bill).toContain('ยังไม่มีบิล บิลแรกจะออกวันที่ 10 ม.ค. 70')
    expect(bill).toContain('มีบิลที่ยังไม่ได้จ่ายอยู่? แก้ไขยอดตามแอปธนาคาร')
    // JJ-63: "ยอดรูดรอบนี้" can be paid ahead.
    expect(bill).toContain('ชำระบิล')
    expect(section(html, 'ยอดรูดรอบนี้')).toContain('~฿400')
  })

  it('card B: paid in full, no minimum, pay button to pay this cycle ahead (JJ-63)', () => {
    const bill = section(show('B'), 'บิลล่าสุด')
    expect(bill).toContain('จ่ายครบแล้ว ฿3,000')
    expect(bill).not.toContain('ขั้นต่ำของบิลนี้')
    expect(bill).toContain('ชำระบิล')
  })

  it('never uses the old words', () => {
    for (const id of ['A', 'B', 'C']) {
      const page = text(show(id))
      for (const word of ['ยอดที่ยังต้องชำระ', 'คงเหลือ', 'วันสรุปยอด', 'ว่าง ฿']) expect(page.replaceAll('วงเงินว่าง ฿', '').replaceAll('วงเงินคงเหลือ', '')).not.toContain(word)
    }
  })
})

describe('states', () => {
  it('partial: after paying ฿4,000 of A', () => {
    const html = show('A', { transactions: [...example, pay('A', 4000, at(11, 20))] })
    expect(carouselCard(html, 'บัตรเอ')).toContain('จ่าย ~฿6,000')
    const bill = section(html, 'บิลล่าสุด')
    expect(bill).toContain('จ่ายแล้ว ฿4,000 จาก ฿10,000')
    expect(bill).toContain('ต้องจ่ายรอบนี้~฿6,000')
  })

  it('JJ-71: payment history sits in a light green box, rows stacked full width', () => {
    const html = show('A', { transactions: [...example, pay('A', 4000, at(11, 20))] })
    const box = html.match(/<div class="([^"]*)"><button aria-label="แก้ไขหรือยกเลิก/)?.[1].split(' ') ?? []
    expect(box).toEqual(expect.arrayContaining(['flex', 'flex-col', 'bg-emerald-50/70', 'border-emerald-100', 'text-emerald-800']))
  })

  it('overdue: grey "ครบกำหนดไปแล้ว N วัน", nothing red', () => {
    const html = show('A', { today: new Date(2026, 11, 26, 12) })
    const bill = html.match(/<section aria-label="บิลล่าสุด".*?<\/section>/)?.[0] ?? ''
    expect(text(bill)).toContain('ครบกำหนดไปแล้ว 3 วัน')
    expect(bill).not.toMatch(/rose|red-/)
  })

  it('overpaid: "จ่ายล่วงหน้า ฿X หักจากบิลรอบหน้า"', () => {
    const bill = section(show('A', { transactions: [...example, pay('A', 12000, at(11, 20))] }), 'บิลล่าสุด')
    expect(bill).toContain('จ่ายครบแล้ว ฿12,000')
    expect(bill).toContain('จ่ายล่วงหน้า ฿2,000 หักจากบิลรอบหน้า')
  })

  it('from statement: satang, no ~, tag and import date', () => {
    const S = card({ id: 'S', card_name: 'บัตรเอส', bill_date: '2026-12-03', bill_total: 700.25, bill_source: 'statement' })
    const imported = charge('S', 700.25, at(11, 2), { metadata: { statement: { fp: 'f', line: '1', at: new Date(2026, 11, 5, 10).toISOString(), period: '2026-12-03' } } })
    const html = show('S', { cards: [S], loans: [], transactions: [imported] })
    const bill = section(html, 'บิลล่าสุด')
    expect(bill).toContain('จาก Statement')
    expect(bill).toContain('ต้องจ่ายรอบนี้฿700.25')
    expect(bill).toContain('ตรงกับใบแจ้งยอดที่นำเข้าเมื่อ 5 ธ.ค. 69')
    expect(carouselCard(html, 'บัตรเอส')).toContain('จ่าย ฿700.25')
  })

  it('edited bill: "แก้ยอดเอง" with the bank minimum; the bill is edited in the bank-update sheet (JJ-152)', () => {
    const S = card({ id: 'S', card_name: 'บัตรเอส', initial_balance: 4000.5, bill_date: '2026-12-03', bill_total: 4000.5, bill_minimum: 400, bill_source: 'user' })
    const bill = section(show('S', { cards: [S], loans: [], transactions: [] }), 'บิลล่าสุด')
    expect(bill).toContain('แก้ยอดเอง')
    expect(bill).not.toContain('จาก Statement')
    expect(bill).toContain('ต้องจ่ายรอบนี้฿4,000.50')
    expect(bill).toContain('ขั้นต่ำของบิลนี้฿400')
    expect(bill).toMatch(/บิลล่าสุด\s*แก้ยอดเอง\s*ต้องจ่ายรอบนี้/)
    expect(bill).not.toContain('แก้ยอดบิล')
  })

  it('nothing to pay: "ไม่มีบิลที่ยังต้องจ่าย"', () => {
    expect(text(show('B', { cards: [B, C], loans: [] }))).toContain('ไม่มีบิลที่ยังต้องจ่าย')
  })

  it('shared limit: each card of the pool and one วงเงินว่าง for the pool', () => {
    const A2 = { ...A, limit_group: 'g' }
    const D = card({ id: 'D', card_name: 'บัตรดี', limit_group: 'g', sort_order: 3 })
    const rows = [...example, charge('D', 2000, at(11, 10))]
    const free = (id: string) => text(show(id, { cards: [A2, B, C, D], transactions: rows })).match(/วงเงินคงเหลือ฿[\d,]+/)?.[0]
    expect(free('A')).toBe('วงเงินคงเหลือ฿66,200')
    expect(free('D')).toBe('วงเงินคงเหลือ฿66,200')
  })
})

describe('PaySheet prefill', () => {
  it('"ตามยอด" is the bill left to pay and "ขั้นต่ำ" its minimum', () => {
    show('A')
    const rows = [...example, pay('A', 4000, at(11, 20))]
    useData.setState({ transactions: rows })
    const page = text(renderToStaticMarkup(<PaySheet card={cardView(A, [], [], rows, TODAY)} />))
    expect(page).toContain('ตามยอด (เต็มจำนวน)ไม่เสียดอกเบี้ย฿6,000')
    expect(page).toMatch(/ขั้นต่ำ.*?฿0|จ่ายขั้นต่ำครบแล้ว/)
    expect(page).toContain('ครบกำหนด 23 ธ.ค. 69')
  })
})
