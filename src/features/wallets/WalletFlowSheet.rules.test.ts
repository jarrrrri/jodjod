import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account, Transaction } from '../../types/database'

// Nothing is saved anywhere: the services only record what they were given.
vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../../services/accountService', () => ({ addAccount: vi.fn(async () => {}), deleteAccount: vi.fn(async () => {}), updateAccount: vi.fn(async () => {}), listAccounts: vi.fn(async () => []) }))
vi.mock('../../services/transactionService', () => ({ addTransactions: vi.fn(async () => {}), listTransactions: vi.fn(async () => []) }))
vi.mock('../../services/categoryService', () => ({ deleteCategory: vi.fn(async () => {}), listCategories: vi.fn(async () => []) }))
vi.stubGlobal('window', globalThis)

const { useData } = await import('../../store/data')
const { walletBalance, walletsTotal } = await import('../../lib/wallets')
const { monthSummary } = await import('../../lib/calculators')
const { toNumber } = await import('../../lib/format')
const { moneyOnly } = await import('../../components/ui/controls')
const { checkFlow, flowPreview, flowToast, flowWarning, saveFlow, submitFlow } = await import('./WalletFlowSheet.rules')
type FlowDraft = import('./WalletFlowSheet.rules').FlowDraft

// Made-up wallets and amounts.
const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const main = wallet({ id: 'main', name: 'บัญชีหลัก', is_default: true, sort_order: 0, base_amount: 2000 })
const ew = wallet({ id: 'ew', kind: 'ewallet', name: 'วอลเล็ต', sort_order: 4, base_amount: 300 })
const saved = wallet({ id: 'save', kind: 'save', type: 'ออมทรัพย์', name: 'เงินเก็บ', sort_order: 9 })

const draft = (over: Partial<FlowDraft>): FlowDraft => ({
  mode: 'in', amount: 0, source: 'เงินเดือน', title: '', category: { category: 'อาหาร', category_id: null }, toId: null, ...over,
})
const txs = () => useData.getState().transactions
const balanceOf = (w: Account) => walletBalance(w, txs())
/** An expense paid from the default wallet before, to put it below zero. */
const spent = (amount: number) =>
  ({ id: 'old', tx_date: new Date().toISOString(), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'ข้าว', amount, payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null, to_account_id: null, is_edited: false, metadata: {} }) as unknown as Transaction

beforeEach(() => {
  useData.setState({ accounts: [main, ew, saved], transactions: [], cards: [], categories: [], user: { id: 'u' } as never, status: 'ready' })
})

describe('checkFlow', () => {
  it('asks for an amount above 0 first, in every mode', () => {
    for (const mode of ['in', 'out', 'xfer'] as const) {
      expect(checkFlow(main, draft({ mode, amount: 0 }), [])).toEqual({ ok: false, error: 'ใส่จำนวนเงินมากกว่า 0' })
      expect(checkFlow(main, draft({ mode, amount: -5 }), [])).toEqual({ ok: false, error: 'ใส่จำนวนเงินมากกว่า 0' })
      expect(checkFlow(main, draft({ mode, amount: Number.NaN }), [])).toEqual({ ok: false, error: 'ใส่จำนวนเงินมากกว่า 0' })
    }
  })

  it('money in has no ceiling', () => {
    expect(checkFlow(ew, draft({ mode: 'in', amount: 1_000_000 }), [])).toEqual({ ok: true, warning: null })
  })

  it('does not pay or move more than the wallet holds, before asking for the title or the destination', () => {
    const short = 'ยอดใน วอลเล็ต มีแค่ ฿300'
    expect(checkFlow(ew, draft({ mode: 'out', amount: 301 }), [])).toEqual({ ok: false, error: short })
    expect(checkFlow(ew, draft({ mode: 'xfer', amount: 301 }), [])).toEqual({ ok: false, error: short })
    // All of it is fine.
    expect(checkFlow(ew, draft({ mode: 'out', amount: 300, title: 'ข้าว' }), [])).toEqual({ ok: true, warning: null })
  })

  it('asks what was paid for, then where the money goes', () => {
    expect(checkFlow(ew, draft({ mode: 'out', amount: 50, title: '   ' }), [])).toEqual({ ok: false, error: 'ใส่ชื่อรายการที่จ่าย' })
    expect(checkFlow(ew, draft({ mode: 'xfer', amount: 50 }), [])).toEqual({ ok: false, error: 'เลือกกระเป๋าปลายทาง' })
    expect(checkFlow(ew, draft({ mode: 'xfer', amount: 50, toId: 'ew' }), [])).toEqual({ ok: false, error: 'เลือกกระเป๋าปลายทาง' })
    expect(checkFlow(ew, draft({ mode: 'xfer', amount: 50, toId: 'save' }), [])).toEqual({ ok: true, warning: null })
  })

  it('lets a wallet that is below zero already pay more, with the warning (PO answer 3)', () => {
    const below = [spent(2500)]
    const warning = 'ยอดใน บัญชีหลัก ติดลบอยู่ ฿500 ลองแก้ยอดยกมาให้ตรงกับยอดจริง'
    expect(checkFlow(main, draft({ mode: 'out', amount: 100, title: 'ข้าว' }), below)).toEqual({ ok: true, warning })
    expect(checkFlow(main, draft({ mode: 'xfer', amount: 100, toId: 'ew' }), below)).toEqual({ ok: true, warning })
    expect(checkFlow(main, draft({ mode: 'in', amount: 100 }), below)).toEqual({ ok: true, warning: null })
    expect(flowWarning(main, 'out', below)).toBe(warning)
    expect(flowWarning(main, 'xfer', below)).toBe(warning)
    expect(flowWarning(main, 'in', below)).toBeNull()
    expect(flowWarning(main, 'out', [])).toBeNull()
  })
})

