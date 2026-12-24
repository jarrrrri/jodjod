import { describe, it, expect } from 'vitest'
import { dueCharges, subscriptionWallet, subscriptionPayment, recurringMoving } from './subscriptions'
import type { Account, Subscription, Transaction } from '../types/database'

const wallet = (over: Partial<Account>): Account => ({
  id: 'w',
  user_id: 'u',
  kind: 'bank',
  type: 'ออมทรัพย์',
  name: 'Fake Wallet',
  institution: null,
  base_amount: 0,
  value_updated_at: null,
  sort_order: 0,
  color: 0,
  show_in_chat: true,
  is_default: false,
  archived_at: null,
  created_at: '',
  ...over,
})

const main = wallet({ id: 'main', is_default: true })
const ewallet = wallet({ id: 'ew', kind: 'ewallet', sort_order: 1 })
const savings = wallet({ id: 'sv', kind: 'save', show_in_chat: false, sort_order: 2 })
const gone = wallet({ id: 'gone', archived_at: '2026-12-01T00:00:00Z' })
const accounts = [main, ewallet, savings, gone]

const sub = (over: Partial<Subscription>): Subscription => ({
  id: '3f0c1a52-7b1e-4c55-9a44-0123456789ab',
  user_id: 'u',
  kind: 'out',
  card_id: null,
  account_id: null,
  service_name: 'Fake Tube',
  monthly_amount: 179,
  billing_day: 5,
  cycle_months: 1,
  anchor_month: null,
  auto_record: true,
  is_active: true,
  billed_through: '2026-11-30',
  category: null,
  category_id: null,
  weekend_shift: false,
  skip_month: null,
  created_at: '',
  ...over,
})

const now = new Date(2026, 11, 20, 9) // 2026-12-20
const cards = [{ id: 'ktc', card_name: 'Fake Card' }]

describe('subscriptionWallet', () => {
  it('returns the correct wallet based on account_id and kind', () => {
    expect(subscriptionWallet({ kind: 'out', card_id: null, account_id: 'ew' }, accounts)).toBe(ewallet)
    expect(subscriptionWallet({ kind: 'out', card_id: null, account_id: null }, accounts)).toBe(main)
    expect(subscriptionWallet({ kind: 'out', card_id: null, account_id: 'gone' }, accounts)).toBe(main)
    expect(subscriptionWallet({ kind: 'out', card_id: null, account_id: 'unknown' }, accounts)).toBe(main)
    expect(subscriptionWallet({ kind: 'out', card_id: 'ktc', account_id: null }, accounts)).toBeUndefined()
    expect(subscriptionWallet({ kind: 'in', card_id: null, account_id: 'sv' }, accounts)).toBe(savings)
    expect(subscriptionWallet({ kind: 'out', card_id: null, account_id: 'ew' }, [])).toBeUndefined()
  })
})

