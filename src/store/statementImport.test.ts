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
const cardService = await import('../services/cardService')
const { cardView } = await import('../lib/calculators')
const { buildRows, normalFromStatement } = await import('../lib/statement/match')
const { matchPlans, planChanges, planRows, plansOf } = await import('../lib/statement/installments')
const { cycleView } = await import('../lib/billingCycle')
const { cardDraftFrom, cardRowFrom } = await import('../lib/statement/newCard')
const { limitPools } = await import('../lib/calculators')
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
const old: Installment = { id: 'i1', user_id: 'u', card_id: 'c1', item_name: 'ทีวีสมมติ', total_amount: 35000, monthly_amount: 3500, total_months: 10, paid_months: 3, created_at: '', paid_as_of: '2026-12-10' }
/** The default statement's card and date, imported on `today` (JJ-117). */
const AT = { statementDay: 10, statementDate: '2026-12-10', today }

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
    const plans = planRows(statement, [fresh], today)
    expect(plans.map((m) => m.status)).toEqual(['new'])
    await importStatement({
      fingerprint: statement.fingerprint, statementDate: statement.statementDate, rows, cardIds: [id!],
      normals: new Map([[id!, normalFromStatement(statement, 0, fresh, [])]]),
      installments: planChanges(plans, [id!], statement.statementDate),
    })
    const after = view(id!)
    // JJ-117: the printed period 6 is a charge of the 10 Dec bill, so it is in normal; 4 periods are left.
    expect(after.normal).toBe(6500)
    expect(after.remaining).toBe(6500)
    expect(after.installments[0]).toMatchObject({ paid: 6, left: 4, remaining: 14000 })
    expect(after.owed).toBe(3000 + 3500 + 14000)
    const d = useData.getState()
    expect(cycleView(after, d.transactions, today)).toMatchObject({ bill: 6500, billedInstallments: 3500 })
    // The same file again: the plan is already right.
    expect(matchPlans(plansOf(statement, 0), after.installments, AT)[0].status).toBe('ok')
  })
})