describe('flowPreview', () => {
  it('shows the balance before and after, below zero included', () => {
    expect(flowPreview(ew, { mode: 'in', amount: 1000 }, [])).toEqual({ before: 300, after: 1300 })
    expect(flowPreview(ew, { mode: 'out', amount: 500 }, [])).toEqual({ before: 300, after: -200 })
    expect(flowPreview(ew, { mode: 'xfer', amount: 0.1 }, [])).toEqual({ before: 300, after: 299.9 })
    expect(flowPreview(ew, { mode: 'out', amount: Number.NaN }, [])).toEqual({ before: 300, after: 300 })
  })
})

describe('flowToast', () => {
  it('says what was saved', () => {
    expect(flowToast(ew, { mode: 'in', amount: 1500 })).toBe('บันทึกเงินเข้า ฿1,500 แล้ว')
    expect(flowToast(ew, { mode: 'out', amount: 89.5 })).toBe('บันทึกจ่าย ฿89.50 จาก วอลเล็ต แล้ว')
    expect(flowToast(ew, { mode: 'xfer', amount: 200 })).toBe('โอน ฿200 แล้ว')
  })
})

describe('saveFlow', () => {
  it('records money in as income of the wallet, titled by where it came from', async () => {
    expect(await saveFlow(ew, draft({ mode: 'in', amount: 1000, source: 'งานเสริม' }))).toBe(true)
    expect(txs()[0]).toMatchObject({ type: 'INCOME', payment_method: 'CASH_TRANSFER', account_id: 'ew', item_title: 'งานเสริม', category: 'รายรับ', category_id: null })
    expect(new Date(txs()[0].tx_date).toDateString()).toBe(new Date().toDateString())
    expect(balanceOf(ew)).toBe(1300)
    expect(balanceOf(main)).toBe(2000)
  })

  it('records money out as an expense of the wallet, in the category picked', async () => {
    expect(await saveFlow(ew, draft({ mode: 'out', amount: 120, title: ' ค่าไฟ ', category: { category: 'บิล', category_id: null } }))).toBe(true)
    expect(await saveFlow(ew, draft({ mode: 'out', amount: 30, title: 'ชา', category: { category: 'อื่นๆ', category_id: 'mine' } }))).toBe(true)
    expect(txs().map((t) => [t.type, t.payment_method, t.account_id, t.item_title, t.category, t.category_id])).toEqual([
      ['EXPENSE', 'CASH_TRANSFER', 'ew', 'ค่าไฟ', 'บิล', null],
      ['EXPENSE', 'CASH_TRANSFER', 'ew', 'ชา', 'อื่นๆ', 'mine'],
    ])
    expect(balanceOf(ew)).toBe(150)
    expect(balanceOf(main)).toBe(2000)
  })

  it('records a transfer as one row that moves money between the two wallets only', async () => {
    const total = walletsTotal(useData.getState().accounts, txs())
    expect(await saveFlow(main, draft({ mode: 'xfer', amount: 700, toId: 'save' }))).toBe(true)
    expect(txs()).toHaveLength(1)
    expect(txs()[0]).toMatchObject({ type: 'TRANSFER', account_id: 'main', to_account_id: 'save', amount: 700, metadata: { transfer: 'wallet' } })
    expect(balanceOf(main)).toBe(1300)
    expect(balanceOf(saved)).toBe(700)
    expect(balanceOf(ew)).toBe(300)
    expect(walletsTotal(useData.getState().accounts, txs())).toBe(total)
  })

  it('saves nothing for a transfer to the same wallet or with no destination', async () => {
    expect(await saveFlow(main, draft({ mode: 'xfer', amount: 10, toId: 'main' }))).toBe(false)
    expect(await saveFlow(main, draft({ mode: 'xfer', amount: 10, toId: null }))).toBe(false)
    expect(txs()).toEqual([])
  })
})

