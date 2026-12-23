// JJ-52: "เหลือใช้ได้" in the chat header, its sheet and the "paid the bill?" row.
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand/vanilla'
import type { Account, CreditCard, Loan, Subscription, Transaction } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../../services/transactionService', () => ({ addTransactions: vi.fn(async () => {}), updateTransaction: vi.fn(async () => {}), deleteTransaction: vi.fn(async () => {}), listTransactions: vi.fn(async () => []) }))
vi.stubGlobal('window', globalThis)
vi.stubGlobal('history', { pushState: () => {}, replaceState: () => {}, go: () => {} })
// Rendering on the "server" reads a store's initial state: make the stores read the state set by each test.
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

const { useData, whenSaved } = await import('../../store/data')
const { useUi } = await import('../../store/ui')
const { cardView } = await import('../../lib/calculators')
const { cycleView } = await import('../../lib/billingCycle')
const { ChatTab } = await import('./ChatTab')
const { LeftToSpendSheet } = await import('./LeftToSpendSheet')
const { openCardDetail, payAskedBill } = await import('./billActions')
const transactionService = await import('../../services/transactionService')

// Fake data only: the JJ-50 worked example, today 20 Dec 2569. Months are 0-based: 11 = December.
const TODAY = new Date(2026, 11, 20, 12)
const at = (m: number, day: number, y = 2026) => new Date(y, m, day, 12).toISOString()
const card = (over: Partial<CreditCard>): CreditCard => ({
  id: 'c', user_id: 'u', bank_name: 'Fake Bank', card_name: 'Fake Card', last_four_digits: '0000', card_color: '#000000',
  credit_limit: 80000, initial_balance: 0, interest_rate: 16, statement_day: 3, due_day: 23, is_pinned: false, sort_order: 0, limit_group: null, created_at: '', ...over,
})
let seq = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++seq}`, user_id: 'u', tx_date: at(11, 20), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'x', amount: 100,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null, to_account_id: null, is_edited: false, metadata: {}, created_at: '', ...over,
} as Transaction)
const charge = (cardId: string, amount: number, date: string) => tx({ amount, tx_date: date, payment_method: 'CREDIT_CARD', card_id: cardId })
const pay = (cardId: string, amount: number, date: string) =>
  tx({ type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', item_title: `ชำระบัตร ${cardId}`, amount, tx_date: date, card_id: cardId, metadata: { payment: { pay_type: 'custom', installment_amount: 0, installments: [] } } })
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
// 43,000 + 10,000 less B's ฿3,000 bill payment (no wallet: the default one) = ฿50,000.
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
const viewA = () => cycleView(cardView(A, [], [], rows(), TODAY), rows(), TODAY)
const render = () => renderToStaticMarkup(<ChatTab />)
const headerOf = (html: string) => html.slice(0, html.indexOf('</header>'))

beforeEach(() => {
  vi.clearAllMocks()
  useData.setState({
    accounts: [main, spare], cards: [A, B, C], installments: [], subscriptions: [rent], loans: [carLoan], transactions: example(),
    profile: null, user: { id: 'u' } as never, status: 'ready',
  })
  useUi.setState({ today: TODAY, chatWalletId: null, payWith: null, toast: null, toastAction: null, tab: 'chat', accountTab: 'wallets', debtTab: 'loan', cardId: null, walletDetailId: null })
})

describe('header "เหลือใช้ได้"', () => {
  it('shows ~฿25,800 with no date (worked example)', () => {
    const header = headerOf(render())
    expect(header).toContain('เหลือใช้ได้')
    expect(header).toContain('~฿25,800')
    expect(header).not.toContain('ถึง')
    expect(header).not.toContain('เงินเดือน')
  })

  it('has no red bill bell any more: the "paid?" row replaces it (PO 23 Dec)', () => {
    const header = headerOf(render())
    expect(header).not.toContain('ครบในอีก')
    expect(header).not.toContain('rose')
  })

  it('shows a negative amount as ~−฿X, not in red', () => {
    useData.setState({ accounts: [{ ...main, base_amount: 1000 }] })
    const header = headerOf(render())
    // 1,000 − 3,000 − 10,000 − 14,200
    expect(header).toContain('~−฿26,200')
    expect(header).not.toMatch(/text-rose-700[^>]*>~/)
  })

  it('with no card it is wallets less recurring payments', () => {
    useData.setState({ cards: [], transactions: [] })
    expect(headerOf(render())).toContain('~฿38,800')
  })
})

describe('sheet "เหลือใช้ได้ คิดยังไง"', () => {
  it('lists wallets, unpaid bills, loans and recurring, and the same total as the header', () => {
    const html = renderToStaticMarkup(<LeftToSpendSheet />)
    expect(html).toContain('เหลือใช้ได้ ~฿25,800')
    expect(html).toContain('เงินในกระเป๋าทั้งหมด')
    expect(html).toContain('฿50,000</span>')
    expect(html).toContain('− บิลบัตรที่ยังไม่จ่าย')
    expect(html).toContain('−฿10,000')
    expect(html).toContain('− สินเชื่อและจ่ายประจำที่ยังไม่จ่ายเดือนนี้')
    expect(html).toContain('−฿14,200')
    expect(html).toContain('ไม่หักยอดรูดรอบนี้ เพราะยังไม่ถึงกำหนดจ่าย · ทรัพย์สินสุทธิอยู่ที่หน้าบัญชีของฉัน')
  })

  it('hides the lines that are 0', () => {
    useData.setState({ cards: [], transactions: [], subscriptions: [], loans: [] })
    const html = renderToStaticMarkup(<LeftToSpendSheet />)
    expect(html).not.toContain('บิลบัตรที่ยังไม่จ่าย')
    expect(html).not.toContain('สินเชื่อและจ่ายประจำ')
    expect(html).toContain('~฿53,000')
  })
})

describe('"paid the bill?" row', () => {
  it('asks about A, due in 3 days', () => {
    const html = render()
    expect(html).toContain('บิล A ~฿10,000 ครบ 23 ธ.ค. (อีก 3 วัน) จ่ายแล้วหรือยัง?')
    expect(html).toContain('จ่ายเต็มบิลแล้ว')
    expect(html).toContain('จ่ายไม่เต็ม / ดูบิล ›')
  })

  it('sits above today\'s messages', () => {
    useData.setState({ transactions: [...example(), tx({ account_id: 'main', amount: 40, metadata: { message_id: 'm1', message_text: 'ข้าว 40' } })] })
    const html = render()
    expect(html.indexOf('จ่ายแล้วหรือยัง?')).toBeGreaterThan(html.indexOf('วันนี้ · '))
    expect(html.indexOf('จ่ายแล้วหรือยัง?')).toBeLessThan(html.indexOf('ข้าว 40'))
  })

  it('is not shown far from the due date, with no bill, or with no card', () => {
    useUi.setState({ today: new Date(2026, 11, 19, 12) })
    expect(render()).not.toContain('จ่ายแล้วหรือยัง?')
    useUi.setState({ today: TODAY })
    useData.setState({ cards: [] })
    expect(render()).not.toContain('จ่ายแล้วหรือยัง?')
  })

  it('shows overdue in neutral words, until the next statement date', () => {
    useUi.setState({ today: new Date(2026, 11, 27, 12) })
    const html = render()
    expect(html).toContain('บิล A ~฿10,000 (ครบไปเมื่อ 23 ธ.ค.) จ่ายแล้วหรือยัง?')
    expect(html.slice(html.indexOf('จ่ายแล้วหรือยัง?') - 600, html.indexOf('จ่ายแล้วหรือยัง?'))).not.toContain('rose')
    useUi.setState({ today: new Date(2027, 0, 3, 12) })
    expect(render()).not.toContain('(ครบไปเมื่อ')
  })

  it('asks about what is left after a part-payment', () => {
    useData.setState({ transactions: [...example(), pay('A', 4000, at(11, 18))] })
    expect(render()).toContain('บิล A ~฿6,000 ครบ 23 ธ.ค.')
  })

  it('disappears when its card is deleted', () => {
    useData.setState({ cards: [B, C], transactions: rows().filter((t) => t.card_id !== 'A') })
    expect(render()).not.toContain('จ่ายแล้วหรือยัง?')
  })
})

describe('[จ่ายเต็มบิลแล้ว]', () => {
  it('saves one payment of the bill from the default wallet, like PaySheet "เต็มบิล"', async () => {
    expect(await payAskedBill(viewA(), [spare, main])).toBe(true)
    const saved = rows().at(-1)!
    expect(saved).toMatchObject({
      type: 'CARD_BILL_PAYMENT', amount: 10000, card_id: 'A', card_name_snapshot: 'A', account_id: 'main', payment_method: 'CASH_TRANSFER',
      item_title: 'ชำระบัตร A (ตามยอด)', metadata: { payment: { pay_type: 'full', installment_amount: 0, installments: [] } },
    })
    expect(new Date(saved.tx_date).toDateString()).toBe(new Date().toDateString())
    expect(transactionService.addTransactions).toHaveBeenCalledTimes(1)
    expect(useUi.getState().toast).toBe('บันทึกจ่ายเต็มบิล ฿10,000 จากบัญชีหลักแล้ว')
    expect(useUi.getState().toastAction?.label).toBe('ยกเลิก')
  })

  it('keeps the header at ~฿25,800, drops the row and says the bill is paid', async () => {
    // Paid "today" = the fixed 20 Dec, so the cycle sees it.
    vi.useFakeTimers({ now: TODAY, toFake: ['Date'] })
    try {
      await payAskedBill(viewA(), [main, spare])
    } finally {
      vi.useRealTimers()
    }
    const html = render()
    expect(headerOf(html)).toContain('~฿25,800')
    expect(html).not.toContain('จ่ายแล้วหรือยัง?')
    expect(html).toContain('บิล ธ.ค. จ่ายครบแล้ว · ยอดรูดรอบนี้ ~฿1,800 ยังไม่ต้องจ่าย')
  })

  it('records only what is left of a part-paid bill', async () => {
    useData.setState({ transactions: [...example(), pay('A', 4000, at(11, 18))] })
    await payAskedBill(viewA(), [main])
    expect(rows().at(-1)?.amount).toBe(6000)
  })

  it('[ยกเลิก] deletes the payment: row and header as before', async () => {
    vi.useFakeTimers({ now: TODAY, toFake: ['Date'] })
    try {
      await payAskedBill(viewA(), [main, spare])
    } finally {
      vi.useRealTimers()
    }
    const id = rows().at(-1)!.id
    useUi.getState().toastAction!.run()
    await whenSaved()
    expect(rows().some((t) => t.id === id)).toBe(false)
    expect(transactionService.deleteTransaction).toHaveBeenCalledWith(id)
    const html = render()
    expect(html).toContain('บิล A ~฿10,000 ครบ 23 ธ.ค. (อีก 3 วัน) จ่ายแล้วหรือยัง?')
    expect(headerOf(html)).toContain('~฿25,800')
  })

  it('goes to the current default wallet; with none it is saved with no wallet', async () => {
    const other = { ...spare, is_default: true }
    await payAskedBill(viewA(), [{ ...main, is_default: false }, other])
    expect(rows().at(-1)?.account_id).toBe('spare')
    expect(useUi.getState().toast).toContain('จากสำรองแล้ว')
  })

  it('shows no toast and keeps nothing when saving fails', async () => {
    vi.mocked(transactionService.addTransactions).mockRejectedValueOnce(new Error('offline'))
    const before = rows().length
    expect(await payAskedBill(viewA(), [main])).toBe(false)
    expect(rows()).toHaveLength(before)
    expect(useUi.getState().toastAction).toBeNull()
  })
})

describe('[จ่ายไม่เต็ม / ดูบิล ›]', () => {
  it('opens the card in บัญชีของฉัน → บัตร', () => {
    openCardDetail('A')
    expect(useUi.getState()).toMatchObject({ tab: 'cards', accountTab: 'cards', debtTab: 'card', cardId: 'A', walletDetailId: null })
  })
})

describe('message after paying in full', () => {
  it('shows the green line under a PaySheet payment too, and not under a part-payment', () => {
    useData.setState({ transactions: [...example(), pay('A', 4000, at(11, 18))] })
    expect(render()).not.toContain('บิล ธ.ค. จ่ายครบแล้ว')
    useData.setState({ transactions: [...rows(), pay('A', 6000, at(11, 20))] })
    expect(render().match(/บิล ธ\.ค\. จ่ายครบแล้ว/g)).toHaveLength(1)
  })
})
