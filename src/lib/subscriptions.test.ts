import { describe, expect, it } from 'vitest'
import type { Subscription, Transaction } from '../types/database'
import { dateInput } from './format'
import { billingDate, dueCharges, earliestMonth, editedBilling, incomeToCome, monthIndex, monthlyCost, nextBilling, recurringCandidate, startBilling, yearlyCost } from './subscriptions'

const now = new Date(2026, 11, 20, 9)
const cards = [{ id: 'ktc', card_name: 'KTC Platinum' }]
const sub = (over: Partial<Subscription> = {}): Subscription => ({
  id: '3f0c1a52-7b1e-4c55-9a44-0123456789ab', user_id: 'u', kind: 'out', card_id: 'ktc', account_id: null, service_name: 'Netflix Premium', monthly_amount: 419,
  billing_day: 5, cycle_months: 1, anchor_month: null, auto_record: true, is_active: true, billed_through: '2026-11-30', category: null, category_id: null, weekend_shift: false, skip_month: null, created_at: '', ...over,
})
const run = (s: Subscription, list: Transaction[] = [], at = now) => dueCharges([s], list, cards, [], at)
const saved = (over: Partial<Transaction>) => ({ ...run(sub()).charges[0], user_id: 'u', created_at: '', ...over }) as Transaction

describe('dueCharges', () => {
  it('records a card expense once the billing day arrives', () => {
    const { charges, billed } = run(sub())
    expect(charges).toHaveLength(1)
    expect(charges[0]).toMatchObject({ type: 'EXPENSE', amount: 419, payment_method: 'CREDIT_CARD', card_id: 'ktc', item_title: 'Netflix Premium' })
    expect(dateInput(new Date(charges[0].tx_date))).toBe('2026-12-05')
    expect(charges[0].id).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/)
    expect(billed[0].billed_through).toBe('2026-12-05')
  })
  it('waits before the day and charges on the day, never in the future', () => {
    expect(run(sub({ billing_day: 21 }))).toEqual({ charges: [], billed: [] })
    expect(run(sub({ billing_day: 20 })).charges[0].tx_date).toBe(now.toISOString())
  })
  it('charges a month once, even if the charge was deleted or the day was moved', () => {
    expect(run(sub({ billed_through: '2026-12-05' })).charges).toEqual([])
    expect(run(sub({ billed_through: '2026-12-05', billing_day: 20 })).charges).toEqual([])
  })
  it('catches up on missed months, across a year and short months', () => {
    const { charges, billed } = run(sub({ billing_day: 31 }), [], new Date(2027, 2, 1, 9))
    expect(charges.map((c) => dateInput(new Date(c.tx_date)))).toEqual(['2026-12-31', '2027-01-31', '2027-02-28'])
    expect(new Set(charges.map((c) => c.id)).size).toBe(3)
    expect(billed[0].billed_through).toBe('2027-02-28')
  })
  it('skips a month the user already recorded, or another device did', () => {
    for (const t of [saved({ id: 'x', item_title: 'netflix' }), saved({ id: 'x', item_title: 'netflix premium', amount: 450 }), saved({ item_title: 'renamed', amount: 1 })])
      expect(run(sub(), [t])).toMatchObject({ charges: [], billed: [{ billed_through: '2026-12-05' }] })
    expect(run(sub(), [saved({ id: 'x', item_title: 'กาแฟ' })]).charges).toHaveLength(1)
    expect(run(sub(), [saved({ id: 'x', card_id: null })]).charges).toHaveLength(1)
  })
  it('records one without a card as cash, and only matches cash expenses', () => {
    const cash = sub({ card_id: null })
    expect(run(cash).charges[0]).toMatchObject({ amount: 419, payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null })
    expect(run(cash, [saved({ id: 'x', payment_method: 'CASH_TRANSFER', card_id: null })]).charges).toEqual([])
    // A charge on a card that was deleted also has no card_id.
    expect(run(cash, [saved({ id: 'x', card_id: null })]).charges).toHaveLength(1)
    expect(run(sub({ card_id: 'gone' })).charges).toEqual([])
  })
  it('ignores paused ones and databases without the new column', () => {
    expect(run(sub({ is_active: false })).charges).toEqual([])
    expect(run(sub({ billed_through: undefined as unknown as string })).charges).toEqual([])
  })
})

