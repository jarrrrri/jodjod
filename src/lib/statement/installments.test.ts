import { describe, expect, it } from 'vitest'
import type { InstallmentView } from '../calculators'
import { matchFor as matchForAt, matchPlans as matchPlansAt, movedCount, pairable, planChanges as planChangesAt, planChosen, planName, planRows as planRowsWith, plansOf, type MatchAt } from './installments'
import type { Statement, StatementBank, StatementLine } from './types'

// Fake lines only.
const line = (over: Partial<StatementLine>): StatementLine => ({ txDate: '2026-12-01', postDate: '2026-12-01', description: 'X', amount: 100, kind: 'installment', ...over })
const statement = (bank: StatementBank, lines: StatementLine[], statementDate = '2026-12-10'): Statement => ({
  fingerprint: 'fp', bank, statementDate, cards: [{ last4: '1234', previousBalance: null, totalBalance: 0, balanceChecks: null, lines }],
})
const view = (over: Partial<InstallmentView> = {}): InstallmentView => ({
  id: 'i1', user_id: 'u', card_id: 'c1', item_name: 'TV', total_amount: 10000, monthly_amount: 1000, total_months: 10, paid_months: 4, created_at: '',
  // JJ-117: billed in the app after the statement date of the default statement (10 Dec) only.
  paid_as_of: '2026-12-10',
  statement_ref: null, paid: 4, left: 6, remaining: 6000, closed: false, closePeriods: 0, billed: 0, billedThisCycle: false, startsNextBill: false, ...over,
})

/** Statement day 10, the default statement of 10 Dec, imported on 12 Dec. */
const AT: MatchAt = { statementDay: 10, statementDate: '2026-12-10', today: new Date(2026, 11, 12, 12) }
const matchFor = (p: Parameters<typeof matchForAt>[0], i: InstallmentView | null, at: MatchAt = AT) => matchForAt(p, i, at)
const matchPlans = (p: Parameters<typeof matchPlansAt>[0], i: InstallmentView[], at: MatchAt = AT) => matchPlansAt(p, i, at)
const planRows = (s: Statement, views: ({ installments: InstallmentView[]; statement_day?: number } | null)[], today = AT.today) =>
  planRowsWith(s, views.map((v) => v && { statement_day: 10, ...v }), today)
const planChanges = (rows: Parameters<typeof planChangesAt>[0], ids: (string | null)[], date = '2026-12-10') => planChangesAt(rows, ids, date)
const ttb = statement('ttb', [
  line({ description: 'SC IPP PRINCIPLE 0001 006/010', amount: 3000, installment: { ref: '0001', period: 6, of: 10, part: 'principal' } }),
  line({ description: 'LOAN INSTALMENT INTEREST', amount: 500, installment: { ref: '0001', period: 6, of: 10, part: 'interest' } }),
  line({ description: 'SHOP', kind: 'purchase' }),
])
const [plan] = plansOf(ttb, 0)

