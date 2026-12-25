// JJ-117: the installment sheet's chip follows the statement dates, not bill payments; the
// "ผ่อนเดือนนี้แล้ว" button and its undo row are gone. Fake data only.
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand/vanilla'
import type { CreditCard, Installment, Transaction } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../../services/transactionService', () => ({ addTransactions: vi.fn(async () => {}), updateTransaction: vi.fn(async () => {}), deleteTransaction: vi.fn(async () => {}), listTransactions: vi.fn(async () => []) }))
vi.stubGlobal('window', globalThis)
vi.stubGlobal('history', { pushState: () => {}, replaceState: () => {}, go: () => {} })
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
const { billedSince, cardView } = await import('../../lib/calculators')
const { InstallmentSheet } = await import('./InstallmentSheets')

const day = (d: number, m = 11, y = 2026) => new Date(y, m, d, 12)
const card = (statement_day: number): CreditCard => ({
  id: 'c', user_id: 'u', bank_name: 'Fake Bank', card_name: 'Fake Card', last_four_digits: '0000', card_color: '#000000',
  credit_limit: 80000, initial_balance: 0, interest_rate: 16, statement_day, due_day: 10, is_pinned: false, sort_order: 0, limit_group: null, created_at: '',
})
const plan: Installment = {
  id: 'i1', user_id: 'u', card_id: 'c', item_name: 'Fake Phone', total_amount: 10000, monthly_amount: 1000, total_months: 10, paid_months: 2, created_at: '',
  // Billed in the app from the 25 Dec statement on (statement day 25).
  paid_as_of: '2026-12-24',
}
const payment = (on: Date, pay_type: 'full' | 'installment', id = `p-${on.getTime()}`): Transaction => ({
  id, user_id: 'u', tx_date: on.toISOString(), type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', category_id: null, item_title: 'x', amount: 1000,
  payment_method: 'CASH_TRANSFER', card_id: 'c', card_name_snapshot: null, account_id: null, is_edited: false, created_at: '',
  metadata: { payment: { pay_type, installment_amount: 1000, installments: [{ id: 'i1', periods: 1 }] } },
})
const sheet = (c: CreditCard, rows: Transaction[], today: Date) => {
  const v = cardView(c, [plan], [], rows, today)
  return { v, html: renderToStaticMarkup(<InstallmentSheet card={v} item={v.installments[0]} />) }
}

beforeEach(() => {
  useData.setState({ accounts: [], transactions: [], cards: [card(25)], installments: [plan], subscriptions: [], user: { id: 'u' } as never, status: 'ready' })
})

const GONE = ['ผ่อนเดือนนี้แล้ว', 'จ่ายงวดเดือนนี้แล้ว', 'รอจ่ายงวดเดือนนี้', 'ยกเลิก', 'งวดนี้จ่ายแล้ว']
const noneGone = (html: string) => GONE.forEach((t) => expect(html).not.toContain(t))

describe('installment sheet by billing cycle (JJ-117)', () => {
  it('after the statement date the chip says "งวดนี้เข้าบิลแล้ว", paid or not', () => {
    for (const rows of [[], [payment(day(28), 'full')]]) {
      const { v, html } = sheet(card(25), rows, day(5, 0, 2027))
      expect(v.installments[0]).toMatchObject({ paid: 3, billedThisCycle: true })
      expect(html).toContain('งวดนี้เข้าบิลแล้ว')
      expect(html).toContain('3/10 งวด')
      noneGone(html)
    }
  })

  it('before the plan\'s first in-app statement date: no chip, the count is the typed one', () => {
    const { v, html } = sheet(card(25), [], day(20))
    expect(v.installments[0]).toMatchObject({ paid: 2, billedThisCycle: false, startsNextBill: false })
    expect(html).not.toContain('งวดนี้เข้าบิลแล้ว')
    expect(html).not.toContain('เริ่มในบิลรอบหน้า')
    noneGone(html)
  })

  it('a closed plan says "ปิดยอดแล้ว"', () => {
    const { html } = sheet(card(25), [], day(5, 0, 2027))
    const closed = cardView(card(25), [{ ...plan, paid_months: 10 }], [], [], day(5, 0, 2027))
    const closedHtml = renderToStaticMarkup(<InstallmentSheet card={closed} item={closed.installments[0]} />)
    expect(closedHtml).toContain('ปิดยอดแล้ว')
    expect(html).not.toContain('ปิดยอดแล้ว')
  })

  it('JJ-56: a plan added after the statement date waits for the next bill', () => {
    const late: Installment = { ...plan, paid_months: 0, paid_as_of: null, created_at: day(15).toISOString() }
    const v = cardView(card(3), [late], [], [], day(20))
    const html = renderToStaticMarkup(<InstallmentSheet card={v} item={v.installments[0]} />)
    expect(html).toContain('เริ่มในบิลรอบหน้า')
    expect(html).toContain('งวดแรกจะอยู่ในบิลวันที่ 3 ม.ค. 70')
    noneGone(html)
    // After the 3 Jan cut it is on the bill.
    const jan = cardView(card(3), [late], [], [], day(4, 0, 2027))
    expect(jan.installments[0]).toMatchObject({ paid: 1, billedThisCycle: true })
    expect(renderToStaticMarkup(<InstallmentSheet card={jan} item={jan.installments[0]} />)).toContain('งวดนี้เข้าบิลแล้ว')
  })

  it('"จ่ายแล้ว (งวด)" edit: the form\'s paid_months shows exactly the typed value, then moves on at the next statement', () => {
    const today = day(5, 0, 2027)
    const item = cardView(card(25), [plan], [], [], today).installments[0]
    for (const typed of [0, 1, 3, 7, 10]) {
      // As InstallmentForm saves it.
      const paid_months = Math.max(0, typed - billedSince(item, 25, today) - item.closePeriods)
      const edited = { ...plan, paid_months }
      expect(cardView(card(25), [edited], [], [], today).installments[0].paid).toBe(Math.max(typed, billedSince(item, 25, today)))
      expect(cardView(card(25), [edited], [], [], day(26, 0, 2027)).installments[0].paid).toBe(Math.min(10, Math.max(typed, 1) + 1))
    }
  })
})