describe('amount as typed in the sheet', () => {
  // The sheet keeps only digits, dots and commas, then reads that with toNumber.
  const typed = (text: string) => toNumber(moneyOnly(text))

  it('reads commas, satang and spaces', () => {
    expect(typed('1,234.50')).toBe(1234.5)
    expect(typed(' 12 ')).toBe(12)
    expect(typed('.5')).toBe(0.5)
    expect(typed('5.')).toBe(5)
    expect(typed('0.005')).toBe(0.01)
    expect(typed('100.999')).toBe(101)
  })

  it('turns a minus sign into a plain number, so a negative can never be typed', () => {
    expect(typed('-50')).toBe(50)
  })

  it('refuses nothing, zero, a lone dot and two dots, in every mode', () => {
    for (const text of ['', ' ', '.', ',', '0', '0.00', '0.004', '1.2.3', 'abc']) {
      for (const mode of ['in', 'out', 'xfer'] as const) {
        expect(checkFlow(ew, draft({ mode, amount: typed(text), title: 'x', toId: 'save' }), []), `${mode} "${text}"`).toEqual({ ok: false, error: 'ใส่จำนวนเงินมากกว่า 0' })
      }
    }
  })

  it('a smallest amount of 0.01 is accepted', () => {
    expect(checkFlow(ew, draft({ mode: 'in', amount: typed('0.01') }), [])).toEqual({ ok: true, warning: null })
  })
})

describe('paying up to the balance', () => {
  it('saves a payment or transfer equal to the balance, leaving 0', async () => {
    expect(checkFlow(ew, draft({ mode: 'out', amount: 300, title: 'ข้าว' }), [])).toEqual({ ok: true, warning: null })
    expect(checkFlow(ew, draft({ mode: 'xfer', amount: 300, toId: 'save' }), [])).toEqual({ ok: true, warning: null })
    expect(flowPreview(ew, { mode: 'out', amount: 300 }, [])).toEqual({ before: 300, after: 0 })
    await saveFlow(ew, draft({ mode: 'xfer', amount: 300, toId: 'save' }))
    expect(balanceOf(ew)).toBe(0)
    expect(balanceOf(saved)).toBe(300)
  })

  it('refuses 0.01 over the balance, for both modes, and says how much there is', () => {
    const short = 'ยอดใน วอลเล็ต มีแค่ ฿300'
    expect(checkFlow(ew, draft({ mode: 'out', amount: 300.01, title: 'ข้าว' }), [])).toEqual({ ok: false, error: short })
    expect(checkFlow(ew, draft({ mode: 'xfer', amount: 300.01, toId: 'save' }), [])).toEqual({ ok: false, error: short })
  })

  it('compares satang without float drift, after earlier rows', () => {
    const wal = wallet({ id: 'f', name: 'ทดสอบ', base_amount: 0.7, sort_order: 2 })
    const out = (amount: number) => ({ ...spent(amount), id: `o${amount}`, account_id: 'f' }) as Transaction
    // 0.7 - 0.1 is 0.6 up to float rounding; paying 0.6 must work and 0.61 must not.
    expect(checkFlow(wal, draft({ mode: 'out', amount: 0.6, title: 'x' }), [out(0.1)])).toEqual({ ok: true, warning: null })
    expect(checkFlow(wal, draft({ mode: 'out', amount: 0.61, title: 'x' }), [out(0.1)]).ok).toBe(false)
    const rows = [out(0.1), out(0.2)]
    expect(checkFlow(wal, draft({ mode: 'out', amount: 0.4, title: 'x' }), rows)).toEqual({ ok: true, warning: null })
    expect(checkFlow(wal, draft({ mode: 'out', amount: 0.41, title: 'x' }), rows).ok).toBe(false)
  })

  it('a wallet at exactly 0 refuses any payment, but takes money in', () => {
    const empty = wallet({ id: 'e', name: 'ว่าง', base_amount: 0 })
    expect(checkFlow(empty, draft({ mode: 'out', amount: 0.01, title: 'x' }), [])).toEqual({ ok: false, error: 'ยอดใน ว่าง มีแค่ ฿0' })
    expect(checkFlow(empty, draft({ mode: 'in', amount: 0.01 }), [])).toEqual({ ok: true, warning: null })
  })
})