describe('plansOf', () => {
  it('reads a plan with a ref and its interest', () => {
    expect(plansOf(ttb, 0)).toEqual([{ key: 'ttb:0001', name: 'SC IPP PRINCIPLE 0001', ref: '0001', period: 6, of: 10, principal: 3000, interest: 500, monthly: 3500, lines: [0, 1] }])
  })

  it('keeps two plans with the same name and no ref apart, and pairs interest by period and day', () => {
    const s = statement('cardx', [
      line({ description: 'Fake Transfer', amount: 2000, installment: { period: 8, of: 10, part: 'principal' } }),
      line({ description: 'Fake Transfer', amount: 2000, installment: { period: 3, of: 10, part: 'principal' } }),
      line({ description: 'IPP Interest 008/010', amount: 148, installment: { period: 8, of: 10, part: 'interest' } }),
    ])
    const plans = plansOf(s, 0)
    expect(plans.map((p) => [p.key, p.name, p.monthly, p.interest, p.lines])).toEqual([
      ['cardx:Fake Transfer:10:2026-05', 'Fake Transfer', 2148, 148, [0, 2]],
      ['cardx:Fake Transfer:10:2026-10', 'Fake Transfer', 2000, 0, [1]],
    ])
  })

  it('keeps the key of a plan with no ref the same next month, even when the amount changes', () => {
    const now = plansOf(statement('cardx', [line({ description: 'Fake Transfer', amount: 2000, installment: { period: 9, of: 10, part: 'principal' } })]), 0)
    const next = plansOf(statement('cardx', [line({ description: 'Fake Transfer', amount: 1999.5, installment: { period: 10, of: 10, part: 'principal' } })], '2027-01-10'), 0)
    expect(next[0].key).toBe(now[0].key)
  })

  it('tells apart two plans that would share a key', () => {
    const l = line({ description: 'Same', amount: 500, installment: { period: 2, of: 6, part: 'principal' } })
    expect(plansOf(statement('cardx', [l, l]), 0).map((p) => p.key)).toEqual(['cardx:Same:6:2026-11', 'cardx:Same:6:2026-11:2'])
  })

  it('leaves out installment lines with no period, and interest with no principal', () => {
    const s = statement('krungsri', [line({ description: 'PLAN' }), line({ description: 'IPP Interest 004/006', installment: { period: 4, of: 6, part: 'interest' } })])
    expect(plansOf(s, 0)).toEqual([])
  })

  it('does not pair interest of another ref', () => {
    const s = statement('uob', [
      line({ description: 'AAA MONTHLY PRIN 22/24', amount: 800, installment: { ref: 'AAA', period: 22, of: 24, part: 'principal' } }),
      line({ description: 'BBB MONTHLY INT 22/24', amount: 60, installment: { ref: 'BBB', period: 22, of: 24, part: 'interest' } }),
    ])
    expect(plansOf(s, 0)[0]).toMatchObject({ key: 'uob:AAA', name: 'AAA', monthly: 800 })
  })

  it('cleans names', () => {
    expect(planName('ABC1 MONTHLY PRIN 22/24')).toBe('ABC1')
    expect(planName('Cash Chill Chill via MIB 001/012')).toBe('Cash Chill Chill via MIB')
  })
})

describe('matchPlans', () => {
  it('matches by statement_ref even when the amount moved', () => {
    const [m] = matchPlans([plan], [view({ statement_ref: 'ttb:0001', monthly_amount: 9999 })])
    expect(m).toMatchObject({ status: 'update', target: 6, paidMonths: 6, on: true, mismatch: false })
    expect(m.inst?.id).toBe('i1')
  })

  it('matches by amount when exactly one open installment fits', () => {
    expect(matchPlans([plan], [view({ monthly_amount: 3500.4 })])[0]).toMatchObject({ status: 'update', on: true })
    expect(matchPlans([plan], [view({ monthly_amount: 3000 })])[0].status).toBe('update')
  })

  it('adds a new one when several fit, or none', () => {
    const several = matchPlans([plan], [view({ monthly_amount: 3500 }), view({ id: 'i2', monthly_amount: 3500 })])[0]
    expect(several).toMatchObject({ status: 'new', inst: null, on: true, target: 6, paidMonths: 5 })
    expect(matchPlans([plan], [view({ monthly_amount: 3500, total_months: 12 })])[0].status).toBe('new')
    expect(matchPlans([plan], [view({ monthly_amount: 3500, closed: true })])[0].status).toBe('new')
    expect(matchPlans([plan], [view({ monthly_amount: 3500, statement_ref: 'ttb:other' })])[0].status).toBe('new')
  })

  it('pairs one installment with one plan only', () => {
    const second = { ...plan, key: 'ttb:0002', ref: '0002' }
    const [a, b] = matchPlans([plan, second], [view({ monthly_amount: 3500 })])
    expect(a.inst?.id).toBe('i1')
    expect(b.status).toBe('new')
    expect(pairable([view({ monthly_amount: 3500 })], [a, b], 1)).toEqual([])
  })

  it('does not tick when the app counts more periods', () => {
    expect(matchPlans([plan], [view({ statement_ref: 'ttb:0001', paid: 7, paid_months: 7 })])[0]).toMatchObject({ status: 'over', on: false })
  })

  it('warns and does not tick when the number of periods differs', () => {
    expect(matchPlans([plan], [view({ statement_ref: 'ttb:0001', total_months: 12 })])[0]).toMatchObject({ status: 'update', mismatch: true, on: false })
  })

  it('says when the installment is paid off in the app', () => {
    expect(matchPlans([plan], [view({ statement_ref: 'ttb:0001', closed: true, paid: 10, left: 0 })])[0]).toMatchObject({ status: 'closed', on: false })
  })

  it('is already right when the same file comes again', () => {
    expect(matchPlans([plan], [view({ statement_ref: 'ttb:0001', paid: 6, paid_months: 6 })])[0]).toMatchObject({ status: 'ok', on: false })
  })
})

