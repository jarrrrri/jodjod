import { describe, expect, it } from 'vitest'
import type { CreditCard } from '../types/database'
import { cardView, payoffOrder } from './calculators'
import type { LoanView } from './loans'

const today = new Date(2026, 11, 20, 12)

const card = (id: string, interest_rate: number, initial_balance: number) => {
  const c: CreditCard = {
    id, user_id: 'u', bank_name: 'Test Bank', card_name: `Card ${id}`, last_four_digits: '0000', card_color: '#3730A3',
    credit_limit: 100000, initial_balance, interest_rate, statement_day: 3, due_day: 23, is_pinned: false, sort_order: 0, limit_group: null, created_at: '',
  }
  return cardView(c, [], [], [], today)
}

const loan = (id: string, interest_rate: number | null, balance: number, type: LoanView['type'] = 'personal'): LoanView => ({
  id, user_id: 'u', type, name: `Loan ${id}`, lender: null, base_balance: balance, monthly_amount: 1000, due_day: 5, interest_rate,
  total_months: null, paid_months: 0, sort_order: 0, created_at: '',
  balance, paid: 0, left: 1, closed: balance <= 0, paidTx: null, due: 0, dueDate: today, dueIn: 0, endMonth: null,
})

const ids = (cards: ReturnType<typeof card>[], loans: LoanView[], s: 'AVALANCHE' | 'SNOWBALL') => payoffOrder(cards, loans, s).map((d) => d.id)

describe('payoffOrder', () => {
  it('orders cards only, in both modes', () => {
    const cards = [card('a', 16, 5000), card('b', 25, 20000), card('c', 18, 1000)]
    expect(ids(cards, [], 'AVALANCHE')).toEqual(['b', 'c', 'a'])
    expect(ids(cards, [], 'SNOWBALL')).toEqual(['c', 'a', 'b'])
  })

  it('mixes cards and loans of every type', () => {
    const cards = [card('a', 16, 8000), card('b', 25, 3000)]
    const loans = [loan('home', 6, 1500000, 'home'), loan('car', 3, 250000, 'car'), loan('cash', 22, 40000, 'personal')]
    expect(ids(cards, loans, 'AVALANCHE')).toEqual(['b', 'cash', 'a', 'home', 'car'])
    expect(ids(cards, loans, 'SNOWBALL')).toEqual(['b', 'a', 'cash', 'car', 'home'])
  })

  it('puts the bigger balance first when the rates are equal', () => {
    expect(ids([card('a', 16, 2000)], [loan('l', 16, 9000)], 'AVALANCHE')).toEqual(['l', 'a'])
    expect(ids([card('a', 16, 9000)], [loan('l', 16, 2000)], 'AVALANCHE')).toEqual(['a', 'l'])
  })

  it('leaves out a loan with no balance and a card that owes nothing', () => {
    const cards = [card('a', 16, 5000), card('none', 30, 0)]
    const loans = [loan('paid', 20, 0), loan('l', 10, 3000)]
    expect(ids(cards, loans, 'AVALANCHE')).toEqual(['a', 'l'])
    expect(ids(cards, loans, 'SNOWBALL')).toEqual(['l', 'a'])
  })

  it('counts a loan without a rate as 0%, and tags each item card or loan', () => {
    const order = payoffOrder([card('a', 16, 5000)], [loan('norate', null, 1000), loan('l', 2, 9000)], 'AVALANCHE')
    expect(order.map((d) => [d.id, d.kind, d.rate, d.balance])).toEqual([
      ['a', 'card', 16, 5000],
      ['l', 'loan', 2, 9000],
      ['norate', 'loan', 0, 1000],
    ])
  })
})