describe('a wallet below zero already', () => {
  it('saves a payment, a transfer, and keeps the warning only for money out', async () => {
    useData.setState({ transactions: [spent(2500)] })
    const d = draft({ mode: 'out', amount: 100, title: 'ข้าว' })
    expect(checkFlow(main, d, txs()).ok).toBe(true)
    expect(flowPreview(main, d, txs())).toEqual({ before: -500, after: -600 })
    expect(await saveFlow(main, d)).toBe(true)
    expect(balanceOf(main)).toBe(-600)
  })

  it('still asks for the title and the destination when it is below zero', () => {
    const below = [spent(2500)]
    expect(checkFlow(main, draft({ mode: 'out', amount: 100 }), below)).toEqual({ ok: false, error: 'ใส่ชื่อรายการที่จ่าย' })
    expect(checkFlow(main, draft({ mode: 'xfer', amount: 100 }), below)).toEqual({ ok: false, error: 'เลือกกระเป๋าปลายทาง' })
  })

  it('money in raises it back, and the warning is gone once it is not below zero', () => {
    const below = [spent(2500)]
    expect(flowPreview(main, { mode: 'in', amount: 500 }, below)).toEqual({ before: -500, after: 0 })
    expect(flowWarning(main, 'out', [spent(2000)])).toBeNull()
  })
})

describe('transfers', () => {
  it('refuses a transfer to the wallet itself, in the check and when saving', async () => {
    expect(checkFlow(ew, draft({ mode: 'xfer', amount: 10, toId: 'ew' }), [])).toEqual({ ok: false, error: 'เลือกกระเป๋าปลายทาง' })
    expect(await saveFlow(ew, draft({ mode: 'xfer', amount: 10, toId: 'ew' }))).toBe(false)
    expect(txs()).toEqual([])
  })

  it('moves money to savings and back, and the total of all wallets stays', async () => {
    const total = () => walletsTotal(useData.getState().accounts, txs())
    const start = total()
    await saveFlow(main, draft({ mode: 'xfer', amount: 123.45, toId: 'save' }))
    expect(balanceOf(saved)).toBe(123.45)
    expect(total()).toBe(start)
    await saveFlow(saved, draft({ mode: 'xfer', amount: 23.45, toId: 'ew' }))
    expect(balanceOf(saved)).toBe(100)
    expect(balanceOf(ew)).toBe(323.45)
    expect(balanceOf(main)).toBe(1876.55)
    expect(total()).toBe(start)
  })

  it('refuses a destination that does not exist', async () => {
    expect(await saveFlow(main, draft({ mode: 'xfer', amount: 10, toId: 'gone' }))).toBe(false)
    expect(txs()).toEqual([])
  })

  it('names the transfer after both wallets', async () => {
    await saveFlow(main, draft({ mode: 'xfer', amount: 10, toId: 'save' }))
    expect(txs()[0]).toMatchObject({ item_title: 'โอนจาก บัญชีหลัก ไป เงินเก็บ', payment_method: 'CASH_TRANSFER', card_id: null })
  })
})