describe('matchFor: counting periods (JJ-117: the bill of the statement date holds the printed period)', () => {
  it('periods billed in the app count toward the printed period; only paid_months moves', () => {
    // Billed in the app on 10 Nov and 10 Dec: 6 printed = 4 + 2.
    expect(matchFor(plan, view({ statement_ref: 'ttb:0001', paid_months: 3, paid_as_of: '2026-11-09', paid: 5 }))).toMatchObject({ target: 6, paidMonths: 4, status: 'update' })
  })

  it('imported after a later statement date: the target moves on with it', () => {
    const late: MatchAt = { ...AT, today: new Date(2027, 0, 12, 12) }
    expect(matchFor(plan, view({ paid_months: 4, paid: 5 }), late)).toMatchObject({ target: 7, paidMonths: 6, status: 'update' })
    expect(matchFor(plan, view({ paid_months: 6, paid: 7 }), late)).toMatchObject({ target: 7, paidMonths: 6, status: 'ok' })
    expect(matchFor(plan, null, late)).toMatchObject({ status: 'new', target: 7, paidMonths: 5 })
  })

  it('closed periods count too', () => {
    expect(matchFor(plan, view({ paid_months: 1, closePeriods: 2, paid: 3 }))).toMatchObject({ target: 6, paidMonths: 4, status: 'update' })
  })

  it('never saves a negative paid_months when the app billed more than the printed period', () => {
    expect(matchFor({ ...plan, period: 1 }, view({ paid_as_of: '2026-10-09', paid: 3, paid_months: 0 }))).toMatchObject({ target: 3, paidMonths: 0, status: 'ok' })
  })

  it('starts a new one so that the statement\'s bill holds the printed period', () => {
    expect(matchFor({ ...plan, period: 1 }, null)).toMatchObject({ status: 'new', target: 1, paidMonths: 0 })
  })
})

describe('planRows and planChanges', () => {
  const s = statement('ttb', [
    line({ description: 'SC IPP PRINCIPLE 0001 006/010', amount: 3000, installment: { ref: '0001', period: 6, of: 10, part: 'principal' } }),
    line({ description: 'LOAN INSTALMENT INTEREST', amount: 500, installment: { ref: '0001', period: 6, of: 10, part: 'interest' } }),
    line({ description: 'SC IPP PRINCIPLE 0002 002/004', amount: 1000, installment: { ref: '0002', period: 2, of: 4, part: 'principal' } }),
  ])

  it('has no plans for a card not chosen', () => {
    expect(planRows(s, [null])).toEqual([])
  })

  it('adds new plans and moves paired ones', () => {
    const rows = planRows(s, [{ installments: [view({ statement_ref: 'ttb:0001' })] }])
    expect(rows.map((r) => [r.id, r.status, r.on])).toEqual([['0:p0', 'update', true], ['0:p1', 'new', true]])
    rows[1].name = '  ชื่อที่ตั้งเอง '
    expect(planChanges(rows, ['c1'])).toEqual({
      add: [{ card_id: 'c1', item_name: 'ชื่อที่ตั้งเอง', total_amount: 4000, monthly_amount: 1000, total_months: 4, paid_months: 1, paid_as_of: '2026-12-09', statement_ref: 'ttb:0002' }],
      update: [{ id: 'i1', patch: { paid_months: 6 } }],
    })
  })

  it('gives a paired installment the key when it has none', () => {
    const rows = planRows(s, [{ installments: [view({ monthly_amount: 3500 })] }])
    expect(planChanges(rows, ['c1']).update).toEqual([{ id: 'i1', patch: { paid_months: 6, statement_ref: 'ttb:0001' } }])
  })

  it('leaves out plans switched off, already right, or on a card not chosen', () => {
    const rows = planRows(s, [{ installments: [view({ statement_ref: 'ttb:0001', paid: 6, paid_months: 6 })] }])
    rows[1].on = false
    expect(planChanges(rows, ['c1'])).toEqual({ add: [], update: [] })
    expect(planChanges(planRows(s, [{ installments: [] }]), [null])).toEqual({ add: [], update: [] })
  })

  it('saves an "app counts more" plan only when switched on', () => {
    const rows = planRows(s, [{ installments: [view({ statement_ref: 'ttb:0001', paid: 7, paid_months: 7 })] }])
    rows[1].on = false
    expect(planChanges(rows, ['c1']).update).toEqual([])
    rows[0].on = true
    expect(planChanges(rows, ['c1']).update).toEqual([{ id: 'i1', patch: { paid_months: 6 } }])
  })
})

