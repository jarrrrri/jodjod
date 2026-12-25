// JJ-05: deleting chat messages. All data is made up.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account, CreditCard, Loan, Transaction } from '../../types/database'
import type { Message } from './messageSelect'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../../services/transactionService', () => ({ addTransactions: vi.fn(), updateTransaction: vi.fn(), deleteTransaction: vi.fn(), deleteTransactions: vi.fn(), listTransactions: vi.fn(async () => []) }))
vi.stubGlobal('window', globalThis)
vi.stubGlobal('history', { pushState: () => {}, back: () => {}, go: () => {} })

const { useData } = await import('../../store/data')
const { useUi } = await import('../../store/ui')
const service = await import('../../services/transactionService')
const { cardView } = await import('../../lib/calculators')
const { loanView } = await import('../../lib/loans')
const { walletBalance } = await import('../../lib/wallets')
const m = await import('./messageSelect')

const TODAY = new Date(2027, 0, 10, 12)
const at = (d: number) => new Date(2027, 0, d, 12).toISOString()
const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const MAIN = wallet({ id: 'main', name: 'บัญชีหลัก', is_default: true, sort_order: 0, base_amount: 10000 })
const EW = wallet({ id: 'ew', kind: 'ewallet', name: 'วอลเล็ต', base_amount: 500 })
const CARD: CreditCard = {
  id: 'c', user_id: 'u', bank_name: 'Fake Bank', card_name: 'Fake Card', last_four_digits: '0000', card_color: '#000000',
  credit_limit: 80000, initial_balance: 6000, interest_rate: 16, statement_day: 5, due_day: 20, is_pinned: false, sort_order: 0, limit_group: null, created_at: '',
}
const LOAN: Loan = {
  id: 'l', user_id: 'u', type: 'personal', name: 'สินเชื่อทดสอบ', lender: null, base_balance: 50000, monthly_amount: 5000, due_day: 15,
  interest_rate: 12, total_months: 12, paid_months: 0, sort_order: 0, created_at: '',
}
const tx = (over: Partial<Transaction>): Transaction => ({
  id: crypto.randomUUID(), user_id: 'u', item_title: 'ข้าว', amount: 40, category: 'อาหาร', category_id: null, type: 'EXPENSE', payment_method: 'CASH_TRANSFER',
  card_id: null, card_name_snapshot: null, account_id: 'main', to_account_id: null, tx_date: at(8), is_edited: false, metadata: {}, created_at: '', ...over,
} as Transaction)
const msg = (...items: Transaction[]): Message => ({ id: items[0]?.metadata.message_id ?? items[0]?.id ?? crypto.randomUUID(), items })

let fail = false
function start(transactions: Transaction[]) {
  fail = false
  useData.setState({ user: { id: 'u' } as never, status: 'ready', accounts: [MAIN, EW], cards: [CARD], installments: [], subscriptions: [], loans: [LOAN], categories: [], transactions, profile: null })
  useUi.setState({ sheets: [], toast: null, today: TODAY })
  m.stopSelect()
}
const rows = () => useData.getState().transactions
const sheet = () => useUi.getState().sheets.at(-1) as Extract<ReturnType<typeof useUi.getState>['sheets'][number], { kind: 'confirm' }>

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const save = async () => {
    if (fail) throw new Error('offline')
  }
  vi.mocked(service.deleteTransaction).mockReset().mockImplementation(save)
  vi.mocked(service.deleteTransactions).mockReset().mockImplementation(save)
  vi.mocked(service.updateTransaction).mockReset().mockImplementation(save)
})

describe('swipe gesture', () => {
  it('is a swipe only past 10px and more sideways than down; otherwise a scroll or not yet known', () => {
    expect(m.gestureOf(8, 2)).toBeNull()
    expect(m.gestureOf(11, 5)).toBe('swipe')
    expect(m.gestureOf(-11, 5)).toBe('swipe')
    expect(m.gestureOf(12, 20)).toBe('scroll')
    expect(m.gestureOf(3, 11)).toBe('scroll')
  })

  it('follows the finger from closed or open, never left of 0 nor past 96px', () => {
    expect(m.dragOffset(false, 30)).toBe(30)
    expect(m.dragOffset(false, -30)).toBe(0)
    expect(m.dragOffset(false, 200)).toBe(96)
    expect(m.dragOffset(true, -20)).toBe(52)
    expect(m.dragOffset(true, 50)).toBe(96)
  })

  it('stays open at 72px when let go past 40px, otherwise closes', () => {
    expect(m.restOffset(41)).toBe(72)
    expect(m.restOffset(96)).toBe(72)
    expect(m.restOffset(40)).toBe(0)
    expect(m.restOffset(10)).toBe(0)
  })

  it('a long press is cancelled once the finger moves more than 10px', () => {
    expect(m.movedAway(6, 6)).toBe(false)
    expect(m.movedAway(0, 11)).toBe(true)
    expect(m.movedAway(-11, 0)).toBe(true)
    expect(m.LONG_PRESS_MS).toBe(520)
  })
})

