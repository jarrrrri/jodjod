import { describe, expect, it } from 'vitest'
import type { CreditCard, Installment, PayType, Transaction } from '../types/database'
import { allocatePayment, balanceAfter, firstPayment, installmentSchedule, periodAmount, cardView, cashSummary, debtParts, initialFromUsed, lastDate, monthSummary, nextDate, payoffOrder } from './calculators'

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
    expect(monthSummary(paid, 2026, 11, today)).toMatchObject({ income: 36000, expense: 1500, cardPaid: 10000 })
  })
  it('leaves loan payments out of expense, days and categories, and counts them in loanPaid (JJ-53)', () => {
    const loanRow = (amount: number, day: number) =>
      tx({ category: 'ผ่อนสินเชื่อ', amount, tx_date: new Date(2026, 11, day, 9).toISOString(), metadata: { loan_id: 'l' } })
    const list = [tx({ type: 'INCOME', category: 'รายรับ', amount: 30000 }), tx({ amount: 1000.25 }), charge(500), loanRow(6200, 20), loanRow(0.1, 5)]
    const s = monthSummary(list, 2026, 11, today)
    expect(s).toMatchObject({ income: 30000, expense: 1500.25, loanPaid: 6200.1 })
    expect(s.categories.map((c) => c.category)).toEqual(['อาหาร'])
    expect(s.categories.reduce((n, c) => n + c.percent, 0)).toBeCloseTo(100)
    expect(s.days[19].expense).toBe(1500.25)
    expect(s.days[4]).toMatchObject({ expense: 0, heat: 0 })
    expect(s.days[4].transactions).toHaveLength(1)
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
    const { days, income, expense } = monthSummary([loanRow, billPay, small, tx({ type: 'INCOME', category: 'รายรับ', amount: 500 })], 2026, 11, today)
    expect(days[9]).toMatchObject({ expense: 0, heat: 0 })
    expect(days[9].transactions).toEqual([loanRow])
    expect(days[10]).toMatchObject({ expense: 0, heat: 0 })
    expect(days[11]).toMatchObject({ expense: 100, heat: 4 })
    expect({ income, expense }).toEqual({ income: 500, expense: 100 })
  })
  it('loan payments on 31 Dec and 1 Jan fall in their own month', () => {
    const dec31 = tx({ amount: 6200, tx_date: new Date(2026, 11, 31, 23, 30).toISOString(), metadata: { loan_id: 'l' } })
    const jan1 = tx({ amount: 6200.5, tx_date: new Date(2027, 0, 1, 0, 10).toISOString(), metadata: { loan_id: 'l' } })
    expect(monthSummary([dec31, jan1], 2026, 11, nextMonth)).toMatchObject({ loanPaid: 6200, expense: 0 })
    expect(monthSummary([dec31, jan1], 2027, 0, nextMonth)).toMatchObject({ loanPaid: 6200.5, expense: 0 })
  })
  it('a loan payment in another month is not counted', () => {
    const other = tx({ amount: 6200, tx_date: new Date(2026, 10, 28, 9).toISOString(), metadata: { loan_id: 'l' } })
    expect(monthSummary([other], 2026, 11, today)).toMatchObject({ loanPaid: 0, expense: 0 })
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

describe('installment interest (JJ-01)', () => {
  const plan = (over: Partial<Installment>): Installment => ({ ...iphone, paid_months: 0, ...over })
  const sum = (rows: { principal: number }[]) => Math.round(rows.reduce((n, r) => n + r.principal, 0) * 100) / 100

  it('0%: principal ÷ periods, the last period settles the satang', () => {
    expect(firstPayment('zero', 1000, 3, null)).toBe(333.33)
    const rows = installmentSchedule(plan({ interest_type: 'zero', total_amount: 1000, monthly_amount: 333.33, total_months: 3 }))
    expect(rows.map((r) => r.payment)).toEqual([333.33, 333.33, 333.34])
    expect(rows.every((r) => r.interest === 0)).toBe(true)
    expect(rows.at(-1)!.balance).toBe(0)
  })

  it('old rows without an interest type work as 0% exactly as before', () => {
    const v = installmentSchedule(iphone)
    expect(v).toHaveLength(10)
    expect(v.every((r) => r.payment === 3500 && r.interest === 0)).toBe(true)
    expect(balanceAfter(iphone, 4)).toBe(21000)
    expect(periodAmount(iphone, 5)).toBe(3500)
    expect(periodAmount(iphone, 11)).toBe(0)
  })

  it('flat: 24,000 over 10 periods at 0.74% a month is 2,577.60 a period', () => {
    const inst = plan({ interest_type: 'flat', interest_rates: [{ from: 1, rate: 0.74 }], total_amount: 24000, total_months: 10, monthly_amount: 2577.6 })
    expect(firstPayment('flat', 24000, 10, [{ from: 1, rate: 0.74 }])).toBe(2577.6)
    const rows = installmentSchedule(inst)
    expect(rows.every((r) => r.payment === 2577.6 && r.interest === 177.6 && r.principal === 2400)).toBe(true)
    expect(rows.map((r) => r.balance).slice(0, 3)).toEqual([21600, 19200, 16800])
    expect(balanceAfter(inst, 0)).toBe(24000)
    expect(balanceAfter(inst, 10)).toBe(0)
  })

  it('flat without a rate uses the default 0.74%', () => {
    expect(firstPayment('flat', 24000, 10, null)).toBe(2577.6)
  })

  it('reducing: equal amortized payments, interest on the balance left', () => {
    const rows = installmentSchedule(plan({ interest_type: 'reducing', interest_rates: [{ from: 1, rate: 12 }], total_amount: 12000, total_months: 12 }))
    expect(rows[0]).toEqual({ period: 1, principal: 946.19, interest: 120, payment: 1066.19, balance: 11053.81 })
    expect(rows[1].interest).toBe(110.54)
    expect(rows.slice(0, 11).every((r) => r.payment === 1066.19)).toBe(true)
    expect(Math.abs(rows[11].payment - 1066.19)).toBeLessThan(0.05)
    expect(rows[11].balance).toBe(0)
    expect(sum(rows)).toBe(12000)
  })

  it('reducing without a rate uses the default 16% a year', () => {
    const a = installmentSchedule(plan({ interest_type: 'reducing', interest_rates: null, total_amount: 12000, total_months: 12 }))
    const b = installmentSchedule(plan({ interest_type: 'reducing', interest_rates: [{ from: 1, rate: 16 }], total_amount: 12000, total_months: 12 }))
    expect(a).toEqual(b)
    expect(a[0].interest).toBe(160)
  })

  it('reducing with rate ranges works the payment out again when the rate changes', () => {
    const inst = plan({ interest_type: 'reducing', interest_rates: [{ from: 1, rate: 0 }, { from: 4, rate: 12 }], total_amount: 12000, total_months: 6 })
    const rows = installmentSchedule(inst)
    expect(rows.slice(0, 3).map((r) => [r.payment, r.interest, r.balance])).toEqual([[2000, 0, 10000], [2000, 0, 8000], [2000, 0, 6000]])
    expect(rows[3]).toEqual({ period: 4, principal: 1980.13, interest: 60, payment: 2040.13, balance: 4019.87 })
    expect(rows[4]).toEqual({ period: 5, principal: 1999.93, interest: 40.2, payment: 2040.13, balance: 2019.94 })
    expect(rows[5]).toEqual({ period: 6, principal: 2019.94, interest: 20.2, payment: 2040.14, balance: 0 })
    expect(periodAmount(inst, 4)).toBe(2040.13)
    expect(balanceAfter(inst, 3)).toBe(6000)
  })

  it('reducing ranges given out of order are sorted by month', () => {
    const a = installmentSchedule(plan({ interest_type: 'reducing', interest_rates: [{ from: 4, rate: 12 }, { from: 1, rate: 0 }], total_amount: 12000, total_months: 6 }))
    expect(a[0].payment).toBe(2000)
    expect(a[3].interest).toBe(60)
  })

  it('manual: every period is the typed amount', () => {
    expect(firstPayment('manual', 0, 6, null, 1234.5)).toBe(1234.5)
    const rows = installmentSchedule(plan({ interest_type: 'manual', monthly_amount: 1234.5, total_amount: 7407, total_months: 6 }))
    expect(rows.every((r) => r.payment === 1234.5)).toBe(true)
    expect(rows.at(-1)!.balance).toBe(0)
  })

  it('the card uses the schedule: this month due, installments left and the bill payment split', () => {
    const flat = plan({ id: 'f1', interest_type: 'flat', interest_rates: [{ from: 1, rate: 0.74 }], total_amount: 24000, total_months: 10, monthly_amount: 2577.6, paid_months: 2 })
    const v = view([], today, [flat])
    expect(v.installments[0]).toMatchObject({ due: 2577.6, remaining: 19200 })
    expect(v).toMatchObject({ instRemain: 19200, installmentMonthly: 2577.6, remaining: 6000 + 2577.6 })
    expect(allocatePayment(v, 2577.6, 'custom')).toMatchObject({ installment_amount: 2577.6, installments: [{ id: 'f1', periods: 1 }] })
  })

  it('a rate-range plan bills the amount of the period it is on', () => {
    const tiered = plan({ id: 'r1', interest_type: 'reducing', interest_rates: [{ from: 1, rate: 0 }, { from: 4, rate: 12 }], total_amount: 12000, total_months: 6, monthly_amount: 2000, paid_months: 3 })
    const v = view([], today, [tiered])
    expect(v.installments[0]).toMatchObject({ due: 2040.13, remaining: 6000 })
    expect(allocatePayment(v, 2040.13, 'custom').installment_amount).toBe(2040.13)
  })
})
