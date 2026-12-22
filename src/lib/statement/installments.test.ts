import { describe, expect, it } from 'vitest'
import type { InstallmentView } from '../calculators'
import { matchFor, matchPlans, pairable, planChanges, planName, planRows, plansOf } from './installments'
import type { Statement, StatementBank, StatementLine } from './types'

// Fake lines only.
const line = (over: Partial<StatementLine>): StatementLine => ({ txDate: '2026-12-01', postDate: '2026-12-01', description: 'X', amount: 100, kind: 'installment', ...over })
const statement = (bank: StatementBank, lines: StatementLine[], statementDate = '2026-12-10'): Statement => ({
  fingerprint: 'fp', bank, statementDate, cards: [{ last4: '1234', previousBalance: null, totalBalance: 0, balanceChecks: null, lines }],
})
const view = (over: Partial<InstallmentView> = {}): InstallmentView => ({
  id: 'i1', user_id: 'u', card_id: 'c1', item_name: 'TV', total_amount: 10000, monthly_amount: 1000, total_months: 10, paid_months: 4, created_at: '',
  statement_ref: null, paid: 4, left: 6, remaining: 6000, closed: false, paidThisMonth: false, undoTxId: null, ...over,
})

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
    expect(m).toMatchObject({ status: 'update', target: 5, paidMonths: 5, on: true, mismatch: false })
    expect(m.inst?.id).toBe('i1')
  })

  it('matches by amount when exactly one open installment fits', () => {
    expect(matchPlans([plan], [view({ monthly_amount: 3500.4 })])[0]).toMatchObject({ status: 'update', on: true })
    expect(matchPlans([plan], [view({ monthly_amount: 3000 })])[0].status).toBe('update')
  })

  it('adds a new one when several fit, or none', () => {
    const several = matchPlans([plan], [view({ monthly_amount: 3500 }), view({ id: 'i2', monthly_amount: 3500 })])[0]
    expect(several).toMatchObject({ status: 'new', inst: null, on: true, target: 5, paidMonths: 5 })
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
    expect(matchPlans([plan], [view({ statement_ref: 'ttb:0001', paid: 5, paid_months: 5 })])[0]).toMatchObject({ status: 'ok', on: false })
  })
})

describe('matchFor: counting periods', () => {
  it('keeps periods paid in the app', () => {
    expect(matchFor(plan, view({ statement_ref: 'ttb:0001', paid_months: 2, paid: 4 }))).toMatchObject({ target: 5, paidMonths: 3, status: 'update' })
  })

  it('counts this period as paid when this month was paid in the app', () => {
    expect(matchFor(plan, view({ paidThisMonth: true, paid: 6, paid_months: 4 }))).toMatchObject({ target: 6, paidMonths: 4, status: 'ok' })
    expect(matchFor(plan, view({ paidThisMonth: true, paid: 5, paid_months: 4 }))).toMatchObject({ target: 6, paidMonths: 5, status: 'update' })
  })

  it('never goes below 0', () => {
    expect(matchFor({ ...plan, period: 1 }, view({ paid: 3, paid_months: 0 }))).toMatchObject({ target: 0, paidMonths: 0, status: 'over' })
  })

  it('starts a new one at the period before this bill', () => {
    expect(matchFor({ ...plan, period: 1 }, null)).toMatchObject({ status: 'new', target: 0, paidMonths: 0 })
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
      add: [{ card_id: 'c1', item_name: 'ชื่อที่ตั้งเอง', total_amount: 4000, monthly_amount: 1000, total_months: 4, paid_months: 1, statement_ref: 'ttb:0002' }],
      update: [{ id: 'i1', patch: { paid_months: 5 } }],
    })
  })

  it('gives a paired installment the key when it has none', () => {
    const rows = planRows(s, [{ installments: [view({ monthly_amount: 3500 })] }])
    expect(planChanges(rows, ['c1']).update).toEqual([{ id: 'i1', patch: { paid_months: 5, statement_ref: 'ttb:0001' } }])
  })

  it('leaves out plans switched off, already right, or on a card not chosen', () => {
    const rows = planRows(s, [{ installments: [view({ statement_ref: 'ttb:0001', paid: 5, paid_months: 5 })] }])
    rows[1].on = false
    expect(planChanges(rows, ['c1'])).toEqual({ add: [], update: [] })
    expect(planChanges(planRows(s, [{ installments: [] }]), [null])).toEqual({ add: [], update: [] })
  })

  it('saves an "app counts more" plan only when switched on', () => {
    const rows = planRows(s, [{ installments: [view({ statement_ref: 'ttb:0001', paid: 7, paid_months: 7 })] }])
    rows[1].on = false
    expect(planChanges(rows, ['c1']).update).toEqual([])
    rows[0].on = true
    expect(planChanges(rows, ['c1']).update).toEqual([{ id: 'i1', patch: { paid_months: 5 } }])
  })
})