it('a new subscription skips a day that has passed, and keeps today', () => {
  expect(run(sub({ billed_through: startBilling(5, now) })).charges).toEqual([])
  expect(run(sub({ billing_day: 20, billed_through: startBilling(20, now) })).charges).toHaveLength(1)
  expect(startBilling(25, now)).toBe('2026-11-30')
})

it('shows the next billing date', () => {
  expect(dateInput(nextBilling(sub({ billing_day: 25 }), now))).toBe('2026-12-25')
  expect(dateInput(nextBilling(sub({ billing_day: 20, billed_through: '2026-12-20' }), now))).toBe('2027-01-20')
})

describe('longer cycles', () => {
  const yearly = (over: Partial<Subscription> = {}) => sub({ cycle_months: 12, anchor_month: '2026-03-01', billed_through: '2026-03-05', ...over })
  const dates = (s: Subscription, at: Date) => run(s, [], at).charges.map((c) => dateInput(new Date(c.tx_date)))

  it('charges only in the months of the cycle', () => {
    expect(dates(yearly(), now)).toEqual([])
    expect(dates(yearly(), new Date(2027, 2, 5, 9))).toEqual(['2027-03-05'])
    expect(dates(yearly({ cycle_months: 3 }), now)).toEqual(['2026-06-05', '2026-09-05', '2026-12-05'])
    expect(dates(yearly({ anchor_month: '2027-03-01' }), new Date(2027, 1, 28))).toEqual([])
  })
  it('shows the next date, before and after the anchor', () => {
    const next = (over: Partial<Subscription>) => dateInput(nextBilling(yearly(over), now))
    expect(next({})).toBe('2027-03-05')
    expect(next({ cycle_months: 3, billed_through: '2026-12-05' })).toBe('2027-03-05')
    expect(next({ anchor_month: '2026-12-01', billing_day: 25 })).toBe('2026-12-25')
    expect(next({ anchor_month: '2028-01-01' })).toBe('2028-01-05')
  })
  it('never bills past months after the schedule is changed', () => {
    const before = yearly()
    const monthly = { billing_day: 5, cycle_months: 1, anchor_month: null }
    const edited = { ...before, ...monthly, billed_through: editedBilling(before, monthly, now) }
    expect(run(edited).charges).toEqual([])
    expect(dateInput(nextBilling(edited, now))).toBe('2027-01-05')
    expect(editedBilling(before, { ...before, billing_day: 9 }, now)).toBe('2026-03-05')
  })
  it('spreads the cost over the cycle', () => {
    const list = [yearly({ monthly_amount: 1500 }), sub({ monthly_amount: 100 })]
    expect([monthlyCost(list), yearlyCost(list)]).toEqual([225, 2700])
  })
  it('offers this month only while it can still be billed', () => {
    const month = monthIndex(now)
    expect([earliestMonth(25, now), earliestMonth(20, now), earliestMonth(5, now)]).toEqual([month, month, month + 1])
    expect(earliestMonth(25, now, sub({ billed_through: '2026-12-10' }))).toBe(month + 1)
  })
})

it('with auto_record off, marks the date as handled without an expense', () => {
  const off = run(sub({ auto_record: false }))
  expect(off).toEqual({ charges: [], billed: [{ id: sub().id, billed_through: '2026-12-05' }] })
  expect(run(sub(off.billed[0])).charges).toEqual([])
})

