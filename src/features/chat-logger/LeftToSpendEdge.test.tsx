// JJ-52 edge cases: "จ่ายเต็มบิลแล้ว" (amount, wallet, allocation, undo, pending/failed saves),
// header = sheet after every change, and the "paid the bill?" row rules. Fake data only.
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand/vanilla'
import type { Account, CreditCard, Installment, Loan, Subscription, Transaction } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../../services/transactionService', () => ({ addTransactions: vi.fn(async () => {}), updateTransaction: vi.fn(async () => {}), deleteTransaction: vi.fn(async () => {}), listTransactions: vi.fn(async () => []) }))
vi.stubGlobal('window', globalThis)
vi.stubGlobal('history', { pushState: () => {}, replaceState: () => {}, go: () => {} })
vi.mock('zustand', async () => {
  const { useSyncExternalStore } = await import('react')
  const { createStore } = await import('zustand/vanilla')
  return {
    create: (init: StateCreator<unknown>) => {
      const api = createStore(init)
      const useStore = (select = (s: unknown) => s) => useSyncExternalStore(api.subscribe, () => select(api.getState()), () => select(api.getState()))
      return Object.assign(useStore, api)
    },
  }
})

const { useData, whenSaved, payBill, payFullBill, addTransaction } = await import('../../store/data')
const { useUi, showToast } = await import('../../store/ui')
const { cardView } = await import('../../lib/calculators')
const { cycleView } = await import('../../lib/billingCycle')
const { ChatTab } = await import('./ChatTab')
const { LeftToSpendSheet } = await import('./LeftToSpendSheet')
const { payAskedBill } = await import('./billActions')
const { billToAsk, leftLabel } = await import('./billAsk')
const transactionService = await import('../../services/transactionService')

// Months are 0-based: 11 = December. Today = 20 Dec 2026 (the JJ-50 worked example).
const TODAY = new Date(2026, 11, 20, 12)
const at = (m: number, day: number, y = 2026) => new Date(y, m, day, 12).toISOString()
const card = (over: Partial<CreditCard>): CreditCard => ({
  id: 'c', user_id: 'u', bank_name: 'Fake Bank', card_name: 'Fake Card', last_four_digits: '0000', card_color: '#000000',
  credit_limit: 80000, initial_balance: 0, interest_rate: 16, statement_day: 3, due_day: 23, is_pinned: false, sort_order: 0, limit_group: null, created_at: '', ...over,
})
let seq = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `e${++seq}`, user_id: 'u', tx_date: at(11, 20), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'x', amount: 100,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null, to_account_id: null, is_edited: false, metadata: {}, created_at: '', ...over,
} as Transaction)
const charge = (cardId: string, amount: number, date: string) => tx({ amount, tx_date: date, payment_method: 'CREDIT_CARD', card_id: cardId })
const pay = (cardId: string, amount: number, date: string, payment: Partial<NonNullable<Transaction['metadata']['payment']>> = {}) =>
  tx({
    type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', item_title: `ชำระบัตร ${cardId}`, amount, tx_date: date, card_id: cardId,
    metadata: { payment: { pay_type: 'custom', installment_amount: 0, installments: [], ...payment } },
  })
const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const rent: Subscription = {
  id: 's', user_id: 'u', kind: 'out', card_id: null, service_name: 'Fake Rent', monthly_amount: 8000, billing_day: 24, cycle_months: 1, anchor_month: null,
  auto_record: true, is_active: true, billed_through: '2026-11-24', category: null, category_id: null, weekend_shift: false, skip_month: null, created_at: '',
} as Subscription
const carLoan = {
  id: 'l', user_id: 'u', type: 'car', name: 'Fake Car', lender: null, base_balance: 300000, monthly_amount: 6200, due_day: 28, interest_rate: null,
  total_months: 48, paid_months: 10, sort_order: 0, created_at: '',
} as Loan

