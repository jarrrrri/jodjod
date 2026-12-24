import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CreditCard, Goal, Loan, Transaction } from '../types/database'

// Nothing is loaded or saved anywhere; made-up cards and loans only.
vi.mock('../lib/supabase', () => ({ supabase: null, isDemo: true }))
const store = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) })
vi.stubGlobal('window', globalThis)

const { celebrateChange } = await import('./goalCelebrations')
const { milestonesCrossed, goalCelebration } = await import('../lib/goals')
type Data = import('./data').Data

const TODAY = new Date(2026, 11, 24, 10)
const card = (id: string, initial_balance: number): CreditCard => ({
  id, user_id: 'u', bank_name: 'KBANK', card_name: `บัตร ${id}`, last_four_digits: null, card_color: '#000', credit_limit: 100000,
  initial_balance, interest_rate: 16, statement_day: 30, due_day: 15, is_pinned: false, sort_order: 0, limit_group: null, created_at: '2026-01-01T00:00:00Z',
})
const loan = (id: string, base_balance: number): Loan => ({
  id, user_id: 'u', type: 'personal', name: `กู้ ${id}`, lender: null, base_balance, monthly_amount: 1000, due_day: 5, interest_rate: null,
  total_months: null, paid_months: 0, sort_order: 0, created_at: '2026-01-01T00:00:00Z',
})
const pay = (id: string, card_id: string, amount: number, metadata: Transaction['metadata'] = {}): Transaction => ({
  id, user_id: 'u', tx_date: new Date(2026, 11, 20, 12).toISOString(), type: 'CARD_BILL_PAYMENT', category: 'อื่นๆ', category_id: null,
  item_title: 'ชำระบัตร', amount, payment_method: 'CASH_TRANSFER', card_id, card_name_snapshot: null, is_edited: false, metadata, created_at: '',
})
const loanPay = (id: string, amount: number): Transaction => ({ ...pay(id, '', amount), type: 'EXPENSE', card_id: null, metadata: { loan_id: 'l' } })
const goal = (over: Partial<Goal> = {}): Goal => ({
  id: 'g1', user_id: 'u', kind: 'debt', name: null, target_amount: null, target_month: '2027-06-01', account_id: null, start_date: '2026-12-01',
  start_amount: 10000, start_items: [{ kind: 'card', id: 'a', balance: 2000 }, { kind: 'loan', id: 'l', balance: 8000 }],
  monthly_amount: 2000, status: 'active', completed_at: null, created_at: '', updated_at: '', ...over,
})
const data = (transactions: Transaction[], over: Partial<Data> = {}): Data => ({
  accounts: [], loans: [loan('l', 8000)], categories: [], cards: [card('a', 2000)], deletedCards: [], installments: [], subscriptions: [],
  transactions, goals: [goal()], profile: null, ...over,
})

beforeEach(() => store.clear())