describe('JJ-21 edge cases: plansOf', () => {
  const principal = (over: Partial<StatementLine> = {}, inst = { period: 3, of: 10 }) =>
    line({ description: 'Fake Plan', amount: 1000, installment: { ...inst, part: 'principal' }, ...over })

  it('returns nothing for an empty card, a card with no plan lines, or a card index out of range', () => {
    expect(plansOf(statement('ttb', []), 0)).toEqual([])
    expect(plansOf(statement('ttb', [line({ kind: 'purchase' })]), 0)).toEqual([])
    expect(plansOf(statement('ttb', [principal()]), 5)).toEqual([])
  })

  it('keeps the no-ref key across a year rollover (period 1 and period 3 in January)', () => {
    expect(plansOf(statement('cardx', [principal({}, { period: 1, of: 6 })], '2027-01-10'), 0)[0].key).toBe('cardx:Fake Plan:6:2027-01')
    expect(plansOf(statement('cardx', [principal({}, { period: 3, of: 6 })], '2027-01-10'), 0)[0].key).toBe('cardx:Fake Plan:6:2026-11')
    expect(plansOf(statement('cardx', [principal({}, { period: 14, of: 24 })], '2027-01-31'), 0)[0].key).toBe('cardx:Fake Plan:24:2025-12')
  })

  it('gives the same no-ref key for the first period and the last period of one plan', () => {
    const first = plansOf(statement('cardx', [principal({}, { period: 1, of: 3 })], '2026-10-31'), 0)[0]
    const last = plansOf(statement('cardx', [principal({}, { period: 3, of: 3 })], '2026-12-31'), 0)[0]
    expect(last.key).toBe(first.key)
  })

  it('rounds decimal amounts and sums principal + interest without float drift', () => {
    const s = statement('uob', [
      line({ description: 'AAA MONTHLY PRIN 02/06', amount: 333.33, installment: { ref: 'AAA', period: 2, of: 6, part: 'principal' } }),
      line({ description: 'AAA MONTHLY INT 02/06', amount: 16.67, installment: { ref: 'AAA', period: 2, of: 6, part: 'interest' } }),
    ])
    expect(plansOf(s, 0)[0]).toMatchObject({ principal: 333.33, interest: 16.67, monthly: 350 })
    const s2 = statement('uob', [
      line({ description: 'BBB PRIN 02/06', amount: 0.1, installment: { ref: 'BBB', period: 2, of: 6, part: 'principal' } }),
      line({ description: 'BBB INT 02/06', amount: 0.2, installment: { ref: 'BBB', period: 2, of: 6, part: 'interest' } }),
    ])
    expect(plansOf(s2, 0)[0].monthly).toBe(0.3)
  })

  it('does not pair a no-ref interest line posted on another day', () => {
    const s = statement('cardx', [
      principal({ postDate: '2026-12-01' }, { period: 4, of: 10 }),
      line({ description: 'Interest', amount: 50, postDate: '2026-12-02', installment: { period: 4, of: 10, part: 'interest' } }),
    ])
    expect(plansOf(s, 0)).toMatchObject([{ interest: 0, monthly: 1000, lines: [0] }])
  })

  it('does not pair interest with a different number of periods', () => {
    const s = statement('cardx', [principal({}, { period: 4, of: 10 }), line({ description: 'Interest', amount: 50, installment: { period: 4, of: 12, part: 'interest' } })])
    expect(plansOf(s, 0)[0].interest).toBe(0)
  })

  it('gives each of two same-day same-period plans its own interest line', () => {
    const s = statement('cardx', [
      principal({ description: 'One' }, { period: 4, of: 10 }),
      principal({ description: 'Two' }, { period: 4, of: 10 }),
      line({ description: 'Interest', amount: 10, installment: { period: 4, of: 10, part: 'interest' } }),
      line({ description: 'Interest', amount: 20, installment: { period: 4, of: 10, part: 'interest' } }),
    ])
    expect(plansOf(s, 0).map((p) => [p.interest, p.lines])).toEqual([[10, [0, 2]], [20, [1, 3]]])
  })

  it('reads plans of the card asked for only', () => {
    const s: Statement = { ...statement('ttb', [principal()]), cards: [{ last4: '1111', previousBalance: null, totalBalance: 0, balanceChecks: null, lines: [principal()] }, { last4: '2222', previousBalance: null, totalBalance: 0, balanceChecks: null, lines: [] }] }
    expect(plansOf(s, 0)).toHaveLength(1)
    expect(plansOf(s, 1)).toEqual([])
  })

  it('keeps a plan with a zero principal (a free first period) at monthly 0', () => {
    expect(plansOf(statement('ttb', [principal({ amount: 0 })]), 0)[0].monthly).toBe(0)
  })
})