const A = card({ id: 'A', card_name: 'A', statement_day: 3, due_day: 23, initial_balance: 9300 })
const B = card({ id: 'B', card_name: 'B', statement_day: 24, due_day: 10, credit_limit: 30000 })
const C = card({ id: 'C', card_name: 'C', statement_day: 10, due_day: 25, credit_limit: 20000 })
const main = wallet({ id: 'main', name: 'บัญชีหลัก', is_default: true, sort_order: 0, base_amount: 43000 })
const spare = wallet({ id: 'spare', name: 'สำรอง', base_amount: 10000 })
const example = () => [
  charge('A', 400, at(11, 1)),
  charge('A', 300, at(11, 3)),
  charge('A', 1000, at(11, 4)),
  charge('A', 800, at(11, 20)),
  charge('B', 3000, at(10, 10)),
  pay('B', 3000, at(11, 8)),
  charge('B', 1000, at(11, 5)),
  charge('B', 1500, at(11, 15)),
  charge('C', 400, at(11, 19)),
]

const rows = () => useData.getState().transactions
const today = () => useUi.getState().today
const viewOf = (id: string) => {
  const { cards, installments, subscriptions } = useData.getState()
  const c = cards.find((x) => x.id === id)!
  return cycleView(cardView(c, installments, subscriptions, rows(), today()), rows(), today())
}
const allViews = () => useData.getState().cards.map((c) => viewOf(c.id))
const render = () => renderToStaticMarkup(<ChatTab />)
const headerOf = (html: string) => html.slice(0, html.indexOf('</header>'))
const VALUE = /~−?฿[\d,]+/
const headerValue = () => headerOf(render()).match(VALUE)?.[0]
const sheetValue = () => renderToStaticMarkup(<LeftToSpendSheet />).match(/เหลือใช้ได้ (~−?฿[\d,]+)/)?.[1]
/** Runs `fn` with the clock at `now`, so rows saved "today" land on the fixed test day. */
async function on<T>(now: Date, fn: () => Promise<T> | T): Promise<T> {
  vi.useFakeTimers({ now, toFake: ['Date'] })
  try {
    return await fn()
  } finally {
    vi.useRealTimers()
  }
}
const deferred = () => {
  let resolve!: () => void
  let reject!: (e: unknown) => void
  const promise = new Promise<void>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

beforeEach(() => {
  vi.clearAllMocks()
  useData.setState({
    accounts: [main, spare], cards: [A, B, C], installments: [], subscriptions: [rent], loans: [carLoan], transactions: example(),
    profile: null, user: { id: 'u' } as never, status: 'ready',
  })
  useUi.setState({ today: TODAY, chatWalletId: null, payWith: null, toast: null, toastAction: null, tab: 'chat', accountTab: 'wallets', debtTab: 'loan', cardId: null, walletDetailId: null })
})
afterEach(async () => {
  vi.useRealTimers()
  await whenSaved()
})

describe('[จ่ายเต็มบิลแล้ว]: what is saved', () => {
  it('a part-paid bill (฿4,000 of ฿10,000) saves exactly ฿6,000, and the bill is then paid', async () => {
    useData.setState({ transactions: [...example(), pay('A', 4000, at(11, 18))] })
    await on(TODAY, () => payAskedBill(viewOf('A'), useData.getState().accounts))
    const saved = rows().at(-1)!
    expect(saved.amount).toBe(6000)
    expect(useUi.getState().toast).toBe('บันทึกจ่ายเต็มบิล ฿6,000 จากบัญชีหลักแล้ว')
    expect(viewOf('A')).toMatchObject({ due: 0, state: 'paid', paid: 10000 })
  })

  it('is dated today (the day the button is tapped)', async () => {
    await on(TODAY, () => payAskedBill(viewOf('A'), [main]))
    const d = new Date(rows().at(-1)!.tx_date)
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 11, 20])
  })

  it('a satang bill: saves what is left to the satang and the toast shows it', async () => {
    // A typed balance with no chat rows: an exact bill, so no "~".
    const D = card({ id: 'D', card_name: 'D', statement_day: 18, due_day: 22, initial_balance: 9999.99 })
    useData.setState({ cards: [D], transactions: [pay('D', 4000.33, at(11, 19))] })
    expect(viewOf('D').due).toBe(5999.66)
    expect(render()).toContain('บิล D ฿5,999.66 ครบ 22 ธ.ค. (อีก 2 วัน) จ่ายแล้วหรือยัง?')
    await on(TODAY, () => payAskedBill(viewOf('D'), [main]))
    expect(rows().at(-1)!.amount).toBe(5999.66)
    expect(useUi.getState().toast).toBe('บันทึกจ่ายเต็มบิล ฿5,999.66 จากบัญชีหลักแล้ว')
    expect(viewOf('D').due).toBe(0)
  })

  it('the old default wallet archived and another made default: the payment goes to the new one', async () => {
    const old = { ...main, is_default: false, archived_at: '2026-12-01T00:00:00Z' } as Account
    const now = { ...spare, is_default: true }
    useData.setState({ accounts: [old, now] })
    await on(TODAY, () => payAskedBill(viewOf('A'), useData.getState().accounts))
    expect(rows().at(-1)!.account_id).toBe('spare')
    expect(useUi.getState().toast).toBe('บันทึกจ่ายเต็มบิล ฿10,000 จากสำรองแล้ว')
  })

  it('the default switched after the row was shown: the payment goes to the default at tap time', async () => {
    const before = render()
    expect(before).toContain('จ่ายแล้วหรือยัง?')
    useData.setState({ accounts: [{ ...main, is_default: false }, { ...spare, is_default: true }] })
    await on(TODAY, () => payAskedBill(viewOf('A'), useData.getState().accounts))
    expect(rows().at(-1)!.account_id).toBe('spare')
  })

  it('is the same row as PaySheet "เต็มบิล" (payBill "full") for the same card and amount, installments included', async () => {
    const I = card({ id: 'I', card_name: 'I', statement_day: 3, due_day: 23 })
    const plan: Installment = { id: 'i1', user_id: 'u', card_id: 'I', item_name: 'Fake TV', total_amount: 10000, monthly_amount: 1000, total_months: 10, paid_months: 2, created_at: '' }
    useData.setState({ cards: [I], installments: [plan], transactions: [charge('I', 4000, at(10, 20))] })
    const v = viewOf('I')
    expect(v.bill).toBe(5000)
    const chat = payFullBill(v.card, v.due, 'main')
    await chat.saved
    const fromChat = rows().at(-1)!
    await payBill(v.card, v.due, 'full', 'main')
    const fromSheet = rows().at(-1)!
    const shape = ({ id: _i, tx_date: _d, created_at: _c, ...rest }: Transaction) => rest
    expect(fromChat.id).toBe(chat.id)
    expect(shape(fromChat)).toEqual(shape(fromSheet))
    expect(fromChat.metadata.payment).toEqual({ pay_type: 'full', installment_amount: 1000, installments: [{ id: 'i1', periods: 1 }] })
  })

  it('a bill with an installment period is paid off in one tap; the period is recorded once', async () => {
    const I = card({ id: 'I', card_name: 'I', statement_day: 3, due_day: 23 })
    const plan: Installment = { id: 'i1', user_id: 'u', card_id: 'I', item_name: 'Fake TV', total_amount: 10000, monthly_amount: 1000, total_months: 10, paid_months: 2, created_at: '' }
    useData.setState({ cards: [I], installments: [plan], transactions: [charge('I', 4000, at(10, 20))] })
    await on(TODAY, () => payAskedBill(viewOf('I'), [main]))
    expect(rows().at(-1)!.amount).toBe(5000)
    expect(viewOf('I')).toMatchObject({ due: 0, state: 'paid' })
    expect(viewOf('I').card.installments[0].paid).toBe(3)
    expect(render()).not.toContain('จ่ายแล้วหรือยัง?')
  })

  // BUG (bug-fixer): allocatePayment decides "installment already paid" by calendar month
  // (installmentView.paidThisMonth), not by billing cycle. Bill of 28 Nov (฿4,000 + ฿1,000 period),
  // part-paid ฿2,000 on 30 Nov (period allocated then). On 2 Dec the chat pays the ฿3,000 left: it
  // allocates the period AGAIN (Dec ≠ Nov), so ฿1,000 of it goes to a second period, the bill still
  // shows ฿1,000 due and the row keeps asking. Same allocation as PaySheet "เต็มบิล".
  it.fails('pays off a bill with an installment part-paid in the previous calendar month (due 0, period counted once)', async () => {
    const I = card({ id: 'I', card_name: 'I', statement_day: 28, due_day: 15 })
    const plan: Installment = { id: 'i1', user_id: 'u', card_id: 'I', item_name: 'Fake TV', total_amount: 10000, monthly_amount: 1000, total_months: 10, paid_months: 2, created_at: '' }
    const dec2 = new Date(2026, 11, 2, 12)
    useUi.setState({ today: dec2 })
    useData.setState({
      cards: [I], installments: [plan],
      transactions: [charge('I', 4000, at(10, 10)), pay('I', 2000, at(10, 30), { installment_amount: 1000, installments: [{ id: 'i1', periods: 1 }] })],
    })
    expect(viewOf('I')).toMatchObject({ bill: 5000, due: 3000 })
    await on(dec2, () => payAskedBill(viewOf('I'), [main]))
    expect(rows().at(-1)!.amount).toBe(3000)
    expect(viewOf('I').due).toBe(0)
    expect(viewOf('I').card.installments[0].paid).toBe(3)
  })
})

