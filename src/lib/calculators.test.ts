import { describe, expect, it } from 'vitest'
import type { CreditCard, Installment, PayType, Transaction } from '../types/database'
import { allocatePayment, cardView, cashSummary, debtParts, initialFromUsed, lastDate, limitPools, limitUse, monthSummary, nextDate, payoffOrder } from './calculators'

const today = new Date(2026, 11, 20, 12)
const nextMonth = new Date(2027, 0, 5, 12)

const card = (over: Partial<CreditCard> = {}): CreditCard => ({
  id: 'ktc', user_id: 'u', bank_name: 'KTC', card_name: 'KTC Platinum', last_four_digits: '8812', card_color: '#3730A3',
  credit_limit: 80000, initial_balance: 6000, interest_rate: 16, statement_day: 3, due_day: 23, is_pinned: true, sort_order: 0, limit_group: null, created_at: '', ...over,
})
const iphone: Installment = {
  id: 'i1', user_id: 'u', card_id: 'ktc', item_name: 'iPhone', total_amount: 35000, monthly_amount: 3500, total_months: 10, paid_months: 4, created_at: '',
}
let seq = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++seq}`, user_id: 'u', tx_date: today.toISOString(), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'x', amount: 100,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, is_edited: false, metadata: {}, created_at: '', ...over,
})
const charge = (amount: number) => tx({ amount, payment_method: 'CREDIT_CARD', card_id: 'ktc' })
const view = (list: Transaction[], now = today, inst = [iphone]) => cardView(card(), inst, [], list, now)
const pay = (list: Transaction[], amount: number, type: PayType = 'custom') =>
  tx({ type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', amount, card_id: 'ktc', metadata: { payment: allocatePayment(view(list), amount, type) } })

describe('cardView', () => {
  it('adds charges and this month of installments to the bill', () => {
    const v = view([charge(699)])
    expect(v).toMatchObject({ normal: 6699, chatAdded: 699, remaining: 10199, owed: 27699, dueIn: 3, minimumDue: 4036 })
  })

  it('full payment clears the bill and advances the installment; deleting it undoes both', () => {
    const p = pay([], 9500, 'full')
    const v = view([p])
    expect(v).toMatchObject({ normal: 0, remaining: 0, minimumDue: 0, fullyPaid: true, statement: 9500, owed: 17500 })
    expect(v.installments[0]).toMatchObject({ paid: 5, paidThisMonth: true })
    expect(view([])).toMatchObject({ normal: 6000, remaining: 9500, fullyPaid: false })
  })

  it('minimum payment leaves the rest owed and no further minimum', () => {
    const min = view([]).minimumDue
    expect(min).toBe(4000)
    expect(view([pay([], min, 'min')])).toMatchObject({ remaining: 5500, normal: 5500, minimumDue: 0, fullyPaid: false })
  })

  it('part-payments smaller than an installment still add up', () => {
    const only = (list: Transaction[]) => cardView(card({ initial_balance: 0 }), [iphone], [], list, today)
    const step = (list: Transaction[], amount: number) => [
      ...list,
      tx({ type: 'CARD_BILL_PAYMENT', amount, card_id: 'ktc', metadata: { payment: allocatePayment(only(list), amount, 'custom') } }),
    ]
    const first = step([], 1000)
    expect(only(first)).toMatchObject({ remaining: 2500, normal: 0, statement: 3500 })
    const second = only(step(first, 2500))
    expect(second).toMatchObject({ remaining: 0, normalSigned: 0, fullyPaid: true })
    expect(second.installments[0].paid).toBe(5)
  })

  it('splits the bill into parts that add up, before and after paying', () => {
    const netflix = { ...charge(419), metadata: { subscription_id: 's1' } }
    const parts = { normal: 6100, subscriptions: 419, installments: 3500 }
    const list = [charge(100), netflix]
    expect(view(list)).toMatchObject({ statement: 10019, billParts: parts })
    for (const amount of [50, 4000, 10019]) {
      const v = view([...list, pay(list, amount)])
      expect(v).toMatchObject({ statement: 10019, billParts: parts, remaining: 10019 - amount })
    }
    const credit = cardView(card({ initial_balance: -300 }), [iphone], [], [netflix], today)
    expect(credit).toMatchObject({ remaining: 3619, billParts: { normal: 0, subscriptions: 119, installments: 3500 } })
  })

  it('starts a new cycle next month without resetting anything', () => {
    const v = view([pay([], 9500, 'full')], nextMonth)
    expect(v).toMatchObject({ remaining: 3500, paidThisMonth: 0, fullyPaid: false })
    expect(v.installments[0]).toMatchObject({ paid: 5, paidThisMonth: false })
  })

  it('closing an installment early does not touch normal spending, even if the bank charged less', () => {
    const close = tx({
      type: 'CARD_BILL_PAYMENT', amount: 20000, card_id: 'ktc',
      metadata: { payment: { pay_type: 'installment_close', installment_amount: 21000, installments: [{ id: 'i1', periods: 6 }] } },
    })
    const v = view([close])
    expect(v).toMatchObject({ normal: 6000, remaining: 6000, owed: 6000 })
    expect(v.installments[0].closed).toBe(true)
  })

  it('editing a payment down puts the difference back on the bill', () => {
    const p = { ...pay([], 9500, 'full'), amount: 9000 }
    expect(view([p]).remaining).toBe(500)
  })
})

describe('cash and month', () => {
  it('bill payments leave cash but are not counted as spending again', () => {
    const list = [tx({ type: 'INCOME', category: 'รายรับ', amount: 36000 }), tx({ amount: 1000 }), charge(500)]
    const before = cashSummary(list, [view(list)], today)
    expect(before).toMatchObject({ cashLeft: 35000, afterCards: 25000 })
    const paid = [...list, pay(list, 10000, 'full')]
    expect(cashSummary(paid, [view(paid)], today)).toMatchObject({ cashLeft: 25000, afterCards: 25000 })
    expect(monthSummary(paid, 2026, 11, today)).toMatchObject({ income: 36000, expense: 1500, net: 34500, cardPaid: 10000, dailyAverage: 75 })
  })
  it('leaves loan payments out of expense, days, categories and net, and counts them in loanPaid (JJ-53)', () => {
    const loanRow = (amount: number, day: number) =>
      tx({ category: 'ผ่อนสินเชื่อ', amount, tx_date: new Date(2026, 11, day, 9).toISOString(), metadata: { loan_id: 'l' } })
    const list = [tx({ type: 'INCOME', category: 'รายรับ', amount: 30000 }), tx({ amount: 1000.25 }), charge(500), loanRow(6200, 20), loanRow(0.1, 5)]
    const s = monthSummary(list, 2026, 11, today)
    expect(s).toMatchObject({ income: 30000, expense: 1500.25, net: 28499.75, loanPaid: 6200.1, loanPaidCount: 2, count: 5 })
    expect(s.categories.map((c) => c.category)).toEqual(['อาหาร'])
    expect(s.categories.reduce((n, c) => n + c.percent, 0)).toBeCloseTo(100)
    expect(s.days[19].expense).toBe(1500.25)
    expect(s.days[4]).toMatchObject({ expense: 0, heat: 0 })
    expect(s.days[4].transactions).toHaveLength(1)
    expect(s.dailyAverage).toBeCloseTo(1500.25 / 20)
  })
  it('cashSummary still takes a cash loan payment off cash left (unchanged by JJ-53)', () => {
    const loanRow = tx({ category: 'ผ่อนสินเชื่อ', amount: 6200, metadata: { loan_id: 'l' } })
    const list = [tx({ type: 'INCOME', category: 'รายรับ', amount: 30000 }), tx({ amount: 1000 }), loanRow]
    expect(cashSummary(list, [], today)).toMatchObject({ income: 30000, cashLeft: 22800, afterCards: 22800 })
  })
  it('day sheet "จ่ายวันนี้": a day with only a loan payment shows ฿0 but lists the row; heat ignores it', () => {
    const loanRow = tx({ category: 'ผ่อนสินเชื่อ', amount: 6200, tx_date: new Date(2026, 11, 10, 9).toISOString(), metadata: { loan_id: 'l' } })
    const billPay = tx({ type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', amount: 3000, tx_date: new Date(2026, 11, 11, 9).toISOString(), card_id: 'ktc' })
    const small = tx({ amount: 100, tx_date: new Date(2026, 11, 12, 9).toISOString() })
    const { days, net, income } = monthSummary([loanRow, billPay, small, tx({ type: 'INCOME', category: 'รายรับ', amount: 500 })], 2026, 11, today)
    expect(days[9]).toMatchObject({ expense: 0, heat: 0 })
    expect(days[9].transactions).toEqual([loanRow])
    expect(days[10]).toMatchObject({ expense: 0, heat: 0 })
    expect(days[11]).toMatchObject({ expense: 100, heat: 4 })
    expect({ income, net }).toEqual({ income: 500, net: 400 })
  })
  it('loan payments on 31 Dec and 1 Jan fall in their own month', () => {
    const dec31 = tx({ amount: 6200, tx_date: new Date(2026, 11, 31, 23, 30).toISOString(), metadata: { loan_id: 'l' } })
    const jan1 = tx({ amount: 6200.5, tx_date: new Date(2027, 0, 1, 0, 10).toISOString(), metadata: { loan_id: 'l' } })
    expect(monthSummary([dec31, jan1], 2026, 11, nextMonth)).toMatchObject({ loanPaid: 6200, loanPaidCount: 1, expense: 0 })
    expect(monthSummary([dec31, jan1], 2027, 0, nextMonth)).toMatchObject({ loanPaid: 6200.5, loanPaidCount: 1, expense: 0 })
  })
  it('a loan payment in another month is not counted', () => {
    const other = tx({ amount: 6200, tx_date: new Date(2026, 10, 28, 9).toISOString(), metadata: { loan_id: 'l' } })
    expect(monthSummary([other], 2026, 11, today)).toMatchObject({ loanPaid: 0, loanPaidCount: 0, count: 0 })
  })
  it('marks future days and heat', () => {
    const { days } = monthSummary([tx({ amount: 400 })], 2026, 11, today)
    expect(days[19]).toMatchObject({ isToday: true, heat: 4, isFuture: false })
    expect(days[20].isFuture).toBe(true)
  })
})

it('orders payoff by strategy', () => {
  const a = cardView(card({ id: 'a', interest_rate: 16, initial_balance: 9000 }), [], [], [], today)
  const b = cardView(card({ id: 'b', interest_rate: 13, initial_balance: 1000 }), [], [], [], today)
  const none = cardView(card({ id: 'c', initial_balance: 0 }), [], [], [], today)
  expect(payoffOrder([b, none, a], [], 'AVALANCHE').map((c) => c.id)).toEqual(['a', 'b'])
  expect(payoffOrder([a, none, b], [], 'SNOWBALL').map((c) => c.id)).toEqual(['b', 'a'])
})

it('clamps day 31 and rolls over the year', () => {
  expect(nextDate(31, new Date(2027, 1, 10))).toEqual(new Date(2027, 1, 28))
  expect(nextDate(5, today)).toEqual(new Date(2027, 0, 5))
  expect(lastDate(31, new Date(2027, 2, 10))).toEqual(new Date(2027, 1, 28))
})

describe('limitUse', () => {
  it('splits the limit into normal spending, installments left and what is free', () => {
    const v = view([charge(699)])
    expect(limitUse(v)).toMatchObject({ limit: 80000, shared: false, normal: 6699, installments: 21000, others: 0, free: 52301 })
    const u = limitUse(v)
    expect(u.normal + u.installments + u.others + u.free).toBe(u.limit)
  })

  it('counts what the other cards of a shared limit use', () => {
    const a = cardView(card({ id: 'a', limit_group: 'g' }), [], [], [], today)
    const b = cardView(card({ id: 'b', limit_group: 'g', initial_balance: 2000 }), [{ ...iphone, card_id: 'b' }], [], [], today)
    const pool = limitPools([a, b]).get('g')
    expect(limitUse(a, pool)).toMatchObject({ shared: true, normal: 6000, installments: 0, others: 23000, free: 51000 })
  })

  it('keeps the bar within 100% and shows how far over the limit it is', () => {
    const u = limitUse(cardView(card({ credit_limit: 20000 }), [iphone], [], [], today))
    expect(u.free).toBe(-7000)
    expect(u.bar.normal + u.bar.installments + u.bar.others).toBeCloseTo(100)
  })
})

describe('debtParts', () => {
  it('adds up card spending, installments left and loans', () => {
    expect(debtParts([view([])], [100000, 5000])).toEqual({ normal: 6000, installments: 21000, loans: 105000, total: 132000 })
  })
})

describe('initialFromUsed', () => {
  it('takes the installments left out of the amount a bank app shows as used', () => {
    const v = view([charge(699)])
    // The bank shows 6,699 of spending plus 21,000 of installments left.
    expect(initialFromUsed(27699, v)).toBe(6000)
    expect(initialFromUsed(30000, v)).toBe(8301)
    expect(initialFromUsed(5000)).toBe(5000)
  })
})