describe('JJ-21 edge cases: importStatement', () => {
  const noRows = { transactions: [], subscriptions: [], custom: [] }
  const base = () => ({ fingerprint: 'fp-fake', statementDate: '2026-12-10', rows: [], cardIds: ['c1'], normals: new Map<string, number>() })

  it('saves with only installments ticked (no rows) and reports 0 rows, not a failure', async () => {
    const count = await importStatement({ ...base(), installments: { add: [], update: [{ id: 'i1', patch: { paid_months: 5 } }] } })
    expect(count).toBe(0)
    expect(useData.getState().installments[0].paid_months).toBe(5)
    expect(installmentService.updateInstallment).toHaveBeenCalledWith('i1', { paid_months: 5 })
    expect(installmentService.addInstallments).not.toHaveBeenCalled()
  })

  it('does nothing to installments when none are given', async () => {
    await importStatement(base())
    expect(useData.getState().installments).toEqual([old])
    expect(installmentService.addInstallments).not.toHaveBeenCalled()
    expect(installmentService.updateInstallment).not.toHaveBeenCalled()
  })

  it('skips an installment for a card that is not in the app, and an update of an unknown id', async () => {
    await importStatement({
      ...base(),
      installments: { add: [{ card_id: 'ghost', item_name: 'x', total_amount: 100, monthly_amount: 10, total_months: 10, paid_months: 0 }], update: [{ id: 'nope', patch: { paid_months: 1 } }] },
    })
    expect(useData.getState().installments).toEqual([old])
    expect(installmentService.addInstallments).not.toHaveBeenCalled()
    expect(installmentService.updateInstallment).not.toHaveBeenCalled()
  })

  it('puts the old paid_months back when an update fails after the add went through', async () => {
    // Rows from the database always carry statement_ref (null when unset); a row with no key would keep the new one on rollback.
    const fromDb = { ...old, statement_ref: null }
    useData.setState({ installments: [fromDb] })
    vi.mocked(installmentService.updateInstallment).mockRejectedValueOnce(new Error('offline'))
    const count = await importStatement({
      ...base(),
      installments: { add: [{ card_id: 'c1', item_name: 'แผนใหม่', total_amount: 10000, monthly_amount: 1000, total_months: 10, paid_months: 2 }], update: [{ id: 'i1', patch: { paid_months: 9, statement_ref: 'ttb:0001' } }] },
    })
    expect(count).toBeNull()
    expect(useData.getState().installments).toEqual([fromDb])
  })

  it('takes back the ticked rows and the card balance patch when an installment save fails', async () => {
    vi.mocked(installmentService.addInstallments).mockRejectedValueOnce(new Error('offline'))
    const rows = buildRows(statement, [view('c1')], noRows).map((r) => ({ ...r, on: true }))
    const count = await importStatement({
      ...base(), rows, normals: new Map([['c1', 777]]),
      installments: { add: [{ card_id: 'c1', item_name: 'แผนใหม่', total_amount: 1000, monthly_amount: 100, total_months: 10, paid_months: 0 }], update: [] },
    })
    expect(count).toBeNull()
    expect(useData.getState().transactions).toEqual([])
    expect(useData.getState().cards).toEqual([card])
  })

  it('a card added from the statement stays in the app when the import itself fails', async () => {
    useData.setState({ cards: [], installments: [] })
    const draft = cardDraftFrom(statement, 0, [null])
    const id = await saveCard(null, { bank_name: draft.bank, card_name: draft.name, last_four_digits: draft.last4, card_color: draft.color, credit_limit: 50000, initial_balance: draft.balance, interest_rate: 16, statement_day: 10, due_day: 28, is_pinned: false }, null)
    vi.mocked(installmentService.addInstallments).mockRejectedValueOnce(new Error('offline'))
    const count = await importStatement({ ...base(), cardIds: [id!], installments: { add: [{ card_id: id!, item_name: 'x', total_amount: 100, monthly_amount: 10, total_months: 10, paid_months: 0 }], update: [] } })
    expect(count).toBeNull()
    expect(useData.getState().cards.map((c) => c.id)).toEqual([id])
  })

  it('imports the same file twice: the second time every plan is ok and nothing is left to save', async () => {
    const plansNow = () => matchPlans(plansOf(statement, 0), view('c1').installments, AT)
    const first = plansNow()
    expect(first.map((m) => [m.status, m.paidMonths])).toEqual([['update', 6]])
    await importStatement({ ...base(), installments: { add: [], update: [{ id: first[0].inst!.id, patch: { paid_months: first[0].paidMonths, statement_ref: first[0].plan.key } }] } })
    expect(plansNow().map((m) => m.status)).toEqual(['ok'])
  })

  it('next month the plan is found by statement_ref although the amount changed (last period remainder)', async () => {
    const [m] = matchPlans(plansOf(statement, 0), view('c1').installments, AT)
    await importStatement({ ...base(), installments: { add: [], update: [{ id: m.inst!.id, patch: { paid_months: m.paidMonths, statement_ref: m.plan.key } }] } })
    const next: Statement = {
      ...statement, statementDate: '2027-01-10',
      cards: [{ ...statement.cards[0], lines: [line({ description: 'SC IPP PRINCIPLE 0001 007/010', amount: 2999.5, kind: 'installment', installment: { ref: '0001', period: 7, of: 10, part: 'principal' } })] }],
    }
    // Imported on 12 Jan: the plan moved on to 7 with the 10 Jan statement date already.
    const jan12 = new Date(2027, 0, 12, 12)
    const d = useData.getState()
    const insts = cardView(card, d.installments, [], d.transactions, jan12).installments
    const [m2] = matchPlans(plansOf(next, 0), insts, { statementDay: 10, statementDate: next.statementDate, today: jan12 })
    expect(m2).toMatchObject({ status: 'ok', target: 7, paidMonths: 6 })
    expect(m2.inst?.id).toBe('i1')
  })

  it('subtracts a period billed in the app so it is not counted twice', async () => {
    // 3 from paid_months + 1 billed in the app on 10 Dec: the bank prints 6 on that bill, so paid_months becomes 5.
    const i = { ...old, statement_ref: 'ttb:0001', paid_as_of: '2026-12-09' }
    useData.setState({ installments: [i] })
    const v = view('c1').installments[0]
    expect(v.paid).toBe(4)
    expect(matchPlans(plansOf(statement, 0), [v], AT)[0]).toMatchObject({ target: 6, paidMonths: 5, status: 'update' })
  })

  it('a second UOB card added from the statement shares the limit of the first', async () => {
    useData.setState({ cards: [], installments: [] })
    const uob: Statement = { ...statement, bank: 'uob', creditLimit: 90000, cards: [{ ...statement.cards[0], last4: '1111', lines: [] }, { ...statement.cards[0], last4: '2222', lines: [] }] }
    const input = (d: ReturnType<typeof cardDraftFrom>) => ({ bank_name: d.bank, card_name: d.name, last_four_digits: d.last4, card_color: d.color, credit_limit: d.limit!, initial_balance: d.balance, interest_rate: 16, statement_day: d.statementDay, due_day: d.dueDay!, is_pinned: false })
    const first = await saveCard(null, input(cardDraftFrom(uob, 0, [null, null])), null)
    const cardsNow = useData.getState().cards
    const draft2 = cardDraftFrom(uob, 1, [cardsNow[0], null])
    expect(draft2.shareWith).toBe(first)
    const second = await saveCard(null, input(draft2), draft2.shareWith)
    const [a, b] = ['1111', '2222'].map((l) => useData.getState().cards.find((c) => c.last_four_digits === l)!)
    expect(second).toBeTruthy()
    expect(a.limit_group).toBeTruthy()
    expect(b.limit_group).toBe(a.limit_group)
    expect(b.credit_limit).toBe(90000)
  })
})