describe('[จ่ายเต็มบิลแล้ว]: double tap, pending and failed saves', () => {
  it('the row is gone at once (before the save finishes), so it cannot be tapped twice', async () => {
    const save = deferred()
    vi.mocked(transactionService.addTransactions).mockImplementationOnce(() => save.promise)
    const done = on(TODAY, () => payAskedBill(viewOf('A'), [main]))
    expect(billToAsk(allViews())).toBeUndefined()
    expect(render()).not.toContain('จ่ายแล้วหรือยัง?')
    // No undo is offered while the save is still pending.
    expect(useUi.getState().toastAction).toBeNull()
    save.resolve()
    expect(await done).toBe(true)
    expect(useUi.getState().toastAction?.label).toBe('ยกเลิก')
    expect(transactionService.addTransactions).toHaveBeenCalledTimes(1)
    expect(rows().filter((t) => t.type === 'CARD_BILL_PAYMENT' && t.card_id === 'A')).toHaveLength(1)
  })

  it('offline save fails: the row and header come back, the error toast shows, no undo', async () => {
    const save = deferred()
    vi.mocked(transactionService.addTransactions).mockImplementationOnce(() => save.promise)
    const before = headerValue()
    const done = on(TODAY, () => payAskedBill(viewOf('A'), [main]))
    save.reject(new Error('offline'))
    expect(await done).toBe(false)
    expect(rows().some((t) => t.type === 'CARD_BILL_PAYMENT' && t.card_id === 'A')).toBe(false)
    expect(useUi.getState()).toMatchObject({ toast: 'บันทึกไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่', toastAction: null })
    expect(render()).toContain('บิล A ~฿10,000 ครบ 23 ธ.ค. (อีก 3 วัน) จ่ายแล้วหรือยัง?')
    expect(headerValue()).toBe(before)
  })
})