describe('celebrateChange (JJ-87)', () => {
  it('a payment that clears a card: its name, the new count and %, and the next item', () => {
    const won = celebrateChange(data([]), data([pay('p1', 'a', 2000)]), TODAY)
    expect(won?.txId).toBe('p1')
    expect(won?.card).toEqual({ closed: ['บัตร a'], percents: [10], closedCount: 1, itemCount: 2, paidPercent: 20, next: { name: 'กู้ l', balance: 8000 }, done: false })
  })

  it('passing 25% without closing an item shows the step only', () => {
    const before = data([pay('p1', 'a', 1000)]) // 10%, already passed
    const won = celebrateChange(before, data([...before.transactions, loanPay('p2', 1500)]), TODAY)
    expect(won?.card).toMatchObject({ closed: [], percents: [25], paidPercent: 25, closedCount: 0, next: { name: 'บัตร a', balance: 1000 } })
  })

  it('no card when nothing is crossed, or with no active debt goal', () => {
    expect(celebrateChange(data([]), data([pay('p1', 'a', 100)]), TODAY)).toBeNull()
    const ended = { goals: [goal({ status: 'ended' })] }
    expect(celebrateChange(data([], ended), data([pay('p1', 'a', 2000)], ended), TODAY)).toBeNull()
  })

  it('shows once per payment: after a reload the same change earns nothing', () => {
    expect(celebrateChange(data([]), data([pay('p1', 'a', 2000)]), TODAY)).not.toBeNull()
    expect(celebrateChange(data([]), data([pay('p1', 'a', 2000)]), TODAY)).toBeNull()
  })

  it('a statement import that closes an item earns no card', () => {
    const imported = pay('p1', 'a', 2000, { statement: { fp: 'f', line: '1', at: '', period: '2026-12-20' } })
    expect(celebrateChange(data([]), data([imported]), TODAY)).toBeNull()
  })

  it('no card when the item leaves because it was deleted', () => {
    // Card a is left at 500 and deleted in the same change as a small loan payment: a is not "closed".
    const before = data([pay('p1', 'a', 1500)])
    expect(celebrateChange(before, data([...before.transactions, loanPay('p2', 100)], { cards: [] }), TODAY)).toBeNull()
  })

  it('crossing a step again after an edit took it back shows nothing', () => {
    const first = celebrateChange(data([]), data([pay('p1', 'a', 2000)]), TODAY)
    expect(first?.card.closed).toEqual(['บัตร a'])
    // Edited down to 500 (taken back), then a new payment closes the card again.
    const back = data([{ ...pay('p1', 'a', 500), is_edited: true }])
    expect(celebrateChange(data([pay('p1', 'a', 2000)]), back, TODAY)).toBeNull()
    expect(celebrateChange(back, data([...back.transactions, pay('p2', 'a', 1500)]), TODAY)).toBeNull()
  })

  it('a re-split of other rows (metadata only) is not a new payment', () => {
    const before = data([pay('p1', 'a', 2000)])
    const after = data([{ ...pay('p1', 'a', 2000), metadata: { payment: { pay_type: 'custom', installment_amount: 0, installments: [] } } }])
    expect(celebrateChange(before, after, TODAY)).toBeNull()
  })

  it('the last payment: 100% final copy without a next item', () => {
    const before = data([pay('p1', 'a', 2000)])
    const won = celebrateChange(before, data([...before.transactions, loanPay('p2', 8000)]), TODAY)
    expect(won?.card).toMatchObject({ closed: ['กู้ l'], done: true, next: null, paidPercent: 100, closedCount: 2 })
    expect(won?.card.percents).toEqual([25, 50])
  })
})

describe('milestonesCrossed', () => {
  const item = (id: string, closed: boolean, balance = closed ? 0 : 100) =>
    ({ kind: 'card' as const, id, name: id, startBalance: 100, balance, closed, added: false, closedAt: null })
  it('items open before and closed after, and % steps passed', () => {
    expect(milestonesCrossed({ paidPercent: 9, items: [item('a', false), item('b', false)] }, { paidPercent: 55, items: [item('a', true), item('b', false)] })).toEqual([
      { kind: 'item', itemKind: 'card', id: 'a', name: 'a' },
      { kind: 'percent', percent: 10 },
      { kind: 'percent', percent: 25 },
      { kind: 'percent', percent: 50 },
    ])
  })
  it('nothing for an item closed already, a new closed item, or a % going down', () => {
    expect(milestonesCrossed({ paidPercent: 60, items: [item('a', true)] }, { paidPercent: 30, items: [item('a', true), item('n', true)] })).toEqual([])
  })
  it('goalCelebration: next is the smallest open balance; done drops it', () => {
    const after = { paidPercent: 40, closedCount: 1, itemCount: 3, items: [item('a', true), item('big', false, 900), item('small', false, 50)] }
    expect(goalCelebration(after, []).next).toEqual({ name: 'small', balance: 50 })
    expect(goalCelebration({ ...after, paidPercent: 100 }, [{ kind: 'percent', percent: 100 }])).toMatchObject({ done: true, next: null, percents: [] })
  })
})