// JJ-57: the import is recorded on the card, so its bill can show as exact.
describe('importStatement records the statement on the card', () => {
  const rowsOf = () => buildRows(statement, [view('c1')], { transactions: [], subscriptions: [], custom: [] })
  const run = (statementDate: string, rows = rowsOf()) =>
    importStatement({ fingerprint: `fp-${statementDate}`, statementDate, rows, cardIds: ['c1'], normals: new Map() })
  const saved = () => useData.getState().cards.find((c) => c.id === 'c1')!

  it('sets the printed date and the import time even when no row is saved (all already in chat)', async () => {
    const count = await run('2026-12-10', rowsOf().map((r) => ({ ...r, on: false })))
    expect(count).toBe(0)
    expect(saved().last_statement_date).toBe('2026-12-10')
    expect(Date.parse(saved().last_statement_imported_at!)).not.toBeNaN()
    expect(cardService.updateCard).toHaveBeenCalledWith('c1', expect.objectContaining({ last_statement_date: '2026-12-10' }))
    expect(useData.getState().transactions).toHaveLength(0)
  })

  it('keeps the newer date when an older statement is imported after it', async () => {
    await run('2026-12-10')
    const at = saved().last_statement_imported_at
    await run('2026-11-10', [])
    expect(saved()).toMatchObject({ last_statement_date: '2026-12-10', last_statement_imported_at: at })
  })

  it('a second file of the same cycle keeps the later import time', async () => {
    useData.setState({ cards: [{ ...card, last_statement_date: '2026-12-10', last_statement_imported_at: '2026-12-11T00:00:00.000Z' }] })
    await run('2026-12-10', [])
    expect(saved().last_statement_imported_at! > '2026-12-11T00:00:00.000Z').toBe(true)
  })

  it('takes the card columns back when saving fails', async () => {
    vi.mocked(cardService.updateCard).mockRejectedValueOnce(new Error('offline'))
    expect(await run('2026-12-10', [])).toBeNull()
    expect(saved().last_statement_date).toBeUndefined()
  })
})

describe('JJ-93: two new cards from one UOB statement', () => {
  const uob: Statement = {
    fingerprint: 'fp-uob', bank: 'uob', statementDate: '2026-12-10', dueDate: '2026-12-28', creditLimit: 80000,
    cards: [
      { last4: '1111', product: 'FAKE ONE', previousBalance: null, totalBalance: 1000, balanceChecks: null, lines: [line({ description: 'FAKE A', amount: 1000 })] },
      { last4: '2222', product: 'FAKE TWO', previousBalance: null, totalBalance: 2500, balanceChecks: null, lines: [line({ description: 'FAKE B', amount: 500 }), line({ description: 'FAKE C', amount: 2000 })] },
    ],
  }

  it('adds them one after another sharing one limit, then saves each row on its own card', async () => {
    useData.setState({ cards: [], installments: [] })
    // As StatementPage.addCards: draft each card from what is in the store now.
    const ids: (string | null)[] = [null, null]
    for (const i of [0, 1]) {
      const draft = cardDraftFrom(uob, i, ids.map((id) => useData.getState().cards.find((c) => c.id === id) ?? null))
      ids[i] = await saveCard(null, cardRowFrom(draft)!, draft.shareWith)
    }
    const [a, b] = ids as string[]
    const cards = useData.getState().cards
    expect(cards).toHaveLength(2)
    expect(cards[0].limit_group).toBeTruthy()
    expect(cards[1].limit_group).toBe(cards[0].limit_group)
    const views = [view(a), view(b)]
    const pools = [...limitPools(views).values()]
    expect(pools).toHaveLength(1)
    expect(pools[0].limit).toBe(80000)

    const rows = buildRows(uob, views, { transactions: [], subscriptions: [], custom: [] })
    await importStatement({
      fingerprint: uob.fingerprint, statementDate: uob.statementDate, rows, cardIds: [a, b],
      normals: new Map([[a, normalFromStatement(uob, 0, views[0], [])], [b, normalFromStatement(uob, 1, views[1], [])]]),
      installments: { add: [], update: [] },
    })
    const tx = useData.getState().transactions
    expect(tx.filter((t) => t.card_id === a).map((t) => t.amount)).toEqual([1000])
    expect(tx.filter((t) => t.card_id === b).map((t) => t.amount).sort()).toEqual([2000, 500])
    expect(view(a).normal).toBe(1000)
    expect(view(b).normal).toBe(2500)
  })
})