describe('[ยกเลิก]', () => {
  it('deletes exactly the new row, not an earlier payment with the same card, amount and date', async () => {
    // An earlier ฿10,000 PaySheet payment of A on the same day, then the bill grows (typed balance) so the row asks again.
    const twin = pay('A', 10000, at(11, 20), { pay_type: 'full' })
    useData.setState({ cards: [{ ...A, initial_balance: 19300 }, B, C], transactions: [...example(), twin] })
    expect(viewOf('A').due).toBe(10000)
    await on(TODAY, () => payAskedBill(viewOf('A'), [main]))
    const added = rows().at(-1)!
    expect(added.id).not.toBe(twin.id)
    useUi.getState().toastAction!.run()
    await whenSaved()
    expect(transactionService.deleteTransaction).toHaveBeenCalledTimes(1)
    expect(transactionService.deleteTransaction).toHaveBeenCalledWith(added.id)
    expect(rows().some((t) => t.id === twin.id)).toBe(true)
    expect(rows().some((t) => t.id === added.id)).toBe(false)
  })

  it('undo of a part-paid bill brings back the ฿6,000 row and the same header', async () => {
    useData.setState({ transactions: [...example(), pay('A', 4000, at(11, 18))] })
    const before = headerValue()
    await on(TODAY, () => payAskedBill(viewOf('A'), [main]))
    expect(render()).toContain('บิล ธ.ค. จ่ายครบแล้ว')
    useUi.getState().toastAction!.run()
    await whenSaved()
    const html = render()
    expect(html).toContain('บิล A ~฿6,000 ครบ 23 ธ.ค. (อีก 3 วัน) จ่ายแล้วหรือยัง?')
    expect(html).not.toContain('บิล ธ.ค. จ่ายครบแล้ว')
    expect(headerValue()).toBe(before)
  })

  it('is gone once the toast is gone (6 s), and a later toast does not carry it', async () => {
    vi.useFakeTimers({ now: TODAY, toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    await payAskedBill(viewOf('A'), [main])
    expect(useUi.getState().toastAction?.label).toBe('ยกเลิก')
    vi.advanceTimersByTime(5999)
    expect(useUi.getState().toastAction).not.toBeNull()
    vi.advanceTimersByTime(1)
    expect(useUi.getState()).toMatchObject({ toast: null, toastAction: null })

    useUi.setState({ toast: null, toastAction: null })
    useData.setState({ transactions: example() })
    await payAskedBill(viewOf('A'), [main])
    showToast('อย่างอื่น')
    expect(useUi.getState()).toMatchObject({ toast: 'อย่างอื่น', toastAction: null })
    vi.useRealTimers()
  })

  it('undo that fails to save keeps the payment and shows the error toast', async () => {
    await on(TODAY, () => payAskedBill(viewOf('A'), [main]))
    const id = rows().at(-1)!.id
    vi.mocked(transactionService.deleteTransaction).mockRejectedValueOnce(new Error('offline'))
    useUi.getState().toastAction!.run()
    await whenSaved()
    await new Promise((r) => setTimeout(r, 0))
    expect(rows().some((t) => t.id === id)).toBe(true)
    expect(useUi.getState().toast).toBe('บันทึกไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่')
    expect(render()).not.toContain('จ่ายแล้วหรือยัง?')
  })
})

describe('header equals the sheet, recomputed after every change', () => {
  it('worked example, after paying ฿10,000, after undo: always ~฿25,800 in both', async () => {
    expect(headerValue()).toBe('~฿25,800')
    expect(sheetValue()).toBe('~฿25,800')
    await on(TODAY, () => payAskedBill(viewOf('A'), [main]))
    expect([headerValue(), sheetValue()]).toEqual(['~฿25,800', '~฿25,800'])
    // The parts moved: wallets −10,000, unpaid bills 0.
    const sheet = renderToStaticMarkup(<LeftToSpendSheet />)
    expect(sheet).toContain('฿40,000</span>')
    expect(sheet).not.toContain('บิลบัตรที่ยังไม่จ่าย')
    useUi.getState().toastAction!.run()
    await whenSaved()
    expect([headerValue(), sheetValue()]).toEqual(['~฿25,800', '~฿25,800'])
  })

  it('a new cash row lowers both', async () => {
    await on(TODAY, () => addTransaction({ title: 'ข้าว', amount: 500, category: 'อาหาร', category_id: null, date: TODAY, cardId: null, walletId: 'main' } as never))
    expect([headerValue(), sheetValue()]).toEqual(['~฿25,300', '~฿25,300'])
  })

  it('a card charge this cycle changes neither (not due yet)', () => {
    useData.setState({ transactions: [...example(), charge('A', 2500, at(11, 20))] })
    expect([headerValue(), sheetValue()]).toEqual(['~฿25,800', '~฿25,800'])
  })

  it('negative: "~−฿X" in both', () => {
    useData.setState({ accounts: [{ ...main, base_amount: 0 }] })
    // 0 − 3,000 (B paid from the default) − 10,000 − 14,200
    expect([headerValue(), sheetValue()]).toEqual(['~−฿27,200', '~−฿27,200'])
  })

  it('less than half a baht below zero shows ~฿0, never "~−฿0"', () => {
    expect(leftLabel(-0.4)).toBe('~฿0')
    expect(leftLabel(-0.5)).toBe('~฿0')
    expect(leftLabel(-1.5)).toBe('~−฿1')
  })
})

describe('"paid the bill?" row rules', () => {
  it('due day 31 in February: due on the 28th, asked 2 days before', () => {
    const F = card({ id: 'F', card_name: 'F', statement_day: 10, due_day: 31, initial_balance: 2000 })
    useData.setState({ cards: [F], transactions: [] })
    useUi.setState({ today: new Date(2027, 1, 26, 12) })
    expect(render()).toContain('บิล F ฿2,000 ครบ 28 ก.พ. (อีก 2 วัน) จ่ายแล้วหรือยัง?')
    useUi.setState({ today: new Date(2027, 1, 24, 12) })
    expect(render()).not.toContain('จ่ายแล้วหรือยัง?')
  })

  it('due date in the next year: asked on 30 Dec for 2 Jan', () => {
    const Y = card({ id: 'Y', card_name: 'Y', statement_day: 20, due_day: 2, initial_balance: 1500 })
    useData.setState({ cards: [Y], transactions: [] })
    useUi.setState({ today: new Date(2026, 11, 30, 12) })
    expect(render()).toContain('บิล Y ฿1,500 ครบ 2 ม.ค. (อีก 3 วัน) จ่ายแล้วหรือยัง?')
  })

  it('a new card with balance 0 never asks; one with a typed balance asks with the exact amount', () => {
    const N = card({ id: 'N', card_name: 'N', statement_day: 18, due_day: 22 })
    useData.setState({ cards: [N], transactions: [] })
    expect(render()).not.toContain('จ่ายแล้วหรือยัง?')
    useData.setState({ cards: [{ ...N, initial_balance: 3000 }] })
    expect(render()).toContain('บิล N ฿3,000 ครบ 22 ธ.ค. (อีก 2 วัน) จ่ายแล้วหรือยัง?')
  })

  it('paid to the satang: no row; one satang short: the row asks about ฿0.01', () => {
    useData.setState({ transactions: [...example(), pay('A', 9999.99, at(11, 19))] })
    expect(render()).toContain('บิล A ~฿0.01 ครบ 23 ธ.ค.')
    useData.setState({ transactions: [...example(), pay('A', 10000, at(11, 19))] })
    expect(render()).not.toContain('จ่ายแล้วหรือยัง?')
  })

  it('only one row; an overdue bill comes before one due later; paying it shows the next', async () => {
    // O: statement 10 Dec, due 18 Dec (2 days overdue); A due 23 Dec. Both in one limit group.
    const O = card({ id: 'O', card_name: 'O', statement_day: 10, due_day: 18, initial_balance: 700, limit_group: 'g' })
    useData.setState({ cards: [{ ...A, limit_group: 'g' }, O] })
    let html = render()
    expect(html.match(/จ่ายแล้วหรือยัง\?/g)).toHaveLength(1)
    expect(html).toContain('บิล O ฿700 (ครบไปเมื่อ 18 ธ.ค.) จ่ายแล้วหรือยัง?')
    await on(TODAY, () => payAskedBill(viewOf('O'), [main]))
    html = render()
    expect(html.match(/จ่ายแล้วหรือยัง\?/g)).toHaveLength(1)
    expect(html).toContain('บิล A ~฿10,000 ครบ 23 ธ.ค. (อีก 3 วัน)')
  })

  it('overdue is asked on the day before the next statement date, not on it', () => {
    useUi.setState({ today: new Date(2027, 0, 2, 12) })
    expect(render()).toContain('บิล A ~฿10,000 (ครบไปเมื่อ 23 ธ.ค.) จ่ายแล้วหรือยัง?')
    useUi.setState({ today: new Date(2027, 0, 3, 0, 5) })
    expect(render()).not.toContain('ครบไปเมื่อ')
  })

  it('the card deleted while its row shows: no row, no error, the header drops its bill', () => {
    expect(render()).toContain('บิล A')
    useData.setState({ cards: [B, C], transactions: rows().filter((t) => t.card_id !== 'A') })
    const html = render()
    expect(html).not.toContain('จ่ายแล้วหรือยัง?')
    // 50,000 − 14,200 with no card bill left
    expect(headerValue()).toBe('~฿35,800')
  })
})

describe('green "paid in full" line', () => {
  it('shows after overpaying in PaySheet; spending this cycle floors at ~฿0, no row', async () => {
    await on(TODAY, () => payBill(cardView(A, [], [], rows(), TODAY), 12000, 'custom', 'main'))
    const html = render()
    expect(html).not.toContain('จ่ายแล้วหรือยัง?')
    expect(html).toContain('บิล ธ.ค. จ่ายครบแล้ว · ยอดรูดรอบนี้ ~฿0 ยังไม่ต้องจ่าย')
  })

  it('shows once under the chat payment that finished a PaySheet part-payment', async () => {
    useData.setState({ transactions: [...example(), pay('A', 4000, at(11, 18))] })
    await on(TODAY, () => payAskedBill(viewOf('A'), [main]))
    expect(render().match(/บิล ธ\.ค\. จ่ายครบแล้ว/g)).toHaveLength(1)
  })
})
