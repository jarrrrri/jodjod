// JJ-141: the latest bill as the bank printed it, typed by the user or stored by an import. All data is made up.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CreditCard, Installment, Transaction } from '../types/database'

vi.mock('../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../services/transactionService', () => ({ addTransactions: vi.fn(async () => {}) }))
vi.mock('../services/cardService', () => ({ addCard: vi.fn(async () => {}), updateCard: vi.fn(async () => {}), sortCards: (c: unknown[]) => c }))
vi.mock('../services/installmentService', () => ({ addInstallments: vi.fn(async () => {}) }))
vi.stubGlobal('window', globalThis)

const { importStatement, saveBill, saveCard, useData } = await import('./data')
const { useUi } = await import('./ui')
const cardService = await import('../services/cardService')
const { cardView, initialFromUsed, usedHoldsFuture } = await import('../lib/calculators')
const { cycleView } = await import('../lib/billingCycle')
const { normalFromStatement } = await import('../lib/statement/match')
type Statement = import('../lib/statement/types').Statement

// Cuts on the 10th, due on the 28th; the latest bill is 10 Dec.
const today = new Date(2026, 11, 20, 12)
const at = (m: number, d: number) => new Date(2026, m, d, 12).toISOString()
const card: CreditCard = {
  id: 'c1', user_id: 'u', bank_name: 'TTB', card_name: 'บัตรสมมติ', last_four_digits: '9999', card_color: '#000', credit_limit: 50000, initial_balance: 5000,
  interest_rate: 16, statement_day: 10, due_day: 28, is_pinned: false, sort_order: 1, limit_group: null, created_at: '',
}
const plan: Installment = { id: 'i1', user_id: 'u', card_id: 'c1', item_name: 'ทีวีสมมติ', total_amount: 10000, monthly_amount: 1000, total_months: 10, paid_months: 3, created_at: '' }
let seq = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++seq}`, user_id: 'u', tx_date: at(11, 1), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'x', amount: 100, payment_method: 'CREDIT_CARD',
  card_id: 'c1', card_name_snapshot: null, account_id: null, is_edited: false, metadata: {}, created_at: '', ...over,
})
const pay = (amount: number, date: string) =>
  tx({ type: 'CARD_BILL_PAYMENT', amount, tx_date: date, payment_method: 'CASH_TRANSFER', metadata: { payment: { pay_type: 'custom', installment_amount: 0, installments: [] } } })

const saved = () => useData.getState().cards[0]
const view = () => {
  const d = useData.getState()
  return cardView(d.cards[0], d.installments, [], d.transactions, today)
}
const cycle = () => cycleView(view(), useData.getState().transactions, today)
const set = (over: { card?: Partial<CreditCard>; installments?: Installment[]; transactions?: Transaction[] } = {}) =>
  useData.setState({
    cards: [{ ...card, ...over.card }], installments: over.installments ?? [], transactions: over.transactions ?? [], subscriptions: [], loans: [], accounts: [], categories: [],
    user: { id: 'u' }, status: 'ready',
  } as never)

beforeEach(() => {
  vi.clearAllMocks()
  useUi.setState({ today })
  set()
})

describe('saveBill', () => {
  it('sets the total and minimum; the debt follows by the same amount', async () => {
    set({ installments: [plan], transactions: [tx({ amount: 300 })] })
    const before = { bill: cycle().bill, normal: view().normalSigned }
    expect(await saveBill('c1', 7234.56, 723)).toBe(true)
    expect(cycle()).toMatchObject({ bill: 7234.56, due: 7234.56, minimum: 723, minimumStored: true, exactSource: 'edited' })
    expect(view().normalSigned - before.normal).toBeCloseTo(7234.56 - before.bill, 2)
    expect(saved()).toMatchObject({ bill_date: '2026-12-10', bill_total: 7234.56, bill_minimum: 723, bill_source: 'user' })
  })

  it('payments from the statement day on come off the typed total', async () => {
    set({ transactions: [pay(2000, at(11, 12))] })
    await saveBill('c1', 6000, 600)
    expect(cycle()).toMatchObject({ bill: 6000, paid: 2000, due: 4000, minimum: 0, state: 'partial' })
  })

  it('a charge after the statement date goes to the next bill', async () => {
    await saveBill('c1', 6000, null)
    useData.setState({ transactions: [tx({ amount: 450, tx_date: at(11, 15) })] })
    expect(cycle()).toMatchObject({ bill: 6000, cycleSpend: 450, exactSource: 'edited', minimumStored: false })
  })

  it('a charge added later inside the billed cycle: the bill is no longer the typed one', async () => {
    await saveBill('c1', 6000, null)
    useData.setState({ transactions: [tx({ amount: 450, tx_date: at(11, 5) })] })
    expect(cycle()).toMatchObject({ bill: 6450, exactSource: null })
  })

  it.each([0, 500, 1000, 3000, 9999.99])('settles on ฿%s with a credit that pays plan periods', async (total) => {
    set({ card: { initial_balance: -4000, created_at: at(7, 1) }, installments: [{ ...plan, created_at: at(7, 1) }], transactions: [pay(5000, at(9, 20))] })
    const ok = await saveBill('c1', total, null)
    // Never a wrong bill: either it is exactly the typed total, or nothing is saved.
    if (ok) expect(cycle().bill).toBe(total)
    else expect(cardService.updateCard).not.toHaveBeenCalled()
    expect(ok).toBe(true)
  })

  it('first bill of a card with none', async () => {
    set({ card: { initial_balance: 0 } })
    expect(cycle().state).toBe('noBill')
    await saveBill('c1', 1500, null)
    expect(cycle()).toMatchObject({ bill: 1500, state: 'unpaid' })
  })

  it('puts the card back when saving fails', async () => {
    vi.mocked(cardService.updateCard).mockRejectedValueOnce(new Error('offline'))
    expect(await saveBill('c1', 7000, 700)).toBe(false)
    expect(saved().initial_balance).toBe(5000)
    expect(cycle().bill).toBe(5000)
    expect(cycle().minimumStored).toBe(false)
    expect(saved().bill_source).toBeUndefined()
  })
})

describe('importStatement stores the printed bill', () => {
  const statement = (statementDate: string, totalBalance: number, minimumPayment?: number): Statement => ({
    fingerprint: `fp-${statementDate}`, bank: 'ttb', statementDate, dueDate: '2026-12-28', creditLimit: 50000,
    cards: [{ last4: '9999', previousBalance: null, totalBalance, minimumPayment, balanceChecks: null, lines: [] }],
  })
  const run = (s: Statement, follow = true) =>
    importStatement({
      fingerprint: s.fingerprint, statementDate: s.statementDate, rows: [], cardIds: ['c1'],
      normals: new Map(follow ? [['c1', normalFromStatement(s, 0, view(), useData.getState().transactions)]] : []),
      bills: new Map([['c1', { total: s.cards[0].totalBalance, minimum: s.cards[0].minimumPayment }]]),
    })

  it('total and minimum; "statement" when the balance follows it', async () => {
    await run(statement('2026-12-10', 6400.25, 640))
    expect(cycle()).toMatchObject({ bill: 6400.25, minimum: 640, exactSource: 'statement' })
  })

  it('balance not following and different from the printed total: no badge', async () => {
    await run(statement('2026-12-10', 6400.25, 640), false)
    expect(cycle()).toMatchObject({ bill: 5000, exactSource: null })
  })

  it('import, edit, then an older import: the edited bill stays', async () => {
    await run(statement('2026-12-10', 6400, 640))
    await saveBill('c1', 6500, 650)
    await run(statement('2026-11-10', 2000, 200))
    expect(cycle()).toMatchObject({ bill: 6500, minimum: 650, exactSource: 'edited' })
  })

  it('never imported, edited, then an older file: the edited bill and balance stay', async () => {
    await saveBill('c1', 6500, 650)
    await run(statement('2026-11-10', 2000, 200))
    expect(saved()).toMatchObject({ last_statement_date: '2026-11-10', bill_date: '2026-12-10', bill_source: 'user' })
    expect(cycle()).toMatchObject({ bill: 6500, exactSource: 'edited' })
  })

  it('an older file that adds a plan and a row keeps the edited bill', async () => {
    await saveBill('c1', 6500, 650)
    const s = statement('2026-11-10', 2000, 200)
    await importStatement({
      fingerprint: s.fingerprint, statementDate: s.statementDate, cardIds: ['c1'], bills: new Map(),
      rows: [{ id: '0-0', card: 0, on: true, date: '2026-11-05', title: 'ร้านสมมติ', amount: 300, category: { category: 'อาหาร' } } as never],
      normals: new Map([['c1', normalFromStatement(s, 0, view(), [])]]),
      // As planChanges saves it: billed in the app from the day before the statement (JJ-117).
      installments: { add: [{ card_id: 'c1', item_name: 'แผนสมมติ', total_amount: 10000, monthly_amount: 1000, total_months: 10, paid_months: 2, paid_as_of: '2026-11-09' }], update: [] },
    })
    expect(useData.getState().installments).toHaveLength(1)
    expect(useData.getState().transactions).toHaveLength(1)
    expect(cycle()).toMatchObject({ bill: 6500, billedInstallments: 1000, exactSource: 'edited' })
  })

  it.each([0, -200])('stored bill 0 (signed %s): an older file adds no phantom credit', async (initial_balance) => {
    set({ card: { initial_balance, bill_date: '2026-12-10', bill_total: 0, bill_source: 'user' }, transactions: [tx({ amount: 1000, tx_date: at(11, 15) })] })
    const before = { normal: view().normalSigned, spend: cycle().cycleSpend }
    const s = statement('2026-11-10', 2000, 200)
    const row = { id: '0-0', card: 0, on: true, date: '2026-11-05', title: 'สมมติ', amount: 500, category: { category: 'อาหาร' } }
    await importStatement({
      fingerprint: s.fingerprint, statementDate: s.statementDate, cardIds: ['c1'], bills: new Map(),
      rows: [row, { ...row, id: '0-1', amount: 3000, payment: true }] as never,
      normals: new Map([['c1', normalFromStatement(s, 0, view(), useData.getState().transactions)]]),
    })
    expect(useData.getState().transactions).toHaveLength(3)
    expect(view().normalSigned).toBe(before.normal)
    expect(cycle()).toMatchObject({ bill: 0, cycleSpend: before.spend })
  })

  it('a new statement day drops the stored bill, so its statement imports normally', async () => {
    await saveBill('c1', 6500, 650)
    const { bank_name, card_name, last_four_digits, card_color, credit_limit, initial_balance, interest_rate, due_day, is_pinned } = saved()
    await saveCard('c1', { bank_name, card_name, last_four_digits, card_color, credit_limit, initial_balance, interest_rate, due_day, is_pinned, statement_day: 25 }, null)
    expect(saved().bill_date).toBeNull()
    await run(statement('2026-11-25', 2000, 200))
    expect(cycle()).toMatchObject({ bill: 2000, minimum: 200, exactSource: 'statement' })
  })

  it('a file of the same cut replaces the edited bill', async () => {
    await saveBill('c1', 6500, 650)
    await run(statement('2026-12-09', 6400, 640))
    expect(cycle()).toMatchObject({ bill: 6400, minimum: 640, exactSource: 'statement' })
  })
})

describe('"used" amount of the card form', () => {
  it('ttb shows only billed periods; other banks all periods left', () => {
    expect(usedHoldsFuture('TTB')).toBe(false)
    expect(usedHoldsFuture('KBank')).toBe(true)
  })

  it('only the installments inside the amount come out', () => {
    set({ installments: [plan] })
    const v = view()
    expect(v.instRemain).toBe(7000)
    // Used 9,000 with one billed period of 1,000 → normal 8,000; with all 7,000 left → normal 2,000.
    expect(v.normalSigned + initialFromUsed(9000, v, 1000) - v.initial_balance).toBe(8000)
    expect(v.normalSigned + initialFromUsed(9000, v) - v.initial_balance).toBe(2000)
  })
})
