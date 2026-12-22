// JJ-21: installments and a card added from a statement save with the import. All data is made up.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CreditCard, Installment } from '../types/database'

vi.mock('../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../services/transactionService', () => ({ addTransactions: vi.fn(async () => {}) }))
vi.mock('../services/cardService', () => ({ addCard: vi.fn(async () => {}), updateCard: vi.fn(async () => {}), sortCards: (c: unknown[]) => c }))
vi.mock('../services/installmentService', () => ({ addInstallments: vi.fn(async () => {}), updateInstallment: vi.fn(async () => {}) }))
vi.stubGlobal('window', globalThis)

const { importStatement, saveCard, useData } = await import('./data')
const { useUi } = await import('./ui')
const installmentService = await import('../services/installmentService')
const { cardView } = await import('../lib/calculators')
const { buildRows, normalFromStatement } = await import('../lib/statement/match')
const { matchPlans, plansOf } = await import('../lib/statement/installments')
const { cardDraftFrom } = await import('../lib/statement/newCard')
type Statement = import('../lib/statement/types').Statement
type StatementLine = import('../lib/statement/types').StatementLine

const today = new Date(2026, 11, 20, 12)
const line = (over: Partial<StatementLine>): StatementLine => ({ txDate: '2026-12-01', postDate: '2026-12-01', description: 'FAKE SHOP', amount: 1000, kind: 'purchase', ...over })
const statement: Statement = {
  fingerprint: 'fp-fake', bank: 'ttb', statementDate: '2026-12-10', dueDate: '2026-12-28', creditLimit: 50000,
  cards: [{
    last4: '9999', previousBalance: null, totalBalance: 6500, balanceChecks: null,
    lines: [
      line({}),
      line({ description: 'FAKE CAFE', amount: 2000 }),
      line({ description: 'SC IPP PRINCIPLE 0001 006/010', amount: 3000, kind: 'installment', installment: { ref: '0001', period: 6, of: 10, part: 'principal' } }),
      line({ description: 'LOAN INSTALMENT INTEREST', amount: 500, kind: 'installment', installment: { ref: '0001', period: 6, of: 10, part: 'interest' } }),
    ],
  }],
}
const card: CreditCard = {
  id: 'c1', user_id: 'u', bank_name: 'TTB', card_name: 'บัตรสมมติ', last_four_digits: '9999', card_color: '#000', credit_limit: 50000, initial_balance: 0,
  interest_rate: 16, statement_day: 10, due_day: 28, is_pinned: false, sort_order: 1, limit_group: null, created_at: '',
}
const old: Installment = { id: 'i1', user_id: 'u', card_id: 'c1', item_name: 'ทีวีสมมติ', total_amount: 35000, monthly_amount: 3500, total_months: 10, paid_months: 3, created_at: '' }

const view = (id: string) => {
  const d = useData.getState()
  return cardView(d.cards.find((c) => c.id === id)!, d.installments, [], d.transactions, today)
}

beforeEach(() => {
  vi.clearAllMocks()
  useUi.setState({ today })
  useData.setState({ cards: [card], installments: [old], transactions: [], subscriptions: [], loans: [], accounts: [], categories: [], user: { id: 'u' } as never, status: 'ready' } as never)
})

describe('importStatement with installments', () => {
  it('adds new ones and moves periods paid, with the rows', async () => {
    const count = await importStatement({
      fingerprint: 'fp-fake', statementDate: '2026-12-10', rows: buildRows(statement, [view('c1')], { transactions: [], subscriptions: [], custom: [] }), cardIds: ['c1'], normals: new Map(),
      installments: {
        add: [{ card_id: 'c1', item_name: 'แผนใหม่', total_amount: 10000, monthly_amount: 1000, total_months: 10, paid_months: 2, statement_ref: 'ttb:0002' }],
        update: [{ id: 'i1', patch: { paid_months: 5, statement_ref: 'ttb:0001' } }],
      },
    })
    expect(count).toBe(2)
    const insts = useData.getState().installments
    expect(insts.find((i) => i.id === 'i1')).toMatchObject({ paid_months: 5, statement_ref: 'ttb:0001', item_name: 'ทีวีสมมติ', monthly_amount: 3500 })
    expect(insts.find((i) => i.statement_ref === 'ttb:0002')).toMatchObject({ card_id: 'c1', paid_months: 2 })
    expect(installmentService.addInstallments).toHaveBeenCalledTimes(1)
    expect(installmentService.updateInstallment).toHaveBeenCalledWith('i1', { paid_months: 5, statement_ref: 'ttb:0001' })
  })

  it('takes everything back when saving fails', async () => {
    vi.mocked(installmentService.addInstallments).mockRejectedValueOnce(new Error('offline'))
    const count = await importStatement({
      fingerprint: 'fp-fake', statementDate: '2026-12-10', rows: buildRows(statement, [view('c1')], { transactions: [], subscriptions: [], custom: [] }), cardIds: ['c1'], normals: new Map([['c1', 100]]),
      installments: { add: [{ card_id: 'c1', item_name: 'แผนใหม่', total_amount: 10000, monthly_amount: 1000, total_months: 10, paid_months: 2 }], update: [{ id: 'i1', patch: { paid_months: 5 } }] },
    })
    expect(count).toBeNull()
    const d = useData.getState()
    expect(d.transactions).toEqual([])
    expect(d.installments).toEqual([old])
    expect(d.cards).toEqual([card])
  })

  it('a card added from the statement ends up at the statement balance, not counted twice', async () => {
    useData.setState({ cards: [], installments: [] })
    const draft = cardDraftFrom(statement, 0, [null])
    const id = await saveCard(null, {
      bank_name: draft.bank, card_name: draft.name, last_four_digits: draft.last4, card_color: draft.color, credit_limit: draft.limit!, initial_balance: draft.balance,
      interest_rate: 16, statement_day: draft.statementDay, due_day: draft.dueDay!, is_pinned: false,
    }, null)
    expect(id).toBeTruthy()
    const fresh = view(id!)
    const rows = buildRows(statement, [fresh], { transactions: [], subscriptions: [], custom: [] })
    const matches = matchPlans(plansOf(statement, 0), fresh.installments)
    expect(matches.map((m) => m.status)).toEqual(['new'])
    const m = matches[0]
    await importStatement({
      fingerprint: statement.fingerprint, statementDate: statement.statementDate, rows, cardIds: [id!],
      normals: new Map([[id!, normalFromStatement(statement, 0, fresh, [], true)]]),
      installments: { add: [{ card_id: id!, item_name: m.plan.name, total_amount: m.plan.monthly * m.plan.of, monthly_amount: m.plan.monthly, total_months: m.plan.of, paid_months: m.paidMonths, statement_ref: m.plan.key }], update: [] },
    })
    const after = view(id!)
    expect(after.normal).toBe(3000)
    expect(after.remaining).toBe(6500)
    expect(after.installments[0]).toMatchObject({ paid: 5, left: 5, remaining: 17500 })
    // The same file again: the plan is already right.
    expect(matchPlans(plansOf(statement, 0), after.installments)[0].status).toBe('ok')
  })
})
