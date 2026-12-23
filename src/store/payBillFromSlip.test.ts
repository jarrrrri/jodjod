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

  // The slip row is dated on the slip, but allocated on today's card: a slip of the previous bill
  // (before the latest statement date) sees this cycle's payment and does not tick the previous period.
  it.fails('BUG: a back-dated slip of the previous bill ticks that bill\'s period, even if this bill is already paid', async () => {
    const today = day(28)
    await payBillFromSlip(viewToday(today), 1000, day(27), 'REF-FAKE-1') // pays the 25 Dec bill
    await payBillFromSlip(viewToday(today), 1000, day(20), 'REF-FAKE-0') // older slip: paid the 25 Nov bill
    expect(ticks()).toEqual([['i1'], ['i1']])
  })
})