describe('JJ-21 edge cases: planName', () => {
  it('falls back to the description when only bank words are left', () => {
    expect(planName('MONTHLY PRIN 01/12')).toBe('MONTHLY PRIN 01/12')
    expect(planName('  INT  ')).toBe('INT')
  })

  it('does not strip bank words inside other words', () => {
    expect(planName('PRINTER SHOP 003/010')).toBe('PRINTER SHOP')
  })
})

describe('JJ-21 edge cases: matchPlans', () => {
  it('matches by amount at exactly 1 baht apart but not beyond', () => {
    expect(matchPlans([plan], [view({ monthly_amount: 3501 })])[0].inst?.id).toBe('i1')
    expect(matchPlans([plan], [view({ monthly_amount: 3501.01 })])[0].status).toBe('new')
    expect(matchPlans([plan], [view({ monthly_amount: 2999 })])[0].inst?.id).toBe('i1')
    expect(matchPlans([plan], [view({ monthly_amount: 2998.99 })])[0].status).toBe('new')
  })

  it('prefers the statement_ref installment over an amount match', () => {
    const [m] = matchPlans([plan], [view({ id: 'by-amount', monthly_amount: 3500 }), view({ id: 'by-ref', statement_ref: 'ttb:0001', monthly_amount: 1 })])
    expect(m.inst?.id).toBe('by-ref')
  })

  it('does not take an installment by amount when another plan owns it by ref, even if listed first', () => {
    const other = { ...plan, key: 'ttb:0002', ref: '0002' }
    const [a, b] = matchPlans([plan, other], [view({ id: 'x', statement_ref: 'ttb:0002', monthly_amount: 3500 })])
    expect(a.status).toBe('new')
    expect(b.inst?.id).toBe('x')
  })

  it('pairs one installment to one plan when two plans have the same amount (first plan wins)', () => {
    const second = { ...plan, key: 'ttb:0002', ref: '0002' }
    const [a, b] = matchPlans([plan, second], [view({ monthly_amount: 3500 })])
    expect([a.status, b.status]).toEqual(['update', 'new'])
  })

  it('pairs two same-name no-ref plans with two ref-tagged installments separately', () => {
    const s = statement('cardx', [
      line({ description: 'Fake Transfer', amount: 2000, installment: { period: 8, of: 10, part: 'principal' } }),
      line({ description: 'Fake Transfer', amount: 2000, installment: { period: 3, of: 10, part: 'principal' } }),
    ])
    const [p1, p2] = plansOf(s, 0)
    const [a, b] = matchPlans([p1, p2], [view({ id: 'late', statement_ref: p2.key, paid: 3, paid_months: 3 }), view({ id: 'early', statement_ref: p1.key, paid: 8, paid_months: 8 })])
    expect([a.inst?.id, a.status, b.inst?.id, b.status]).toEqual(['early', 'ok', 'late', 'ok'])
  })

  it('does not match an installment that already has another plan key by amount', () => {
    expect(matchPlans([plan], [view({ statement_ref: 'ttb:9999', monthly_amount: 3500 })])[0].status).toBe('new')
  })

  it('returns nothing for no plans, and all new for no installments', () => {
    expect(matchPlans([], [view()])).toEqual([])
    expect(matchPlans([plan, { ...plan, key: 'ttb:2' }], []).map((m) => m.status)).toEqual(['new', 'new'])
  })

  it('shows closed (not update) for a closed installment even with fewer periods than the plan', () => {
    expect(matchPlans([plan], [view({ statement_ref: 'ttb:0001', closed: true, paid: 3, paid_months: 3 })])[0]).toMatchObject({ status: 'closed', on: false })
  })

  it('shows mismatch and does not tick when of differs even for a ref match that needs an update', () => {
    const m = matchPlans([plan], [view({ statement_ref: 'ttb:0001', total_months: 6, paid: 1, paid_months: 1 })])[0]
    expect(m).toMatchObject({ mismatch: true, on: false })
    // target is capped at the app's number of periods
    expect(m.target).toBe(6)
  })
})

