import { describe, expect, it } from 'vitest'
import type { CreditCard, Loan, Transaction } from '../types/database'
import { cardView, limitPools, monthSummary, round2 } from './calculators'
import { isLoanPayment, loanBaseFor, loanView } from './loans'

const today = new Date(2026, 11, 20, 12)
const loan = (over: Partial<Loan> = {}): Loan => ({
  id: 'l1', user_id: 'u', type: 'home', name: 'ผ่อนคอนโด', lender: 'ธอส.', base_balance: 1_250_000, monthly_amount: 8900, due_day: 5,
  interest_rate: 3.5, total_months: 300, paid_months: 48, sort_order: 1, created_at: '', ...over,
})
const extra = (amount: number, date: Date): Transaction => ({ ...pay(amount, date), metadata: { loan_id: 'l1', loan_extra: true } })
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
    expect(m).toMatchObject({ expense: 0, loanPaid: 8900, categories: [] })
    expect(m.days[today.getDate() - 1]).toMatchObject({ expense: 0, heat: 0 })
    expect(m.days[today.getDate() - 1].transactions).toEqual([t])
  })
})

// JJ-142: a regular payment of any amount is one period and pays the month's interest once;
// an extra payment (โปะ) is no period and goes to principal in full.
describe('loanView, regular and extra payments (JJ-142)', () => {
  // ฿120,000 at 6%: ฿600 interest a month, ฿2,000 a period.
  const small = (over: Partial<Loan> = {}) => loan({ type: 'personal', base_balance: 120000, monthly_amount: 2000, interest_rate: 6, total_months: 72, paid_months: 10, ...over })

  it('counts an over-paid regular payment as one period, the rest off principal', () => {
    const v = loanView(small(), [pay(5200, new Date(2026, 11, 5))], today)
    expect(v).toMatchObject({ paid: 11, left: 61, balance: 115400, due: 0, extraTxs: [] })
  })

  it('takes an extra payment off principal in full, with interest, and keeps the period', () => {
    const regular = pay(2000, new Date(2026, 11, 5))
    const more = extra(3000, new Date(2026, 11, 10))
    const v = loanView(small(), [regular, more], today)
    // 120,000 − (2,000 − 600) = 118,600; then − 3,000.
    expect(v).toMatchObject({ paid: 11, left: 61, balance: 115600, due: 0 })
    expect(v.paidTx?.id).toBe(regular.id)
    expect(v.extraTxs.map((t) => t.id)).toEqual([more.id])
    expect(v.endMonth).toEqual(loanView(small(), [regular], today).endMonth)
  })

  it('takes an extra payment off a loan with no rate, and still asks for this period', () => {
    const v = loanView(small({ interest_rate: null }), [extra(3000, new Date(2026, 11, 2))], today)
    expect(v).toMatchObject({ paid: 10, left: 62, balance: 117000, paidTx: null, due: 2000, payoff: 117000 })
  })

  it('takes a car loan\'s payments whole, extra or not', () => {
    const car = loan({ type: 'car', base_balance: 186000, monthly_amount: 6200, interest_rate: 2.79, total_months: 48, paid_months: 18 })
    const v = loanView(car, [pay(6200, new Date(2026, 11, 3)), extra(10000, new Date(2026, 11, 4))], today)
    expect(v).toMatchObject({ paid: 19, left: 29, balance: 169800, payoff: 169800 })
  })

  it('pays off to exactly 0 with this month\'s interest, and caps the period at that', () => {
    expect(loanView(small(), [], today).payoff).toBe(120600)
    const done = loanView(small(), [pay(120600, today)], today)
    expect(done).toMatchObject({ balance: 0, closed: true, due: 0, paid: 11 })
    expect(done.paidTx).not.toBeNull()
    expect(loanView(small({ base_balance: 1000 }), [], today)).toMatchObject({ payoff: 1005, due: 1005 })
  })

  it('pays off with an extra payment of the balance after the period', () => {
    const regular = pay(2000, new Date(2026, 11, 5))
    expect(loanView(small(), [regular], today).payoff).toBe(119193)
    const v = loanView(small(), [regular, extra(118600, today)], today)
    expect(v).toMatchObject({ balance: 0, closed: true, paid: 11 })
    expect(v.extraTxs).toHaveLength(1)
  })

  it('never goes below 0 when more than the pay-off is paid', () => {
    expect(loanView(small(), [pay(200000, today)], today).balance).toBe(0)
    expect(loanView(small(), [pay(2000, new Date(2026, 11, 5)), extra(200000, today)], today).balance).toBe(0)
  })

  it('is back as it was when the extra payment is deleted', () => {
    const regular = pay(2000, new Date(2026, 11, 5))
    const before = loanView(small(), [regular], today)
    const after = loanView(small(), [regular, extra(3000, today)].filter((t) => !t.metadata.loan_extra), today)
    expect(after).toEqual(before)
  })

  it('leaves old rows without the flag as before: each a period, each paying interest', () => {
    const v = loanView(small(), [pay(2000, new Date(2026, 11, 5)), pay(2000, new Date(2026, 11, 10))], today)
    // 118,600, then 118,600 × 0.5% = 593 interest: 1,407 principal.
    expect(v).toMatchObject({ paid: 12, balance: 117193 })
  })
})

