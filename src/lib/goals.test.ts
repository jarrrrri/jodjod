import { describe, expect, it } from 'vitest'
import type { Account, Goal, Transaction } from '../types/database'
import { cardDebt } from './calculators'
import {
  debtChoice,
  debtOptions,
  debtPaymentsByMonth,
  debtProgress,
  debtStartItems,
  debtTotal,
  monthsBetween,
  monthsPassed,
  newCardSpending,
  noGoalState,
  parseGoalMonths,
  saveProgress,
  targetMonthFor,
  type GoalCard,
  type GoalLoan,
} from './goals'

const DEC24 = new Date(2026, 11, 24, 10) // 24 ธ.ค. 2569
const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).toISOString()

let n = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++n}`,
  user_id: 'u',
  tx_date: at(2026, 12, 10),
  type: 'CARD_BILL_PAYMENT',
  category: 'ชำระบัตร' as Transaction['category'],
  category_id: null,
  item_title: 'จ่ายบัตร',
  amount: 0,
  payment_method: 'CASH_TRANSFER',
  card_id: null,
  card_name_snapshot: null,
  account_id: null,
  to_account_id: null,
  is_edited: false,
  metadata: {},
  created_at: at(2026, 12, 1),
  ...over,
})
const cardPay = (card_id: string, amount: number, tx_date = at(2026, 12, 10)) => tx({ card_id, amount, tx_date })
const loanPay = (loan_id: string, amount: number, tx_date = at(2026, 12, 10)) =>
  tx({ type: 'EXPENSE', amount, tx_date, metadata: { loan_id } as Transaction['metadata'] })

const card = (id: string, owed: number, over: Partial<GoalCard> = {}): GoalCard => ({
  id,
  card_name: `บัตร ${id}`,
  owed,
  normalSigned: owed,
  instRemain: 0,
  created_at: at(2026, 1, 1),
  ...over,
})
const loan = (id: string, balance: number, created_at = at(2026, 1, 1)): GoalLoan => ({ id, name: `กู้ ${id}`, balance, created_at })

const goal = (over: Partial<Goal> = {}): Goal => ({
  id: 'g1',
  user_id: 'u',
  kind: 'debt',
  name: null,
  target_amount: null,
  target_month: '2027-05-01',
  account_id: null,
  start_date: '2026-12-24',
  start_amount: 0,
  start_items: [],
  monthly_amount: 0,
  status: 'active',
  completed_at: null,
  created_at: at(2026, 12, 24),
  updated_at: at(2026, 12, 24),
  ...over,
})

describe('monthsBetween / targetMonthFor', () => {
  it.each([
    [new Date(2026, 11, 24), '2027-05-01', 6],
    [new Date(2027, 4, 31), '2027-05-01', 1],
    [new Date(2027, 5, 1), '2027-05-01', 1],
    [new Date(2027, 0, 31), '2027-02-01', 2],
    [new Date(2027, 1, 1), '2027-02-01', 1],
    ['2026-12-24', new Date(2027, 0, 1), 2],
    [new Date(2026, 11, 1), '2027-11-01', 12],
  ])('%s → %s = %i', (from, to, want) => expect(monthsBetween(from, to)).toBe(want))

  it.each([
    [DEC24, 6, '2027-05-01'],
    [DEC24, 1, '2026-12-01'],
    [DEC24, 9, '2027-08-01'],
    [DEC24, 18, '2028-05-01'],
    [new Date(2027, 0, 31), 1, '2027-01-01'],
    [new Date(2027, 0, 31), 2, '2027-02-01'],
    [DEC24, 0, '2026-12-01'],
  ])('targetMonthFor(%s, %i) = %s', (today, months, want) => expect(targetMonthFor(today, months)).toBe(want))

  it.each([
    ['2026-12-24', new Date(2026, 11, 24, 10), 0],
    ['2026-12-24', new Date(2027, 0, 23, 23), 0],
    ['2026-12-24', new Date(2027, 0, 24), 1],
    ['2026-12-24', new Date(2027, 1, 23), 1],
    ['2026-12-24', new Date(2027, 1, 24), 2],
    ['2026-12-24', new Date(2026, 11, 1), 0],
    ['2027-01-31', new Date(2027, 1, 27), 0],
    ['2027-01-31', new Date(2027, 1, 28), 1],
    ['2027-01-31', new Date(2027, 2, 30), 1],
    ['2027-01-31', new Date(2027, 2, 31), 2],
    ['2027-01-31', new Date(2027, 3, 30), 3],
    ['2028-01-31', new Date(2028, 1, 28), 0],
    ['2028-01-31', new Date(2028, 1, 29), 1],
    ['2027-03-31', '2027-04-30', 1],
    ['2027-03-31', '2027-05-30', 1],
    ['2027-03-31', '2027-05-31', 2],
    ['2026-12-24', '2027-12-24', 12],
  ] as const)('monthsPassed(%s, %s) = %i', (start, today, want) => expect(monthsPassed(start, today)).toBe(want))

  it('set on 24 Dec 2569 for 6 months: May 2570, 6 left in Dec, 1 in May, 1 in June', () => {
    const target = targetMonthFor(DEC24, 6)
    expect(target).toBe('2027-05-01')
    expect(monthsBetween(DEC24, target)).toBe(6)
    expect(monthsBetween(new Date(2027, 4, 15), target)).toBe(1)
    expect(monthsBetween(new Date(2027, 5, 15), target)).toBe(1)
  })
})

describe('debtPaymentsByMonth', () => {
  it('averages the 3 full months before this month', () => {
    const r = debtPaymentsByMonth(
      [cardPay('a', 4000, at(2026, 9, 5)), cardPay('a', 5000, at(2026, 10, 5)), loanPay('l', 6000, at(2026, 11, 5)), cardPay('a', 700, at(2026, 12, 2))],
      DEC24,
    )
    expect(r).toEqual({ thisMonth: 700, average3: 5000, monthsUsed: 3 })
  })
  it('divides only by the months that have payments', () => {
    expect(debtPaymentsByMonth([cardPay('a', 3000, at(2026, 10, 5))], DEC24)).toEqual({ thisMonth: 0, average3: 3000, monthsUsed: 1 })
  })
  it('no payments in the 3 months: no average, no "current" option', () => {
    const r = debtPaymentsByMonth([cardPay('a', 3000, at(2026, 8, 31)), cardPay('a', 900)], DEC24)
    expect(r).toEqual({ thisMonth: 900, average3: null, monthsUsed: 0 })
    expect(debtOptions(60000, r.average3, DEC24).map((o) => o.key)).toEqual(['12', '24', '36'])
  })
  it('leaves out other expenses and card spending', () => {
    const rows = [tx({ type: 'EXPENSE', amount: 500, tx_date: at(2026, 11, 5) }), tx({ type: 'EXPENSE', payment_method: 'CREDIT_CARD', amount: 800 })]
    expect(debtPaymentsByMonth(rows, DEC24).average3).toBeNull()
  })
  it('month boundary: the 31st is last month, the 1st is this month', () => {
    const jan1 = new Date(2027, 0, 1, 9)
    const r = debtPaymentsByMonth([cardPay('a', 1000, at(2026, 12, 31)), cardPay('a', 200, at(2027, 1, 1))], jan1)
    expect(r).toEqual({ thisMonth: 200, average3: 1000, monthsUsed: 1 })
  })
})

describe('debtOptions', () => {
  const by = (total: number, avg: number | null) => Object.fromEntries(debtOptions(total, avg, DEC24).map((o) => [o.key, o]))

  it('60,000 in 12, 24 and 36 months, rounded up to whole baht', () => {
    expect(by(60000, null)['12']).toMatchObject({ months: 12, monthly: 5000, targetMonth: '2027-11-01', diff: null, compare: null })
    expect(by(60000, null)['24']).toMatchObject({ months: 24, monthly: 2500, targetMonth: '2028-11-01' })
    expect(by(60000, null)['36']).toMatchObject({ months: 36, monthly: 1667, targetMonth: '2029-11-01' })
  })
  it('"current" from the average, and each option compared with it', () => {
    const o = by(60000, 5000)
    expect(debtOptions(60000, 5000, DEC24)[0].key).toBe('current')
    expect(o.current).toMatchObject({ months: 12, monthly: 5000, diff: 0, compare: 'same', targetMonth: '2027-11-01' })
    expect(o['12']).toMatchObject({ diff: 0, compare: 'same' })
    expect(o['36']).toMatchObject({ diff: -3333, compare: 'less' })
    expect(by(60000, 2000)['12']).toMatchObject({ diff: 3000, compare: 'more' })
  })
  it('no "current" with an average of 0', () => {
    expect(by(60000, 0).current).toBeUndefined()
  })
  it('"current" over 120 months is too long', () => {
    expect(debtOptions(60000, 400, DEC24)[0]).toEqual({ key: 'current', tooLong: true })
    expect(by(60000, 500).current).toMatchObject({ months: 120 })
  })
  it('under 1 baht apart is the same', () => {
    expect(by(10000, 10000.5).current).toMatchObject({ months: 1, monthly: 10000, diff: -0.5, compare: 'same' })
  })
})

describe('custom months (JJ-112)', () => {
  it('takes whole numbers from 1 to 120 only', () => {
    expect(['1', '6', '120', ' 12 '].map(parseGoalMonths)).toEqual([1, 6, 120, 12])
    for (const bad of ['', ' ', '0', '121', '1.5', '6.0', '1,0', '-3', '1e1', 'abc']) expect(parseGoalMonths(bad)).toBeNull()
  })
  it('uses the same formula as the ready-made options', () => {
    expect(debtChoice('custom', 12, 50000, 5000, DEC24)).toEqual({ ...debtOptions(50000, 5000, DEC24).find((o) => o.key === '12'), key: 'custom' })
    expect(debtChoice('custom', 9, 50000, null, DEC24)).toMatchObject({ monthly: 5556, targetMonth: '2027-08-01', compare: null })
  })
  it('1 month is this month, 120 months ends in the 120th', () => {
    expect(debtChoice('custom', 1, 60000, null, DEC24)).toMatchObject({ monthly: 60000, targetMonth: '2026-12-01' })
    expect(debtChoice('custom', 120, 60000, null, DEC24)).toMatchObject({ monthly: 500, targetMonth: '2036-11-01' })
  })
})

describe('debtProgress', () => {
  // Start: 100,000 over 4 items.
  const startItems = [
    { kind: 'card' as const, id: 'a', balance: 10000 },
    { kind: 'card' as const, id: 'b', balance: 20000 },
    { kind: 'card' as const, id: 'c', balance: 30000 },
    { kind: 'loan' as const, id: 'l', balance: 40000 },
  ]
  const g = goal({ start_amount: 100000, start_items: startItems, monthly_amount: 16667 })

  it('start items are the cards and loans owing now', () => {
    expect(debtStartItems([card('a', 10000), card('z', 0), card('y', -200)], [loan('l', 40000), loan('m', 0)])).toEqual([
      { kind: 'card', id: 'a', balance: 10000 },
      { kind: 'loan', id: 'l', balance: 40000 },
    ])
  })

  describe('JJ-89: items follow the total', () => {
    // owed = max(0, normalSigned + instRemain) nets credit against installments; the total does not.
    const mixed = (normalSigned: number, instRemain: number, id = 'k') =>
      card(id, Math.max(0, normalSigned + instRemain), { normalSigned, instRemain })

    it('credit 500, installments 300 left: one item of 300, total 300', () => {
      const cards = [mixed(-500, 300)]
      expect(debtStartItems(cards, [])).toEqual([{ kind: 'card', id: 'k', balance: 300 }])
      expect(debtTotal(cards, [])).toBe(300)
    })

    it('plain spending stays; credit alone is no item', () => {
      expect(debtStartItems([mixed(1000, 0)], [])).toEqual([{ kind: 'card', id: 'k', balance: 1000 }])
      expect(debtStartItems([mixed(-500, 0)], [])).toEqual([])
      expect(cardDebt({ normalSigned: -500, instRemain: 0 })).toBe(0)
    })

    it('credit equal to installments left: contribution 300, one item although owed is 0', () => {
      const c = mixed(-300, 300)
      expect(c.owed).toBe(0)
      expect(cardDebt(c)).toBe(300)
      expect(debtStartItems([c], [])).toEqual([{ kind: 'card', id: 'k', balance: 300 }])
    })

    it('over a mix of cards and loans the items add up to the total', () => {
      const cases: [GoalCard[], GoalLoan[]][] = [
        [[mixed(-500, 300, 'a'), mixed(1200.5, 0, 'b'), mixed(-50, 0, 'c'), mixed(400, 600, 'd')], [loan('l', 40000), loan('m', 0)]],
        [[mixed(-500, 0, 'a'), mixed(0, 0, 'b')], [loan('m', 0)]],
        [[mixed(-300, 300, 'a')], []],
        [[], [loan('l', 99.99)]],
        [[], []],
      ]
      for (const [cards, loans] of cases) {
        const items = debtStartItems(cards, loans)
        const total = debtTotal(cards, loans)
        expect(Math.round(items.reduce((n, i) => n + i.balance, 0) * 100) / 100).toBe(total)
        expect(items.length === 0).toBe(total === 0)
      }
    })

    it('a goal saved in that case keeps the card and its progress stays within 0..100', () => {
      const cards = [mixed(-500, 300, 'a'), mixed(2000, 0, 'b')]
      const start_items = debtStartItems(cards, [])
      expect(start_items.map((i) => i.id)).toEqual(['a', 'b'])
      const saved = goal({ start_amount: debtTotal(cards, []), start_items })
      const p0 = debtProgress(saved, cards, [], [], DEC24)
      expect(p0.paidPercent).toBe(0)
      expect(p0.items.find((i) => i.id === 'a')).toMatchObject({ balance: 300, startBalance: 300, closed: false })
      // One installment period paid on card a.
      const later = [mixed(-500, 200, 'a'), mixed(2000, 0, 'b')]
      const p1 = debtProgress(saved, later, [], [cardPay('a', 100)], DEC24)
      expect(p1.current).toBe(2200)
      expect(p1.paidPercent).toBeGreaterThanOrEqual(0)
      expect(p1.paidPercent).toBeLessThanOrEqual(100)
      expect(p1.items.find((i) => i.id === 'a')?.balance).toBe(200)
    })
  })

  it('75,000 left of 100,000: 25%, 10 and 25 passed, 50 near', () => {
    const p = debtProgress(g, [card('a', 5000), card('b', 15000), card('c', 25000)], [loan('l', 30000)], [], DEC24)
    expect(p.current).toBe(75000)
    expect(p.base).toBe(100000)
    expect(p.paidPercent).toBe(25)
    const pct = p.milestones.filter((m) => m.kind === 'percent')
    expect(pct.map((m) => [m.kind === 'percent' && m.percent, m.passed, m.near])).toEqual([
      [10, true, false],
      [25, true, false],
      [50, false, true],
      [100, false, false],
    ])
    expect(p.itemCount).toBe(4)
    expect(p.closedCount).toBe(0)
    expect(p.items.map((i) => i.id)).toEqual(['a', 'b', 'c', 'l'])
  })

  it('a payment that clears a card closes it, +1 closed, its milestone passed, closed first', () => {
    const pays = [cardPay('b', 20000, at(2026, 12, 25)), cardPay('a', 3000, at(2026, 12, 26))]
    const p = debtProgress(g, [card('a', 7000), card('b', 0), card('c', 30000)], [loan('l', 40000)], pays, new Date(2026, 11, 27))
    expect(p.items[0]).toMatchObject({ id: 'b', closed: true })
    expect(p.closedCount).toBe(1)
    expect(p.milestones.find((m) => m.kind === 'item' && m.id === 'b')?.passed).toBe(true)
    expect(p.milestones.find((m) => m.kind === 'item' && m.id === 'a')?.passed).toBe(false)
    expect(p.items.map((i) => i.id)).toEqual(['b', 'a', 'c', 'l']) // then snowball
    expect(p.paidSince).toBe(23000)
  })

  it('closed items keep the order they closed in', () => {
    const pays = [cardPay('c', 30000, at(2027, 1, 5)), cardPay('a', 10000, at(2027, 1, 9))]
    const p = debtProgress(g, [card('a', 0), card('b', 20000), card('c', 0)], [loan('l', 40000)], pays, new Date(2027, 0, 10))
    expect(p.items.map((i) => i.id)).toEqual(['c', 'a', 'b', 'l'])
  })

  it('paidSince counts only payments from the start date', () => {
    const p = debtProgress(g, [card('a', 10000), card('b', 20000), card('c', 30000)], [loan('l', 39000)], [cardPay('a', 999, at(2026, 12, 20)), loanPay('l', 1000, at(2026, 12, 24))], DEC24)
    expect(p.paidSince).toBe(1000)
  })

  it('a card with a credit balance is closed; the total floors its normal spending', () => {
    const credit = card('a', -500, { normalSigned: -500 })
    const p = debtProgress(g, [credit, card('b', 20000), card('c', 30000)], [loan('l', 40000)], [], DEC24)
    expect(p.items.find((i) => i.id === 'a')).toMatchObject({ closed: true, balance: 0 })
    expect(p.current).toBe(90000)
    expect(p.paidPercent).toBe(10)
  })

  it('a card holding installments counts them in the total', () => {
    const p = debtProgress(goal({ start_amount: 10000, start_items: [{ kind: 'card', id: 'a', balance: 10000 }] }), [card('a', 8000, { normalSigned: 3000, instRemain: 5000 })], [], [], DEC24)
    expect(p.current).toBe(8000)
    expect(p.paidPercent).toBe(20)
  })

  it('JJ-85 edge 1: a new debt item comes into items and base; the ring may go down', () => {
    const cards = [card('a', 5000), card('b', 15000), card('c', 25000), card('n', 20000, { created_at: at(2026, 12, 26) })]
    const p = debtProgress(g, cards, [loan('l', 30000)], [], new Date(2026, 11, 27))
    expect(p.base).toBe(120000)
    expect(p.current).toBe(95000)
    expect(p.paidPercent).toBe(20)
    expect(p.itemCount).toBe(5)
    expect(p.hasAdded).toBe(true)
    expect(p.items.find((i) => i.id === 'n')).toMatchObject({ added: true, startBalance: null })
  })

  it('JJ-85 edge 1: an old card at 0 at start that gets spending is added; paying it off keeps it closed and in base', () => {
    const cards = (owed: number) => [card('a', 10000), card('b', 20000), card('c', 30000), card('old', owed)]
    const spent = debtProgress(g, cards(5000), [loan('l', 40000)], [], DEC24)
    expect(spent.itemCount).toBe(5)
    expect(spent.base).toBe(105000)
    const paid = debtProgress(g, cards(0), [loan('l', 40000)], [cardPay('old', 5000, at(2026, 12, 28))], new Date(2026, 11, 29))
    expect(paid.base).toBe(105000)
    expect(paid.items.find((i) => i.id === 'old')).toMatchObject({ closed: true, added: true })
    expect(paid.paidPercent).toBe(4)
  })

  it('a card at 0 that never owed since the start is not an item', () => {
    const p = debtProgress(g, [card('a', 10000), card('b', 20000), card('c', 30000), card('zero', 0)], [loan('l', 40000)], [], DEC24)
    expect(p.itemCount).toBe(4)
    expect(p.hasAdded).toBe(false)
  })

  it('JJ-85 edge 2: a deleted card or loan leaves items, count and base, so % does not jump', () => {
    // Card c (30,000) deleted, loan l (40,000) deleted; a and b paid down by 6,000.
    const p = debtProgress(g, [card('a', 7000), card('b', 17000)], [], [], DEC24)
    expect(p.base).toBe(30000)
    expect(p.current).toBe(24000)
    expect(p.paidPercent).toBe(20)
    expect(p.itemCount).toBe(2)
    expect(p.items.every((i) => i.id !== 'c' && !i.closed)).toBe(true)
  })

  it('JJ-85 edge 2: a card paid off and then deleted keeps what was paid on it', () => {
    // a (10,000) paid off on 26 Dec, then deleted; the rest untouched.
    const p = debtProgress(g, [card('b', 20000), card('c', 30000)], [loan('l', 40000)], [cardPay('a', 10000, at(2026, 12, 26))], new Date(2026, 11, 27))
    expect(p.base).toBe(100000)
    expect(p.paidPercent).toBe(10)
    expect(p.itemCount).toBe(3)
  })

  it('base never goes below the current total', () => {
    const p = debtProgress(goal({ start_amount: 1000, start_items: [{ kind: 'card', id: 'a', balance: 1000 }] }), [card('a', 1500)], [], [], DEC24)
    expect(p.base).toBe(1500)
    expect(p.paidPercent).toBe(0)
  })

  it('need this month stays the same during the month; behind shows the gap, then on track', () => {
    // Set 24 Dec for 6 months, 60,000 owed. 1 Jan: 5 months left.
    const one = goal({ start_amount: 60000, start_items: [{ kind: 'card', id: 'a', balance: 60000 }], start_date: '2026-12-24' })
    const jan = new Date(2027, 0, 15)
    const before = debtProgress(one, [card('a', 54000)], [], [cardPay('a', 6000, at(2027, 1, 5))], jan)
    expect(before.monthsLeft).toBe(5)
    expect(before.needThisMonth).toBe(12000)
    expect(before.paidThisMonth).toBe(6000)
    expect(before.gap).toBe(6000)
    expect(before.state).toBe('behind')
    const after = debtProgress(one, [card('a', 48000)], [], [cardPay('a', 6000, at(2027, 1, 5)), cardPay('a', 6000, at(2027, 1, 14))], jan)
    expect(after.needThisMonth).toBe(12000)
    expect(after.gap).toBe(0)
    expect(after.state).toBe('onTrack')
  })

  it('JJ-85 edge 6: paid in advance stays on track, no negative gap', () => {
    const one = goal({ start_amount: 60000, start_items: [{ kind: 'card', id: 'a', balance: 60000 }] })
    const p = debtProgress(one, [card('a', 30000)], [], [cardPay('a', 30000, at(2026, 12, 24))], DEC24)
    expect(p.gap).toBe(0)
    expect(p.state).toBe('onTrack')
  })

  it('needThisMonth rounds up', () => {
    const one = goal({ start_amount: 50000, start_items: [{ kind: 'card', id: 'a', balance: 50000 }], target_month: '2027-08-01' })
    expect(debtProgress(one, [card('a', 50000)], [], [], DEC24).needThisMonth).toBe(5556)
  })

  it('JJ-85 edge 3: no debt left is reached, 100%, all milestones passed', () => {
    const pays = [cardPay('a', 10000), cardPay('b', 20000), cardPay('c', 30000), loanPay('l', 40000)].map((t) => ({ ...t, tx_date: at(2026, 12, 25) }))
    const p = debtProgress(g, [card('a', 0), card('b', 0), card('c', 0)], [loan('l', 0)], pays, new Date(2026, 11, 26))
    expect(p.state).toBe('reached')
    expect(p.paidPercent).toBe(100)
    expect(p.milestones.every((m) => m.passed && !m.near)).toBe(true)
    expect(p.closedCount).toBe(4)
  })

  it('JJ-85 edge 4: after the target month with debt left: overdue, need = whole remaining debt', () => {
    const p = debtProgress(g, [card('a', 0), card('b', 0), card('c', 0)], [loan('l', 8000)], [], new Date(2027, 5, 3))
    expect(p.state).toBe('overdue')
    expect(p.monthsLeft).toBe(1)
    expect(p.needThisMonth).toBe(8000)
    expect(p.gap).toBe(8000)
  })

  it('in the target month itself it is not overdue', () => {
    const p = debtProgress(g, [], [loan('l', 8000)], [], new Date(2027, 4, 31))
    expect(p.state).toBe('behind')
    expect(p.monthsLeft).toBe(1)
  })

  it('JJ-85 edge 7: an edited or deleted payment recomputes; a milestone can go back', () => {
    const cards = [card('a', 0), card('b', 20000), card('c', 30000)]
    expect(debtProgress(g, cards, [loan('l', 40000)], [cardPay('a', 10000, at(2026, 12, 25))], DEC24).milestones.find((m) => m.kind === 'percent' && m.percent === 10)?.passed).toBe(true)
    const undone = debtProgress(g, [card('a', 10000), card('b', 20000), card('c', 30000)], [loan('l', 40000)], [], DEC24)
    expect(undone.milestones.find((m) => m.kind === 'percent' && m.percent === 10)?.passed).toBe(false)
    expect(undone.closedCount).toBe(0)
  })
})

describe('saveProgress', () => {
  const wallet = (base_amount: number, over: Partial<Account> = {}) =>
    ({ id: 'w', kind: 'save', is_default: false, base_amount, archived_at: null, ...over }) as Pick<Account, 'id' | 'kind' | 'is_default' | 'base_amount' | 'archived_at'>
  const deposit = (amount: number, tx_date = at(2026, 12, 24)) =>
    tx({ type: 'TRANSFER', amount, tx_date, account_id: 'w', metadata: { transfer: 'wallet' } as Transaction['metadata'] })
  const toW = (amount: number, tx_date = at(2026, 12, 24)) =>
    tx({ type: 'TRANSFER', amount, tx_date, account_id: null, to_account_id: 'w', metadata: { transfer: 'wallet' } as Transaction['metadata'] })
  const s = goal({ kind: 'save', name: 'เที่ยว', target_amount: 50000, account_id: 'w', start_amount: 0, monthly_amount: 8334, target_month: '2027-05-01' })

  it('12,500 of 50,000: 25%, 25 passed, 50 near; a withdrawal to 10,000 turns 25 back', () => {
    const p = saveProgress(s, wallet(12500), [], DEC24)
    expect(p.saved).toBe(12500)
    expect(p.percent).toBe(25)
    expect(p.milestones.map((m) => [m.passed, m.near])).toEqual([
      [true, false],
      [false, true],
      [false, false],
      [false, false],
    ])
    const out = tx({ type: 'EXPENSE', amount: 2500, account_id: 'w', tx_date: at(2026, 12, 24) })
    const after = saveProgress(s, wallet(12500), [out], DEC24)
    expect(after.saved).toBe(10000)
    expect(after.percent).toBe(20)
    expect(after.milestones[0].passed).toBe(false)
    expect(after.milestones[0].near).toBe(true)
  })

  it('saved follows the wallet balance, transfers in included', () => {
    expect(saveProgress(s, wallet(1000), [toW(4000)], DEC24).saved).toBe(5000)
    expect(saveProgress(s, wallet(1000), [deposit(400)], DEC24).saved).toBe(600) // moved out of the wallet
  })

  it('60,000 in 12 months: 5,000 a month from 0, 4,000 with 12,000 already in', () => {
    const twelve = goal({ ...s, target_amount: 60000, target_month: '2027-11-01' })
    expect(saveProgress(twelve, wallet(0), [], DEC24).needMonthly).toBe(5000)
    expect(saveProgress(twelve, wallet(12000), [], DEC24).needMonthly).toBe(4000)
  })

  it('need this month uses the balance at the start of the month, so it holds during the month', () => {
    const twelve = goal({ ...s, target_amount: 60000, target_month: '2027-11-01', start_date: '2026-10-15', start_amount: 0, monthly_amount: 5000 })
    const p = saveProgress(twelve, wallet(0), [toW(5000, at(2026, 11, 20)), toW(3000, at(2026, 12, 3))], DEC24)
    expect(p.saved).toBe(8000)
    expect(p.savedThisMonth).toBe(3000)
    expect(p.needMonthly).toBe(Math.ceil(55000 / 12))
    expect(p.expectedByNow).toBe(10000)
    expect(p.gap).toBe(2000)
    expect(p.state).toBe('behind')
  })

  it('on track when saved meets the plan; expected is capped at the target', () => {
    const p = saveProgress(goal({ ...s, start_amount: 0, monthly_amount: 30000 }), wallet(40000), [], new Date(2027, 1, 24))
    expect(p.expectedByNow).toBe(50000)
    expect(p.gap).toBe(10000)
    expect(saveProgress(s, wallet(8334), [], DEC24).state).toBe('onTrack')
  })

  describe('JJ-88: one month of grace from the start day', () => {
    // fake plan: 60,000 at 5,000 a month from 24 Dec 2569, target Nov 2570
    const plan = goal({ ...s, target_amount: 60000, target_month: '2027-11-01', start_date: '2026-12-24', start_amount: 0, monthly_amount: 5000 })

    it('start day, nothing deposited: onTrack, gap 0, expected = start_amount', () => {
      const p = saveProgress(plan, wallet(0), [], DEC24)
      expect([p.state, p.gap, p.expectedByNow]).toEqual(['onTrack', 0, 0])
    })

    it('day before the first mark (23 Jan) is still onTrack', () => {
      const p = saveProgress(plan, wallet(0), [], new Date(2027, 0, 23, 23))
      expect([p.state, p.gap, p.expectedByNow]).toEqual(['onTrack', 0, 0])
    })

    it('on the first mark (24 Jan): behind by monthly_amount, onTrack once it is deposited', () => {
      const p = saveProgress(plan, wallet(0), [], new Date(2027, 0, 24, 0))
      expect([p.state, p.gap, p.expectedByNow]).toEqual(['behind', 5000, 5000])
      expect(saveProgress(plan, wallet(0), [toW(5000, at(2027, 1, 10))], new Date(2027, 0, 24, 9)).state).toBe('onTrack')
    })

    it.each([
      ['2027-01-31', new Date(2027, 1, 27), 'onTrack'],
      ['2027-01-31', new Date(2027, 1, 28), 'behind'],
      ['2028-01-31', new Date(2028, 1, 28), 'onTrack'],
      ['2028-01-31', new Date(2028, 1, 29), 'behind'],
    ] as const)('month-end start %s, today %s: %s', (start_date, today, want) => {
      const p = saveProgress({ ...plan, start_date, target_month: '2028-12-01' }, wallet(0), [], today)
      expect(p.state).toBe(want)
    })

    it('start_amount > 0 is onTrack on day one with expected = start_amount', () => {
      const p = saveProgress({ ...plan, start_amount: 12000 }, wallet(12000), [], DEC24)
      expect([p.state, p.gap, p.expectedByNow]).toEqual(['onTrack', 0, 12000])
    })

    it('withdrawal below start_amount before the first mark is behind by the shortfall', () => {
      const out = tx({ type: 'EXPENSE', amount: 2000, account_id: 'w', tx_date: at(2027, 1, 5) })
      const p = saveProgress({ ...plan, start_amount: 12000 }, wallet(12000), [out], new Date(2027, 0, 10))
      expect([p.state, p.gap, p.expectedByNow]).toEqual(['behind', 2000, 12000])
    })
  })

  it('JJ-86 edge 3: saved ≥ target is reached, all milestones passed', () => {
    const p = saveProgress(s, wallet(51000), [], DEC24)
    expect(p.state).toBe('reached')
    expect(p.percent).toBe(100)
    expect(p.milestones.every((m) => m.passed)).toBe(true)
  })

  it('JJ-86 edge 4: after the target month, not reached: overdue', () => {
    const p = saveProgress(s, wallet(30000), [], new Date(2027, 5, 1))
    expect(p.state).toBe('overdue')
    expect(p.monthsLeft).toBe(1)
    expect(p.needMonthly).toBe(20000)
  })

  it('JJ-86 edge 1: wallet deleted or unlinked is walletGone', () => {
    expect(saveProgress(s, wallet(100, { archived_at: at(2026, 12, 20) }), [], DEC24).state).toBe('walletGone')
    expect(saveProgress({ ...s, account_id: null }, wallet(100), [], DEC24).state).toBe('walletGone')
    expect(saveProgress(s, undefined, [], DEC24).state).toBe('walletGone')
    expect(saveProgress(s, wallet(100, { kind: 'invest' }), [], DEC24).state).toBe('walletGone')
  })
})

describe('states without a goal', () => {
  it('debt with nothing owed is noDebt, otherwise none', () => {
    expect(noGoalState('debt', 0)).toBe('noDebt')
    expect(noGoalState('debt', 10)).toBe('none')
    expect(noGoalState('save', 0)).toBe('none')
  })
})

describe('newCardSpending', () => {
  // Goal started 2026-12-24 with these cards and loans; `now` is what they owe today.
  const spending = (start: GoalCard[], startLoans: GoalLoan[], now: GoalCard[], nowLoans: GoalLoan[], txs: Transaction[]) => {
    const g = goal({ start_amount: debtTotal(start, startLoans), start_items: debtStartItems(start, startLoans) })
    return newCardSpending(g, debtProgress(g, now, nowLoans, txs, DEC24).items, txs)
  }
  const AFTER = at(2026, 12, 26)

  it('returns what was paid beyond how much the balance went down', () => {
    // 30,000 -> paid 10,000 -> spent 8,000 more -> owes 28,000
    expect(spending([card('a', 30000)], [], [card('a', 28000)], [], [cardPay('a', 10000, AFTER)])).toBe(8000)
  })

  it('is 0, not negative, when overpaid into credit', () => {
    // Built by hand: debtProgress floors a card's balance at 0 (cardDebt), so it never hands over -2,000.
    const item = { kind: 'card', id: 'a', name: 'บัตร a', balance: -2000, startBalance: 10000, closed: true, added: false, closedAt: null } as const
    expect(newCardSpending(goal(), [item], [cardPay('a', 12000, AFTER)])).toBe(0)
  })

  it('ignores a payment dated before start_date', () => {
    const txs = [cardPay('a', 5000, at(2026, 12, 20))]
    expect(spending([card('a', 30000)], [], [card('a', 30000)], [], txs)).toBe(0)
  })

  it('skips a card added after the goal start', () => {
    const txs = [cardPay('b', 1000, AFTER)]
    expect(spending([card('a', 5000)], [], [card('a', 5000), card('b', 4000)], [], txs)).toBe(0)
  })

  it('never counts loan payments or interest', () => {
    // A card-bill payment carrying the loan's id would count if the kind check were dropped.
    const txs = [loanPay('l', 3000, AFTER), cardPay('l', 3000, AFTER)]
    expect(spending([], [loan('l', 40000)], [], [loan('l', 39000)], txs)).toBe(0)
  })
})