describe('JJ-21 edge cases: matchFor counting rule', () => {
  it('subtracts periods billed in the app: 2 billed (10 Nov, 10 Dec), so paid_months becomes 4', () => {
    expect(matchFor(plan, view({ paid_as_of: '2026-11-09', paid: 4, paid_months: 2 }))).toMatchObject({ target: 6, paidMonths: 4, status: 'update' })
  })

  it('never saves a negative paid_months when the app billed more periods than the bill target', () => {
    const m = matchFor({ ...plan, period: 2 }, view({ paid_as_of: '2026-10-09', paid: 6, paid_months: 3 }))
    expect(m).toMatchObject({ target: 3, paidMonths: 0, status: 'over' })
  })

  it('caps the target and paid_months at the number of periods of the installment', () => {
    expect(matchFor({ ...plan, period: 12, of: 12 }, view({ paid: 10, paid_months: 10 }))).toMatchObject({ target: 10, paidMonths: 10 })
    expect(matchFor({ ...plan, period: 12, of: 12 }, view({ paid: 4, paid_months: 4 })).target).toBe(10)
  })

  it('period 1 on a plan with nothing paid targets 1', () => {
    expect(matchFor({ ...plan, period: 1 }, view({ paid: 0, paid_months: 0 }))).toMatchObject({ target: 1, paidMonths: 1, status: 'update' })
  })

  it('a new plan at the last period saves of - 1 and shows of', () => {
    expect(matchFor({ ...plan, period: 10, of: 10 }, null)).toMatchObject({ target: 10, paidMonths: 9 })
  })

  it('a new plan with a nonsense period 0 never goes negative', () => {
    expect(matchFor({ ...plan, period: 0 }, null)).toMatchObject({ paidMonths: 0 })
  })

  it('same file again: ok, nothing to change', () => {
    expect(matchFor(plan, view({ statement_ref: 'ttb:0001', paid: 6, paid_months: 6 }))).toMatchObject({ status: 'ok', on: false })
  })
})