describe('loanBaseFor with extra payments (JJ-142)', () => {
  it('does not count extra payments as periods', () => {
    const l = loan({ interest_rate: null, base_balance: 10000, paid_months: 2 })
    const t = [pay(1000, new Date(2026, 10, 5)), pay(1000, today), extra(2000, today)]
    const base = loanBaseFor(5000, 6, l, t)
    expect(base).toEqual({ base_balance: 9000, paid_months: 4 })
    const v = loanView({ ...l, ...base }, t, today)
    expect([v.balance, v.paid]).toEqual([5000, 6])
  })

  it('shows exactly the balance typed on a loan with interest', () => {
    const l = loan({ type: 'personal', base_balance: 120000, monthly_amount: 2000, interest_rate: 6, total_months: 72, paid_months: 10 })
    const t = [pay(2000, new Date(2026, 9, 5)), pay(2000, new Date(2026, 10, 5)), extra(5000, new Date(2026, 10, 20)), pay(2000, today)]
    for (const typed of [100000, 87654.32, 3000]) {
      const v = loanView({ ...l, ...loanBaseFor(typed, 20, l, t) }, t, today)
      expect([v.balance, v.paid]).toEqual([typed, 20])
    }
  })

  it('shows the balance typed after many payments at a high rate', () => {
    const l = loan({ type: 'personal', base_balance: 200000, monthly_amount: 5000, interest_rate: 18, total_months: 60, paid_months: 0 })
    const t = Array.from({ length: 12 }, (_, m) => pay(5000, new Date(2025, 11 + m, 5)))
    for (const typed of [100000, 170918, 250000, 0]) {
      const v = loanView({ ...l, ...loanBaseFor(typed, 12, l, t) }, t, today)
      expect(v.balance).toBe(typed)
    }
    // Rounded interest skips some balances: a few satang off at most here (PO accepted, JJ-142).
    let worst = 0
    for (let typed = 150000; typed < 150100; typed += 0.37) {
      const v = loanView({ ...l, ...loanBaseFor(round2(typed), 12, l, t) }, t, today)
      worst = Math.max(worst, Math.abs(v.balance - round2(typed)))
    }
    expect(worst).toBeLessThanOrEqual(0.1)
    // Typing the shown balance again keeps it: the drift doesn't build up.
    const first = loanView({ ...l, ...loanBaseFor(150004.81, 12, l, t) }, t, today).balance
    expect(loanView({ ...l, ...loanBaseFor(first, 12, l, t) }, t, today).balance).toBe(first)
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