describe('recurring income', () => {
  const salary = (over: Partial<Subscription> = {}) =>
    sub({ kind: 'in', card_id: null, service_name: 'เงินเดือน', monthly_amount: 36000, billing_day: 25, weekend_shift: true, ...over })

  it('records income on its day, in its category, never on a card', () => {
    const { charges } = run(salary({ billing_day: 18, card_id: 'ktc', category_id: 'c1', category: 'รายรับ' }))
    expect(charges[0]).toMatchObject({ type: 'INCOME', payment_method: 'CASH_TRANSFER', card_id: null, category: 'รายรับ', category_id: 'c1', item_title: 'เงินเดือน' })
    expect(run(sub({ category: 'อาหาร' })).charges[0].category).toBe('อาหาร')
  })
  it('moves a weekend day to the Friday before, within the month', () => {
    // 27 Dec 2026 is a Sunday, 26 a Saturday; 1 Aug 2027 is a Sunday.
    expect(dateInput(billingDate({ billing_day: 27, weekend_shift: true }, 2026, 11))).toBe('2026-12-25')
    expect(dateInput(billingDate({ billing_day: 26, weekend_shift: true }, 2026, 11))).toBe('2026-12-25')
    expect(dateInput(billingDate({ billing_day: 27, weekend_shift: false }, 2026, 11))).toBe('2026-12-27')
    expect(dateInput(billingDate({ billing_day: 1, weekend_shift: true }, 2027, 7))).toBe('2027-08-01')
    // Recorded on the Friday, so a salary due on Sunday the 20th is already in on the 18th.
    expect(dateInput(new Date(run(salary({ billing_day: 20 })).charges[0].tx_date))).toBe('2026-12-18')
    expect(dateInput(nextBilling(salary({ billing_day: 27 }), now))).toBe('2026-12-25')
  })
  it('skips the month it was told to', () => {
    expect(run(sub({ skip_month: '2026-12-01' }))).toMatchObject({ charges: [], billed: [] })
    expect(dateInput(nextBilling(sub({ billing_day: 25, skip_month: '2026-12-01' }), now))).toBe('2027-01-25')
    const yearly = sub({ billing_day: 25, cycle_months: 12, anchor_month: '2026-12-01', skip_month: '2026-12-01' })
    expect(dateInput(nextBilling(yearly, now))).toBe('2027-12-25')
  })
  it('does not record it twice when the user typed it already', () => {
    const typed = { ...run(salary({ billing_day: 18 })).charges[0], id: 'x', item_title: 'เงินเดือนธันวา', user_id: 'u', created_at: '' } as Transaction
    expect(run(salary({ billing_day: 18 }), [typed]).charges).toEqual([])
  })
  it('counts income still to come this month, or the profile income without any', () => {
    expect(incomeToCome([salary()], 0, 0, now)).toBe(36000)
    expect(incomeToCome([salary({ billed_through: '2026-12-25' })], 0, 36000, now)).toBe(0)
    expect(incomeToCome([salary({ auto_record: false })], 50000, 0, now)).toBe(0)
    expect(incomeToCome([salary({ skip_month: '2026-12-01' })], 0, 0, now)).toBe(0)
    expect(incomeToCome([sub()], 30000, 10000, now)).toBe(20000)
    expect(incomeToCome([], 0, 10000, now)).toBe(0)
  })
})

describe('recurringCandidate', () => {
  const typed = (item_title: string, over: Partial<Transaction> = {}) => ({ ...saved({}), item_title, metadata: {}, ...over }) as Transaction
  it('offers items that come back monthly and are not set up yet', () => {
    expect(recurringCandidate([typed('ข้าว'), typed('ค่าโทรศัพท์')], [])?.item_title).toBe('ค่าโทรศัพท์')
    expect(recurringCandidate([typed('Netflix')], [sub({ service_name: 'Netflix Premium' })])).toBeUndefined()
    expect(recurringCandidate([typed('Netflix', { metadata: { subscription_id: 'x' } })], [])).toBeUndefined()
    expect(recurringCandidate([typed('ข้าว 40')], [])).toBeUndefined()
  })
})