describe('JJ-21 edge cases: planChanges', () => {
  const s = statement('ttb', [
    line({ description: 'PLAN A 003/010', amount: 333.33, installment: { ref: 'A', period: 3, of: 10, part: 'principal' } }),
    line({ description: 'PLAN A INT', amount: 16.67, installment: { ref: 'A', period: 3, of: 10, part: 'interest' } }),
  ])

  it('saves decimals: monthly = principal + interest, total = monthly x periods rounded to 2 places', () => {
    const rows = planRows(s, [{ installments: [] }])
    expect(planChanges(rows, ['c1']).add).toEqual([{ card_id: 'c1', item_name: 'PLAN A', total_amount: 3500, monthly_amount: 350, total_months: 10, paid_months: 2, paid_as_of: '2026-12-09', statement_ref: 'ttb:A' }])
  })

  it('falls back to the plan name when the edited name is blank', () => {
    const rows = planRows(s, [{ installments: [] }])
    rows[0].name = '   '
    expect(planChanges(rows, ['c1']).add[0].item_name).toBe('PLAN A')
  })

  it('does not add a plan that costs nothing a period, and does not count it as chosen', () => {
    const rows = planRows(statement('ttb', [line({ description: 'FREE', amount: 0, installment: { ref: 'F', period: 1, of: 3, part: 'principal' } })]), [{ installments: [] }])
    expect(planChanges(rows, ['c1'])).toEqual({ add: [], update: [] })
    expect(rows[0]).toMatchObject({ status: 'new', on: true })
    expect(planChosen(rows[0])).toBe(false)
  })

  it('does not resave a statement_ref that is already this plan key', () => {
    const rows = planRows(s, [{ installments: [view({ statement_ref: 'ttb:A', paid: 1, paid_months: 1 })] }])
    expect(planChanges(rows, ['c1']).update).toEqual([{ id: 'i1', patch: { paid_months: 3 } }])
  })

  it('never saves a closed or ok row even when switched on', () => {
    const rows = planRows(s, [{ installments: [view({ statement_ref: 'ttb:A', closed: true })] }])
    rows[0].on = true
    expect(planChanges(rows, ['c1'])).toEqual({ add: [], update: [] })
    const ok = planRows(s, [{ installments: [view({ statement_ref: 'ttb:A', paid: 3, paid_months: 3 })] }])
    ok[0].on = true
    expect(planChanges(ok, ['c1'])).toEqual({ add: [], update: [] })
  })

  it('saves a mismatched row only when the user switches it on, and caps periods to the app total', () => {
    const rows = planRows(s, [{ installments: [view({ statement_ref: 'ttb:A', total_months: 2, paid: 0, paid_months: 0 })] }])
    expect(rows[0]).toMatchObject({ mismatch: true, on: false })
    expect(planChanges(rows, ['c1']).update).toEqual([])
    rows[0].on = true
    expect(planChanges(rows, ['c1']).update).toEqual([{ id: 'i1', patch: { paid_months: 2 } }])
  })

  it('numbers rows per card and keeps each plan on its own card', () => {
    const two: Statement = {
      ...s,
      cards: [s.cards[0], { ...s.cards[0], last4: '2222' }],
    }
    const rows = planRows(two, [{ installments: [] }, { installments: [] }])
    expect(rows.map((r) => [r.id, r.card])).toEqual([['0:p0', 0], ['1:p0', 1]])
    expect(planChanges(rows, ['c1', 'c2']).add.map((a) => a.card_id)).toEqual(['c1', 'c2'])
    expect(planChanges(rows, ['c1', null]).add.map((a) => a.card_id)).toEqual(['c1'])
  })
})

describe('JJ-117: plans billed in the app before the statement is imported', () => {
  // Statement day 25, imported 26 Dec. Fake data.
  const dec = statement('ttb', ttb.cards[0].lines, '2026-12-25')
  const DEC26 = new Date(2026, 11, 26, 12)
  // Billed in the app on 25 Nov and 25 Dec.
  const inst = view({ statement_ref: 'ttb:0001', paid_as_of: '2026-11-24', paid: 5, paid_months: 3 })
  const rows = (v: InstallmentView) => planRows(dec, [{ installments: [v], statement_day: 25 }], DEC26)

  it('the printed 6/10 sets paid_months so the 25 Dec bill holds period 6; the anchor stays', () => {
    expect(rows(inst)[0]).toMatchObject({ target: 6, paidMonths: 4, status: 'update' })
    expect(planChanges(rows(inst), ['c1'], '2026-12-25').update).toEqual([{ id: 'i1', patch: { paid_months: 4 } }])
  })

  it('imported again once saved: ok, nothing to change', () => {
    const saved = { ...inst, paid_months: 4, paid: 6 }
    expect(rows(saved)[0]).toMatchObject({ target: 6, status: 'ok', on: false })
    expect(planChanges(rows(saved), ['c1'], '2026-12-25')).toEqual({ add: [], update: [] })
  })

  it('a new plan from this statement shows the printed period and is billed from the day before it', () => {
    const [row] = planRows(dec, [{ installments: [], statement_day: 25 }], DEC26)
    expect(row).toMatchObject({ status: 'new', target: 6, paidMonths: 5 })
    expect(planChanges([row], ['c1'], '2026-12-25').add[0]).toMatchObject({ paid_months: 5, paid_as_of: '2026-12-24' })
  })
})

