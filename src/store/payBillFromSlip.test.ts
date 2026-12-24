// JJ-58 QA: a bill payment read from a slip goes through allocatePayment too. All data is made up.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CreditCard, Installment, Transaction } from '../types/database'

vi.mock('../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../services/transactionService', () => ({ addTransactions: vi.fn(async () => {}) }))
vi.stubGlobal('window', globalThis)

const { payBillFromSlip, useData } = await import('./data')
const { cardView } = await import('../lib/calculators')
const { cycleView } = await import('../lib/billingCycle')

const day = (d: number, m = 11, y = 2026) => new Date(y, m, d, 12)
const card: CreditCard = {
  id: 'c', user_id: 'u', bank_name: 'Fake Bank', card_name: 'Fake Card', last_four_digits: '0000', card_color: '#000000',
  credit_limit: 80000, initial_balance: 0, interest_rate: 16, statement_day: 25, due_day: 10, is_pinned: false, sort_order: 0, limit_group: null, created_at: '',
}
const plan: Installment = {
  id: 'i1', user_id: 'u', card_id: 'c', item_name: 'Fake Phone', total_amount: 10000, monthly_amount: 1000, total_months: 10, paid_months: 2, created_at: '',
}
const rows = () => useData.getState().transactions
const start = (transactions: Transaction[] = []) =>
  useData.setState({ user: { id: 'u' } as never, status: 'ready', accounts: [], cards: [card], installments: [plan], subscriptions: [], loans: [], categories: [], transactions, profile: null })
/** What TransactionForm passes: the card as it is today. */
const viewToday = (today: Date) => cardView(card, [plan], [], rows(), today)
const ticks = () => rows().map((t) => t.metadata.payment?.installments.map((i) => i.id) ?? [])

beforeEach(() => start())

describe('payBillFromSlip (JJ-58)', () => {
  it('slip after the statement date ticks the bill\'s period once; a second slip of the same bill does not', async () => {
    const today = day(28)
    await payBillFromSlip(viewToday(today), 1000, day(27), 'REF-FAKE-1')
    await payBillFromSlip(viewToday(today), 1000, day(28), 'REF-FAKE-2')
    expect(ticks()).toEqual([['i1'], []])
    expect(rows().map((t) => t.metadata.slip?.ref)).toEqual(['REF-FAKE-1', 'REF-FAKE-2'])
    const v = cycleView(viewToday(today), rows(), today)
    expect(v).toMatchObject({ bill: 1000, due: 0 })
    expect(v.card.installments[0].paid).toBe(3)
  })

  // Allocated on the card as of the slip's date, so this cycle's payment does not block the older bill.
  it('a back-dated slip of the previous bill ticks that bill\'s period, even if this bill is already paid', async () => {
    const today = day(28)
    await payBillFromSlip(viewToday(today), 1000, day(27), 'REF-FAKE-1') // pays the 25 Dec bill
    await payBillFromSlip(viewToday(today), 1000, day(20), 'REF-FAKE-0') // older slip: paid the 25 Nov bill
    expect(ticks()).toEqual([['i1'], ['i1']])
  })

  it('labels a slip of exactly the bill\'s due "ตามยอด", even with spending after the statement', async () => {
    const charge = { id: 'ch', user_id: 'u', tx_date: day(27).toISOString(), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'x', amount: 500,
      payment_method: 'CREDIT_CARD', card_id: 'c', card_name_snapshot: null, account_id: null, is_edited: false, metadata: {}, created_at: '' } as Transaction
    start([charge])
    const today = day(28)
    expect(viewToday(today).remaining).toBe(1500)
    await payBillFromSlip(viewToday(today), 1000, today, 'REF-FAKE-3')
    const saved = rows().at(-1)!
    expect(saved.item_title).toContain('ตามยอด')
    expect(saved.metadata.payment).toMatchObject({ pay_type: 'full', installments: [{ id: 'i1', periods: 1 }] })
  })

  it('a slip dated on the statement day pays the bill shown that day: "ตามยอด", its period ticked once', async () => {
    await payBillFromSlip(viewToday(day(20)), 1000, day(20), 'REF-FAKE-4') // 25 Nov bill
    const today = day(25)
    expect(cycleView(viewToday(today), rows(), today)).toMatchObject({ bill: 1000, due: 1000 })
    await payBillFromSlip(viewToday(today), 1000, today, 'REF-FAKE-5')
    expect(rows().at(-1)!.metadata.payment).toMatchObject({ pay_type: 'full', installments: [{ id: 'i1', periods: 1 }] })
    expect(cycleView(viewToday(today), rows(), today).due).toBe(0)
  })
})

describe('payBillFromSlip after a statement import (JJ-75)', () => {
  // The 25 Dec statement printed period 3/10: the import set paid_months to 3.
  const reconciled = { ...plan, paid_months: 3, statement_ref: 'fake-key' }
  const imported = { id: 'imp', user_id: 'u', tx_date: day(20).toISOString(), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'x', amount: 100,
    payment_method: 'CREDIT_CARD', card_id: 'c', card_name_snapshot: null, account_id: null, is_edited: false, created_at: '',
    metadata: { statement: { fp: 'f', line: '0:1', at: '2026-12-26T00:00:00.000Z', period: '2026-12-25' } } } as Transaction
  const paidNow = (today: Date) => cardView(card, [reconciled], [], rows(), today).installments[0].paid
  beforeEach(() => useData.setState({ installments: [reconciled], transactions: [imported] }))

  it('a slip dated before the imported statement, logged after the import, leaves the plan as printed', async () => {
    const today = day(28)
    await payBillFromSlip(cardView(card, [reconciled], [], rows(), today), 2000, day(20), 'REF-FAKE-6')
    expect(rows().at(-1)!.metadata.payment).toMatchObject({ installment_amount: 0, installments: [] })
    expect(paidNow(today)).toBe(3)
  })

  it('a slip dated on the statement day still ticks the bill it pays', async () => {
    const today = day(28)
    await payBillFromSlip(cardView(card, [reconciled], [], rows(), today), 1100, day(25), 'REF-FAKE-7')
    expect(rows().at(-1)!.metadata.payment?.installments).toEqual([{ id: 'i1', periods: 1 }])
    expect(paidNow(today)).toBe(4)
  })
})