describe('dueCharges', () => {
  it('creates charges for out and in subscriptions with correct fields', () => {
    const subs = [
      sub({ id: '10000000-0000-4000-8000-000000000001', kind: 'out', account_id: 'ew' }),
      sub({ id: '20000000-0000-4000-8000-000000000002', kind: 'in', service_name: 'Fake Salary', account_id: 'sv', monthly_amount: 30000 }),
      sub({ id: '30000000-0000-4000-8000-000000000003', kind: 'out', service_name: 'Fake Phone', account_id: null }),
      sub({ id: '40000000-0000-4000-8000-000000000004', kind: 'out', service_name: 'Fake Gym', account_id: 'gone' }),
      sub({ id: '50000000-0000-4000-8000-000000000005', kind: 'out', service_name: 'Fake Music', card_id: 'ktc' }),
    ]
    const { charges } = dueCharges(subs, [], cards, accounts, now)

    // out on ewallet
    const outEwallet = charges.find((c) => c.account_id === 'ew')
    expect(outEwallet).toBeDefined()
    expect(outEwallet?.type).toBe('EXPENSE')
    expect(outEwallet?.payment_method).toBe('CASH_TRANSFER')
    expect(outEwallet?.card_id).toBeNull()
    expect(outEwallet?.amount).toBe(179)

    // in on savings
    const inSavings = charges.find((c) => c.account_id === 'sv')
    expect(inSavings).toBeDefined()
    expect(inSavings?.type).toBe('INCOME')
    expect(inSavings?.payment_method).toBe('CASH_TRANSFER')
    expect(inSavings?.card_id).toBeNull()
    expect(inSavings?.amount).toBe(30000)

    // null account_id
    expect(charges).toHaveLength(5)
    const nullAcc = charges.find((c) => c.item_title === 'Fake Phone')
    expect(nullAcc?.account_id).toBeNull()
    expect(nullAcc).toBeDefined()
    expect(nullAcc?.type).toBe('EXPENSE')
    expect(nullAcc?.amount).toBe(179)

    // gone (archived) becomes null account_id
    const goneAcc = charges.find((c) => c.item_title === 'Fake Gym')
    expect(goneAcc?.account_id).toBeNull()

    // card item
    const cardCharge = charges.find((c) => c.card_id === 'ktc')
    expect(cardCharge).toBeDefined()
    expect(cardCharge?.account_id).toBeNull()
    expect(cardCharge?.type).toBe('EXPENSE')
    expect(cardCharge?.amount).toBe(179)

    // every charge has account_id key
    charges.forEach((c) => {
      expect('account_id' in c).toBe(true)
    })
  })

  it('creates multiple charges for catch‑up periods', () => {
    const subs = [sub({ account_id: 'ew', billed_through: '2026-10-31' })]
    const { charges } = dueCharges(subs, [], cards, accounts, now)
    const ewCharges = charges.filter((c) => c.account_id === 'ew')
    expect(ewCharges).toHaveLength(2)
    ewCharges.forEach((c) => expect(c.account_id).toBe('ew'))
  })

  it('does not create a charge when a matching transaction already exists', () => {
    const transactions: Transaction[] = [
      {
        id: 't1',
        user_id: 'u',
        created_at: '',
        tx_date: new Date(2026, 11, 5, 12).toISOString(),
        type: 'EXPENSE',
        category: 'บิล',
        category_id: null,
        item_title: 'Fake Tube',
        amount: 179,
        payment_method: 'CASH_TRANSFER',
        card_id: null,
        card_name_snapshot: null,
        account_id: 'main',
        is_edited: false,
        metadata: {},
      },
    ]
    const subs = [sub({ account_id: 'ew' })]
    const { charges, billed } = dueCharges(subs, transactions, cards, accounts, now) as any
    expect(charges).toHaveLength(0)
    expect(billed).toHaveLength(1)
  })
})

describe('subscriptionPayment', () => {
  it('returns correct payment object for various scenarios', () => {
    expect(subscriptionPayment('out', 'ktc', 'ew', accounts)).toEqual({ card_id: 'ktc', account_id: null })
    expect(subscriptionPayment('out', null, 'ew', accounts)).toEqual({ card_id: null, account_id: 'ew' })
    expect(subscriptionPayment('out', null, null, accounts)).toEqual({ card_id: null, account_id: 'main' })
    expect(subscriptionPayment('out', null, 'gone', accounts)).toEqual({ card_id: null, account_id: 'main' })
    expect(subscriptionPayment('in', 'ktc', 'sv', accounts)).toEqual({ card_id: null, account_id: 'sv' })
    expect(subscriptionPayment('in', 'ktc', null, accounts)).toEqual({ card_id: null, account_id: 'main' })
    expect(subscriptionPayment('out', null, null, [])).toEqual({ card_id: null, account_id: null })
  })
})

describe('recurringMoving', () => {
  it('detects moving subscriptions when a wallet is removed', () => {
    const subs = [
      sub({ id: 'a', account_id: 'ew' }),
      sub({ id: 'b', kind: 'in', account_id: 'ew' }),
      sub({ id: 'c', account_id: 'ew', is_active: false }),
      sub({ id: 'd', card_id: 'ktc' }),
    ]
    expect(recurringMoving(subs, accounts, 'ew')).toEqual({ count: 2, target: main })
    expect(recurringMoving(subs, accounts, 'sv')).toBeUndefined()
  })

  it('chooses the next default wallet when the current default is removed', () => {
    const subs = [sub({ account_id: 'main' }), sub({ id: 'x', account_id: null })]
    expect(recurringMoving(subs, accounts, 'main')).toEqual({ count: 2, target: ewallet })
  })

  it('returns undefined when the last wallet would be removed', () => {
    const subs = [sub({ account_id: 'main' })]
    expect(recurringMoving(subs, [main], 'main')).toBeUndefined()
  })
})