describe('select mode', () => {
  beforeEach(() => start([]))

  it('the long press starts with that message picked; the "เลือก" button with none', () => {
    m.setOpen('a')
    m.startSelect('a')
    expect(m.useMessageSelect.getState()).toEqual({ selecting: true, selected: ['a'], open: null })
    m.stopSelect()
    m.startSelect()
    expect(m.useMessageSelect.getState()).toEqual({ selecting: true, selected: [], open: null })
  })

  it('a tap toggles a message; cancel clears the selection', () => {
    m.startSelect()
    m.toggleSelected('a')
    m.toggleSelected('b')
    m.toggleSelected('a')
    expect(m.useMessageSelect.getState().selected).toEqual(['b'])
    m.stopSelect()
    expect(m.useMessageSelect.getState()).toEqual({ selecting: false, selected: [], open: null })
  })

  it('counts only picked messages still on screen, in feed order', () => {
    const list = [{ id: 'a', items: [] }, { id: 'b', items: [] }, { id: 'c', items: [] }]
    expect(m.selectedOf(list, ['c', 'gone', 'a']).map((x) => x.id)).toEqual(['a', 'c'])
  })
})

describe('deleting messages', () => {
  it('asks first: "ลบ N ข้อความ?", how many rows, what is worked out again, and "ลบเลย"', () => {
    const a = tx({ metadata: { message_id: 'm1' } })
    const b = tx({ metadata: { message_id: 'm1' } })
    const c = tx({})
    start([a, b, c])
    m.confirmDelete([msg(a, b), msg(c)], () => {})
    const s = sheet()
    expect(s.kind).toBe('confirm')
    expect(s.title).toBe('ลบ 2 ข้อความ?')
    expect(s.body).toContain('3 รายการ')
    expect(s.body).toMatch(/สรุปรายเดือน.*บัตร.*กระเป๋าเงิน.*สินเชื่อ.*กู้คืนไม่ได้/)
    expect(s.yes).toBe('ลบเลย')
    // Cancelling leaves everything as it was.
    expect(rows()).toHaveLength(3)
    expect(service.deleteTransactions).not.toHaveBeenCalled()
  })

  it('deletes every row of every message in one call, shows a toast and leaves select mode', async () => {
    const a = tx({ metadata: { message_id: 'm1' } })
    const b = tx({ metadata: { message_id: 'm1' } })
    const c = tx({})
    const keep = tx({})
    start([a, b, c, keep])
    m.startSelect('m1')
    expect(await m.deleteMessages([msg(a, b), msg(c)], () => {})).toBe(true)
    expect(service.deleteTransactions).toHaveBeenCalledTimes(1)
    expect(vi.mocked(service.deleteTransactions).mock.calls[0][0].sort()).toEqual([a.id, b.id, c.id].sort())
    expect(rows().map((t) => t.id)).toEqual([keep.id])
    expect(useUi.getState().toast).toBe('ลบ 2 ข้อความแล้ว')
    expect(m.useMessageSelect.getState().selecting).toBe(false)
  })

  it('a failed save brings the messages back, shows the error and keeps the selection', async () => {
    const a = tx({})
    const b = tx({})
    start([a, b])
    m.startSelect(a.id)
    m.toggleSelected(b.id)
    fail = true
    expect(await m.deleteMessages([msg(a), msg(b)], () => {})).toBe(false)
    expect(rows()).toHaveLength(2)
    expect(useUi.getState().toast).toBe('บันทึกไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่')
    expect(m.useMessageSelect.getState()).toMatchObject({ selecting: true, selected: [a.id, b.id] })
  })

  it('a message with no amount was never saved: it only leaves the screen', async () => {
    start([])
    const dropLocal = vi.fn()
    m.confirmDelete([{ id: 'u1', items: [], text: 'สวัสดี' }], dropLocal)
    expect(sheet().body).toContain('จะหายไปจากแชทเท่านั้น')
    expect(await m.deleteMessages([{ id: 'u1', items: [] }], dropLocal)).toBe(true)
    expect(dropLocal).toHaveBeenCalledWith(['u1'])
    expect(service.deleteTransactions).not.toHaveBeenCalled()
    expect(service.deleteTransaction).not.toHaveBeenCalled()
  })

  it('a loan payment: the period goes back to unpaid and the principal left is worked out again', async () => {
    const paid = tx({ item_title: 'ค่างวด', amount: 5000, tx_date: at(9), metadata: { loan_id: 'l' } })
    start([paid])
    const before = loanView(LOAN, rows(), TODAY)
    expect(before.paidTx?.id).toBe(paid.id)
    expect(await m.deleteMessages([msg(paid)], () => {})).toBe(true)
    const after = loanView(LOAN, rows(), TODAY)
    expect(after.paidTx).toBeNull()
    expect(after.due).toBe(5000)
    expect(after.balance).toBe(50000)
    expect(after.balance).toBeGreaterThan(before.balance)
  })

  it('a card bill payment: the bill is due again and the wallet gets the money back', async () => {
    const spent = tx({ item_title: 'ของ', amount: 1000, payment_method: 'CREDIT_CARD', card_id: 'c', account_id: null, tx_date: at(2) })
    const due = cardView(CARD, [], [], [spent], TODAY)
    const payment = tx({
      type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', item_title: 'ชำระ', amount: 2000, card_id: 'c', tx_date: at(9),
      metadata: { payment: { pay_type: 'custom', installment_amount: 0, installments: [] } },
    })
    start([spent, payment])
    expect(cardView(CARD, [], [], rows(), TODAY).remaining).toBe(due.remaining - 2000)
    expect(walletBalance(MAIN, rows())).toBe(8000)
    expect(await m.deleteMessages([msg(payment)], () => {})).toBe(true)
    expect(cardView(CARD, [], [], rows(), TODAY).remaining).toBe(due.remaining)
    expect(walletBalance(MAIN, rows())).toBe(10000)
  })

  it('a move between wallets: both wallets go back to their earlier balance', async () => {
    const move = tx({ type: 'TRANSFER', item_title: 'โอน', amount: 300, account_id: 'main', to_account_id: 'ew', metadata: { transfer: 'wallet' } })
    start([move])
    expect([walletBalance(MAIN, rows()), walletBalance(EW, rows())]).toEqual([9700, 800])
    expect(await m.deleteMessages([msg(move)], () => {})).toBe(true)
    expect([walletBalance(MAIN, rows()), walletBalance(EW, rows())]).toEqual([10000, 500])
  })

  it('a recurring item: this month\'s row goes, the recurring item itself stays', async () => {
    const sub = tx({ item_title: 'สตรีมมิ่ง', amount: 199, metadata: { subscription_id: 's1' } })
    start([sub])
    useData.setState({ subscriptions: [{ id: 's1' } as never] })
    expect(await m.deleteMessages([msg(sub)], () => {})).toBe(true)
    expect(rows()).toEqual([])
    expect(useData.getState().subscriptions).toHaveLength(1)
    expect(walletBalance(MAIN, rows())).toBe(10000)
  })

  it('a statement import: all its rows go in one call', async () => {
    const statement = { fp: 'f', line: 'x', at: at(9) }
    const lines = [1, 2, 3].map((i) => tx({ item_title: `แถว ${i}`, amount: 100 * i, payment_method: 'CREDIT_CARD', card_id: 'c', account_id: null, metadata: { message_id: 'imp', statement, item_index: i } }))
    start(lines)
    expect(await m.deleteMessages([msg(...lines)], () => {})).toBe(true)
    expect(service.deleteTransactions).toHaveBeenCalledTimes(1)
    expect(vi.mocked(service.deleteTransactions).mock.calls[0][0]).toHaveLength(3)
    expect(rows()).toEqual([])
    expect(cardView(CARD, [], [], rows(), TODAY).normal).toBe(cardView(CARD, [], [], [], TODAY).normal)
  })
})
