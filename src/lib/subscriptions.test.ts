import { describe, expect, it } from 'vitest'
import type { Subscription, Transaction } from '../types/database'
import { dateInput } from './format'
import { dueCharges, nextBilling, startBilling } from './subscriptions'

const now = new Date(2026, 11, 20, 9)
const cards = [{ id: 'ktc', card_name: 'KTC Platinum' }]
const sub = (over: Partial<Subscription> = {}): Subscription => ({
  id: '3f0c1a52-7b1e-4c55-9a44-0123456789ab', user_id: 'u', card_id: 'ktc', service_name: 'Netflix Premium', monthly_amount: 419,
  billing_day: 5, is_active: true, billed_through: '2026-11-30', created_at: '', ...over,
})
const run = (s: Subscription, list: Transaction[] = [], at = now) => dueCharges([s], list, cards, at)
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
