import { describe, expect, it } from 'vitest'
import type { CreditCard, Installment, PayType, Transaction } from '../types/database'
import { allocatePayment, cardView, cashSummary, lastDate, monthSummary, nextDate, payoffOrder } from './calculators'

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
  expect(payoffOrder([b, none, a], 'AVALANCHE').map((c) => c.id)).toEqual(['a', 'b'])
  expect(payoffOrder([a, none, b], 'SNOWBALL').map((c) => c.id)).toEqual(['b', 'a'])
})

it('clamps day 31 and rolls over the year', () => {
  expect(nextDate(31, new Date(2027, 1, 10))).toEqual(new Date(2027, 1, 28))
  expect(nextDate(5, today)).toEqual(new Date(2027, 0, 5))
  expect(lastDate(31, new Date(2027, 2, 10))).toEqual(new Date(2027, 1, 28))
})
