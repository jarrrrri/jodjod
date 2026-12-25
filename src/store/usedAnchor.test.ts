// JJ-151: saving the bill and saving "used" each write only their own side. All data is made up.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CreditCard, Installment, Transaction } from '../types/database'

vi.mock('../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../services/transactionService', () => ({ addTransactions: vi.fn(async () => {}) }))
vi.mock('../services/installmentService', () => ({ addInstallment: vi.fn(async () => {}) }))
vi.mock('../services/cardService', () => ({ addCard: vi.fn(async () => {}), updateCard: vi.fn(async () => {}), sortCards: (c: unknown[]) => c }))
vi.stubGlobal('window', globalThis)

const { addInstallment, saveBill, saveCard, useData } = await import('./data')
const { useUi } = await import('./ui')
const cardService = await import('../services/cardService')
const { cardView } = await import('../lib/calculators')
const { cycleView } = await import('../lib/billingCycle')

// Cuts on the 10th, due on the 28th; the latest bill is 10 Dec.
const today = new Date(2026, 11, 20, 12)
const at = (m: number, d: number) => new Date(2026, m, d, 12).toISOString()
const card: CreditCard = {
  id: 'c1', user_id: 'u', bank_name: 'Fake Bank', card_name: 'บัตรสมมติ', last_four_digits: '9999', card_color: '#000', credit_limit: 50000, initial_balance: 5000,
  interest_rate: 16, statement_day: 10, due_day: 28, is_pinned: false, sort_order: 1, limit_group: null, created_at: '',
  used_anchor: 8000, used_anchor_at: at(11, 15), bill_date: '2026-12-10', bill_total: 5000, bill_minimum: 500, bill_source: 'user',
}
const plan: Installment = { id: 'i1', user_id: 'u', card_id: 'c1', item_name: 'ทีวีสมมติ', total_amount: 10000, monthly_amount: 1000, total_months: 10, paid_months: 3, paid_as_of: '2026-11-01', created_at: '' }
const spend: Transaction = {
  id: 't1', user_id: 'u', tx_date: at(11, 17), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'x', amount: 600, payment_method: 'CREDIT_CARD',
  card_id: 'c1', card_name_snapshot: null, account_id: null, is_edited: false, metadata: {}, created_at: at(11, 17),
}

const saved = () => useData.getState().cards[0]
const cycle = () => {
  const d = useData.getState()
  return cycleView(cardView(d.cards[0], d.installments, [], d.transactions, today), d.transactions, today)
}
const input = (c: CreditCard, over: Partial<CreditCard> = {}) => {
  const { id: _i, user_id: _u, created_at: _c, sort_order: _s, limit_group: _l, ...rest } = { ...c, ...over }
  return rest
}

beforeEach(() => {
  vi.clearAllMocks()
  useUi.setState({ today })
  useData.setState({
    cards: [card], installments: [plan], transactions: [spend], subscriptions: [], loans: [], accounts: [], categories: [], user: { id: 'u' }, status: 'ready',
  } as never)
})

describe('saveBill with a typed used', () => {
  it('+1,500 on the bill: bill, minimum and due as typed; used anchor and limitUsed unchanged', async () => {
    const before = cycle()
    expect(await saveBill('c1', before.bill + 1500, 700)).toBe(true)
    const after = cycle()
    expect(after).toMatchObject({ bill: before.bill + 1500, due: before.due + 1500, minimum: 700 })
    expect(after.limitUsed).toBe(before.limitUsed)
    expect(saved()).toMatchObject({ used_anchor: 8000, used_anchor_at: card.used_anchor_at })
    const patch = vi.mocked(cardService.updateCard).mock.calls[0][1]
    expect(patch).not.toHaveProperty('used_anchor')
    expect(patch).not.toHaveProperty('used_anchor_at')
  })
})

describe('saveCard with a new used', () => {
  it('sets the anchor only: stored bill, initial_balance and debt stay', async () => {
    const before = cycle()
    const now = new Date().toISOString()
    expect(await saveCard('c1', input(card, { used_anchor: 12000, used_anchor_at: now }), null)).toBe('c1')
    expect(saved()).toMatchObject({ initial_balance: 5000, bill_date: '2026-12-10', bill_total: 5000, bill_minimum: 500, used_anchor: 12000, used_anchor_at: now })
    const after = cycle()
    expect(after.card.normalSigned).toBe(before.card.normalSigned)
    expect(after).toMatchObject({ bill: before.bill, due: before.due, minimum: before.minimum })
    // Typed just now: the 17 Dec spend is in the figure already.
    expect(after.limitUsed).toBe(12000 + after.card.instRemain)
  })

  it('a failed save puts back the old anchor, also when the card had none', async () => {
    const { used_anchor: _a, used_anchor_at: _b, ...legacy } = card
    useData.setState({ cards: [legacy as CreditCard] } as never)
    vi.mocked(cardService.updateCard).mockRejectedValueOnce(new Error('offline'))
    await saveCard('c1', input(legacy as CreditCard, { used_anchor: 12000, used_anchor_at: new Date().toISOString() }), null)
    expect(saved().used_anchor).toBeUndefined()
    expect(saved().used_anchor_at).toBeUndefined()
  })
})

describe('addInstallment already in used', () => {
  it('moves the plan out of the typed used too: limitUsed and debt stay', async () => {
    useData.setState({ installments: [] } as never)
    const before = cycle()
    const item = { user_id: 'u', card_id: 'c1', item_name: 'มือถือสมมติ', total_amount: 3000, monthly_amount: 300, total_months: 10, paid_months: 0, statement_ref: null }
    expect(await addInstallment(item, 3000, 3000)).toBe(true)
    const after = cycle()
    expect(saved()).toMatchObject({ initial_balance: 2000, used_anchor: 5000 })
    expect(after.card.instRemain).toBe(3000)
    expect(after.limitUsed).toBe(before.limitUsed)
    expect(after.card.owed).toBe(before.card.owed)
  })

  it('a legacy card: only initial_balance moves, as before', async () => {
    const { used_anchor: _a, used_anchor_at: _b, ...legacy } = card
    useData.setState({ cards: [legacy as CreditCard], installments: [] } as never)
    const item = { user_id: 'u', card_id: 'c1', item_name: 'มือถือสมมติ', total_amount: 3000, monthly_amount: 300, total_months: 10, paid_months: 0, statement_ref: null }
    await addInstallment(item, 1000, 3000)
    expect(saved()).toMatchObject({ initial_balance: 4000 })
    expect(saved().used_anchor).toBeUndefined()
  })
})