describe('JJ-117: a printed date a few days off the card\'s statement day', () => {
  // Card statement day 5; the bank prints 7 Dec (or 3 Dec) with period 3/10.
  it.each(['2026-12-07', '2026-12-03'])('printed %s: anchored the day before the card\'s 5 Dec cut, so that bill holds period 3', (printed) => {
    const s = statement('ttb', [line({ description: 'PLAN B 003/010', amount: 1000, installment: { ref: 'B', period: 3, of: 10, part: 'principal' } })], printed)
    const [row] = planRows(s, [{ installments: [], statement_day: 5 }], new Date(2026, 11, 8, 12))
    expect(row).toMatchObject({ status: 'new', target: 3, paidMonths: 2 })
    expect(planChanges([row], ['c1'], printed).add[0]).toMatchObject({ paid_months: 2, paid_as_of: '2026-12-04' })
    // An existing plan billed in the app on 5 Dec: that period counts toward the printed 3.
    const inst = view({ statement_ref: 'ttb:B', paid_as_of: '2026-12-04', paid_months: 1, paid: 2 })
    expect(matchFor(row.plan, inst, { statementDay: 5, statementDate: printed, today: new Date(2026, 11, 8, 12) })).toMatchObject({ target: 3, paidMonths: 2 })
  })
})

describe('planChanges: keeping the plan key', () => {
  const s = statement('ttb', [line({ description: 'PLAN A 003/010', amount: 1000, installment: { ref: 'A', period: 3, of: 10, part: 'principal' } })])

  it('saves the key of an ok plan paired by amount, as a ref-only update not counted as moved', () => {
    const rows = planRows(s, [{ installments: [view({ monthly_amount: 1000, paid: 3, paid_months: 3 })] }])
    expect(rows[0]).toMatchObject({ status: 'ok', on: false })
    expect(planChosen(rows[0])).toBe(false)
    const changes = planChanges(rows, ['c1'])
    expect(changes).toEqual({ add: [], update: [{ id: 'i1', patch: { statement_ref: 'ttb:A' } }] })
    expect(movedCount(changes)).toBe(0)
  })

  it('does not save a ref-only update for an ok plan on a card not chosen', () => {
    const rows = planRows(s, [{ installments: [view({ monthly_amount: 1000, paid: 3, paid_months: 3 })] }])
    expect(planChanges(rows, [null])).toEqual({ add: [], update: [] })
  })

  it('overwrites another plan key when the user pairs by hand', () => {
    const [row] = planRows(s, [{ installments: [] }])
    const other = view({ statement_ref: 'ttb:OLD', paid: 1, paid_months: 1 })
    const paired = { ...row, ...matchFor(row.plan, other) }
    const changes = planChanges([paired], ['c1'])
    expect(changes.update).toEqual([{ id: 'i1', patch: { paid_months: 3, statement_ref: 'ttb:A' } }])
    expect(movedCount(changes)).toBe(1)
    // Already right by hand: the key still moves over.
    const ok = { ...row, ...matchFor(row.plan, view({ statement_ref: 'ttb:OLD', paid: 3, paid_months: 3 })) }
    expect(planChanges([ok], ['c1']).update).toEqual([{ id: 'i1', patch: { statement_ref: 'ttb:A' } }])
  })
})