describe('rows saved', () => {
  it('money in from the default wallet keeps its own id, never null', async () => {
    await saveFlow(main, draft({ mode: 'in', amount: 10 }))
    expect(txs()[0].account_id).toBe('main')
    expect(txs()[0].to_account_id ?? null).toBeNull()
  })

  it('a title with spaces is trimmed and an income source is kept as picked', async () => {
    await saveFlow(ew, draft({ mode: 'in', amount: 10, source: 'คืนเงิน' }))
    expect(txs()[0].item_title).toBe('คืนเงิน')
  })

  it('an expense in a category of the user’s, after that category is deleted, falls back to others and still counts', async () => {
    useData.setState({ categories: [{ id: 'mine', label: 'กาแฟ', kind: 'out', color: 1, keywords: [] } as never] })
    await saveFlow(ew, draft({ mode: 'out', amount: 40, title: 'ลาเต้', category: { category: 'อื่นๆ', category_id: 'mine' } }))
    const { deleteCategory } = await import('../../store/data')
    await deleteCategory('mine')
    expect(txs()[0]).toMatchObject({ category: 'อื่นๆ', category_id: null, account_id: 'ew', amount: 40 })
    expect(balanceOf(ew)).toBe(260)
  })
})

describe('month summary', () => {
  it('counts money in as income and money out as expense, never a transfer', async () => {
    const now = new Date()
    await saveFlow(ew, draft({ mode: 'in', amount: 1000 }))
    await saveFlow(ew, draft({ mode: 'out', amount: 250.5, title: 'ข้าว' }))
    await saveFlow(main, draft({ mode: 'xfer', amount: 700, toId: 'save' }))
    const s = monthSummary(txs(), now.getFullYear(), now.getMonth(), now)
    expect(s.income).toBe(1000)
    expect(s.expense).toBe(250.5)
    expect(s.net).toBe(749.5)
    expect(s.days.flatMap((d) => d.transactions)).toHaveLength(3)
  })

  it('a transfer alone changes neither income nor expense', async () => {
    const now = new Date()
    await saveFlow(main, draft({ mode: 'xfer', amount: 700, toId: 'save' }))
    const s = monthSummary(txs(), now.getFullYear(), now.getMonth(), now)
    expect([s.income, s.expense, s.net]).toEqual([0, 0, 0])
  })
})

describe('submitFlow: pressing save again before the sheet closes', () => {
  /** Lets the save started by submitFlow finish. */
  const settle = () => new Promise((r) => setTimeout(r, 0))

  it('saves one row however many times it is pressed, in every mode', async () => {
    const drafts = [draft({ mode: 'in', amount: 100 }), draft({ mode: 'out', amount: 50, title: 'ข้าว' }), draft({ mode: 'xfer', amount: 20, toId: 'save' })]
    for (const d of drafts) {
      useData.setState({ transactions: [] })
      const ref = { current: false }
      expect(submitFlow(ew, d, txs(), ref)).toBe(true)
      expect(submitFlow(ew, d, txs(), ref)).toBe(true)
      expect(submitFlow(ew, d, txs(), ref)).toBe(true)
      await settle()
      expect(txs()).toHaveLength(1)
    }
  })

  it('saves one row from a wallet below zero already, where the check would pass again', async () => {
    for (const d of [draft({ mode: 'out', amount: 100, title: 'ข้าว' }), draft({ mode: 'xfer', amount: 100, toId: 'ew' })]) {
      useData.setState({ transactions: [spent(2500)] })
      const ref = { current: false }
      submitFlow(main, d, txs(), ref)
      await settle()
      expect(checkFlow(main, d, txs()).ok).toBe(true)
      submitFlow(main, d, txs(), ref)
      await settle()
      expect(txs()).toHaveLength(2)
    }
  })

  it('a press that fails the check saves nothing and can be pressed again once fixed', async () => {
    const ref = { current: false }
    expect(submitFlow(ew, draft({ mode: 'out', amount: 50, title: '' }), txs(), ref)).toBe(false)
    expect(ref.current).toBe(false)
    expect(submitFlow(ew, draft({ mode: 'out', amount: 50, title: 'ข้าว' }), txs(), ref)).toBe(true)
    await settle()
    expect(txs()).toHaveLength(1)
  })

  it('a new opening of the sheet, with its own ref, saves again', async () => {
    const d = draft({ mode: 'in', amount: 10 })
    submitFlow(ew, d, txs(), { current: false })
    submitFlow(ew, d, txs(), { current: false })
    await settle()
    expect(txs()).toHaveLength(2)
  })
})
