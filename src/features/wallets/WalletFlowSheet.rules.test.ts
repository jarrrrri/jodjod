import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account, Transaction } from '../../types/database'

// Nothing is saved anywhere: the services only record what they were given.
vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../../services/accountService', () => ({ addAccount: vi.fn(async () => {}), deleteAccount: vi.fn(async () => {}), updateAccount: vi.fn(async () => {}), listAccounts: vi.fn(async () => []) }))
vi.mock('../../services/transactionService', () => ({ addTransactions: vi.fn(async () => {}), listTransactions: vi.fn(async () => []) }))
vi.stubGlobal('window', globalThis)

const { useData } = await import('../../store/data')
const { walletBalance, walletsTotal } = await import('../../lib/wallets')
const { checkFlow, flowPreview, flowToast, flowWarning, saveFlow } = await import('./WalletFlowSheet.rules')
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
    const short = 'ยอดใน วอลเล็ต ไม่พอ มีแค่ ฿300'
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
