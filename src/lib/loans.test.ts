import { describe, expect, it } from 'vitest'
import type { CreditCard, Loan, Transaction } from '../types/database'
import { cardView, limitPools, monthSummary } from './calculators'
import { isLoanPayment, loanBaseFor, loanView } from './loans'

const today = new Date(2026, 11, 20, 12)
const loan = (over: Partial<Loan> = {}): Loan => ({
  id: 'l1', user_id: 'u', type: 'home', name: 'ผ่อนคอนโด', lender: 'ธอส.', base_balance: 1_250_000, monthly_amount: 8900, due_day: 5,
  interest_rate: 3.5, total_months: 300, paid_months: 48, sort_order: 1, created_at: '', ...over,
})
const pay = (amount: number, date: Date, loanId = 'l1'): Transaction => ({
  id: crypto.randomUUID(), user_id: 'u', tx_date: date.toISOString(), type: 'EXPENSE', category: 'ผ่อนสินเชื่อ', category_id: null, item_title: 'ค่างวด',
  amount, payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, is_edited: false, metadata: { loan_id: loanId }, created_at: '',
})

describe('loanView', () => {
  it('shows what is owed before any payment', () => {
    const v = loanView(loan(), [], today)
    expect(v.balance).toBe(1_250_000)
    expect(v.paid).toBe(48)
    expect(v.left).toBe(252)
    expect(v.due).toBe(8900)
    expect(v.paidTx).toBeNull()
    expect(v.dueIn).toBe(-15)
    // 252 periods from December 2026, this one included: the last in November 2047.
    expect(v.endMonth).toEqual(new Date(2047, 10, 1))
  })

  it('takes the interest out of a payment before the principal', () => {
    const t = pay(8900, new Date(2026, 11, 5))
    const v = loanView(loan(), [t, pay(9999, today, 'other')], today)
    // 1,250,000 × 3.5% / 12 = 3,645.83 interest; 5,254.17 principal.
    expect(v.balance).toBe(1_244_745.83)
    expect(v.paid).toBe(49)
    expect(v.paidTx?.id).toBe(t.id)
    expect(v.due).toBe(0)
    expect(v.endMonth).toEqual(new Date(2047, 10, 1))
  })

  it('counts the whole payment of a car loan, and of a loan with no rate', () => {
    const t = [pay(6200, new Date(2026, 10, 28))]
    expect(loanView(loan({ type: 'car', base_balance: 186000, interest_rate: 2.79 }), t, today).balance).toBe(179800)
    expect(loanView(loan({ interest_rate: null, base_balance: 10000 }), t, today).balance).toBe(3800)
  })

  it('estimates the periods left without a total, and closes when paid off', () => {
    const v = loanView(loan({ total_months: null, base_balance: 20000, interest_rate: null, monthly_amount: 6000 }), [], today)
    expect(v.left).toBe(4)
    const done = loanView(loan({ total_months: null, base_balance: 6000, interest_rate: null, monthly_amount: 6000 }), [pay(6000, today)], today)
    expect(done.closed).toBe(true)
    expect(done.balance).toBe(0)
    expect(done.endMonth).toBeNull()
  })

  it('keeps app payments when the balance is typed in again', () => {
    const l = loan({ interest_rate: null, base_balance: 10000, paid_months: 2 })
    const t = [pay(1000, new Date(2026, 10, 5)), pay(1000, today)]
    const base = loanBaseFor(5000, 6, l, t)
    expect(base).toEqual({ base_balance: 7000, paid_months: 4 })
    const v = loanView({ ...l, ...base }, t, today)
    expect([v.balance, v.paid]).toEqual([5000, 6])
  })

  it('is paid debt in the monthly summary, not an expense (JJ-53)', () => {
    const t = pay(8900, today)
    expect(isLoanPayment(t)).toBe(true)
    const m = monthSummary([t], 2026, 11, today)
    expect(m).toMatchObject({ expense: 0, net: 0, loanPaid: 8900, loanPaidCount: 1, count: 1, categories: [] })
    expect(m.days[today.getDate() - 1]).toMatchObject({ expense: 0, heat: 0 })
    expect(m.days[today.getDate() - 1].transactions).toEqual([t])
  })
})

describe('limitPools', () => {
  const card = (id: string, limit: number, initial: number, group: string | null): CreditCard => ({
    id, user_id: 'u', bank_name: 'KTC', card_name: id, last_four_digits: '0000', card_color: '#000', credit_limit: limit, initial_balance: initial,
    interest_rate: 16, statement_day: 3, due_day: 23, is_pinned: false, sort_order: 0, limit_group: group, created_at: '',
  })
  const views = [card('a', 80000, 6000, 'g'), card('b', 80000, 2000, 'g'), card('c', 50000, 1000, null)].map((c) => cardView(c, [], [], [], today))

  it('adds up what cards sharing a limit owe, and keeps the others apart', () => {
    const pools = limitPools(views)
    expect(pools.size).toBe(2)
    expect(pools.get('g')).toMatchObject({ limit: 80000, owed: 8000 })
    expect(pools.get('g')?.cards.map((c) => c.id)).toEqual(['a', 'b'])
    expect(pools.get('c')).toMatchObject({ limit: 50000, owed: 1000 })
  })
})
