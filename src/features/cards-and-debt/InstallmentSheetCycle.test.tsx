// JJ-58: the installment sheet and card detail say "งวดนี้จ่ายแล้ว" by billing cycle, not calendar month,
// and "ผ่อนเดือนนี้แล้ว" can't tick a second period in one cycle. Fake data only.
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

const { payInstallmentMonth, useData } = await import('../../store/data')
const { cardView } = await import('../../lib/calculators')
const { InstallmentSheet } = await import('./InstallmentSheets')

const day = (d: number, m = 11, y = 2026) => new Date(y, m, d, 12)
const card = (statement_day: number): CreditCard => ({
  id: 'c', user_id: 'u', bank_name: 'Fake Bank', card_name: 'Fake Card', last_four_digits: '0000', card_color: '#000000',
  credit_limit: 80000, initial_balance: 0, interest_rate: 16, statement_day, due_day: 10, is_pinned: false, sort_order: 0, limit_group: null, created_at: '',
})
const plan: Installment = {
  id: 'i1', user_id: 'u', card_id: 'c', item_name: 'Fake Phone', total_amount: 10000, monthly_amount: 1000, total_months: 10, paid_months: 2, created_at: '',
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

describe('installment sheet by billing cycle', () => {
  it('5 Jan, bill paid 28 Dec (statement day 25): period paid, no "ผ่อนเดือนนี้แล้ว" button', () => {
    const { v, html } = sheet(card(25), [payment(day(28), 'full')], day(5, 0, 2027))
    expect(v.installments[0]).toMatchObject({ paidThisMonth: false, paidThisCycle: true })
    expect(html).toContain('งวดนี้จ่ายแล้ว')
    expect(html).not.toContain('รอจ่ายงวดเดือนนี้')
    expect(html).not.toContain('ผ่อนเดือนนี้แล้ว')
    expect(html).toContain('รวมกับการชำระบิล')
  })

  it('20 Dec, previous bill paid 3 Dec (statement day 5): the new bill\'s period is still to pay', () => {
    const { v, html } = sheet(card(5), [payment(day(3), 'full')], day(20))
    expect(v.installments[0]).toMatchObject({ paidThisMonth: true, paidThisCycle: false })
    expect(html).toContain('รอจ่ายงวดเดือนนี้')
    expect(html).toContain('ผ่อนเดือนนี้แล้ว (งวดที่ 4)')
  })

  it('"ผ่อนเดือนนี้แล้ว" in the previous calendar month of the cycle can still be undone', () => {
    const { v, html } = sheet(card(25), [payment(day(27), 'installment', 'inst-1')], day(3, 0, 2027))
    expect(v.installments[0]).toMatchObject({ paidThisCycle: true, cycleUndoTxId: 'inst-1', undoTxId: null })
    expect(html).toContain('ยกเลิก')
  })

  it('payInstallmentMonth ticks once per cycle, even across the calendar month', async () => {
    useData.setState({ transactions: [payment(day(28), 'full')] })
    const v = cardView(card(25), [plan], [], useData.getState().transactions, day(5, 0, 2027))
    expect(await payInstallmentMonth(v, v.installments[0])).toBe(false)
    expect(useData.getState().transactions).toHaveLength(1)
    // A new cycle: allowed again.
    const next = cardView(card(25), [plan], [], useData.getState().transactions, day(26, 0, 2027))
    expect(await payInstallmentMonth(next, next.installments[0])).toBe(true)
    expect(useData.getState().transactions).toHaveLength(2)
  })
  it('JJ-56: a plan added after the statement date waits for the next bill; no "ผ่อนเดือนนี้แล้ว"', async () => {
    const late: Installment = { ...plan, paid_months: 0, created_at: day(15).toISOString() }
    const v = cardView(card(3), [late], [], [], day(20))
    const html = renderToStaticMarkup(<InstallmentSheet card={v} item={v.installments[0]} />)
    expect(html).toContain('เริ่มในบิลรอบหน้า')
    expect(html).toContain('งวดแรกจะอยู่ในบิลวันที่ 3 ม.ค. 70')
    expect(html).not.toContain('ผ่อนเดือนนี้แล้ว')
    expect(html).not.toContain('รอจ่ายงวดเดือนนี้')
    expect(await payInstallmentMonth(v, v.installments[0])).toBe(false)
    expect(useData.getState().transactions).toHaveLength(0)
    // After the 3 Jan cut it is on the bill.
    const jan = cardView(card(3), [late], [], [], day(4, 0, 2027))
    expect(renderToStaticMarkup(<InstallmentSheet card={jan} item={jan.installments[0]} />)).toContain('ผ่อนเดือนนี้แล้ว (งวดที่ 1)')
  })
})
