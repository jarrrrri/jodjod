// JJ-28: what the form says about a move between wallets, and about old deposits and withdrawals.
import type { ReactElement, ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand/vanilla'
import type { Account, Transaction } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../../services/transactionService', () => ({ addTransactions: vi.fn(), updateTransaction: vi.fn(), deleteTransaction: vi.fn(), listTransactions: vi.fn(async () => []) }))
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
// Keeps the props of the save and delete buttons, so a test can press delete without a browser.
let buttons: { onDelete?: () => void } = {}
vi.mock('../../components/ui/controls', async (original) => {
  const real = await original<typeof import('../../components/ui/controls')>()
  return { ...real, FormButtons: (props: Parameters<typeof real.FormButtons>[0]) => ((buttons = props), real.FormButtons(props)) }
})

const { deleteTransaction, editPayment, useData } = await import('../../store/data')
const { useUi } = await import('../../store/ui')
const { walletBalance } = await import('../../lib/wallets')
const { TransactionForm } = await import('./TransactionForm')

// Made-up wallets and rows.
const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const main = wallet({ id: 'main', name: 'บัญชีหลัก', is_default: true, sort_order: 0, base_amount: 1000 })
const b = wallet({ id: 'b', kind: 'ewallet', type: 'e-Wallet', name: 'ใบบี', base_amount: 500, color: 5 })
const save = wallet({ id: 'save', kind: 'save', type: 'ออมทรัพย์', name: 'ใบออม', base_amount: 200, sort_order: 3, show_in_chat: false })
const fund = wallet({ id: 'fund', kind: 'invest', type: 'หุ้น', name: 'พอร์ต', sort_order: 4 })
const archived_at = '2026-12-21T00:00:00Z'
const date = new Date('2026-12-20T10:00:30')
const tx = (over: Partial<Transaction>): Transaction => ({
  id: 't', user_id: 'u', tx_date: date.toISOString(), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'ข้าว', amount: 300,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null, to_account_id: null, is_edited: false,
  metadata: {}, created_at: '', ...over,
})
const move = (over: Partial<Transaction> = {}) =>
  tx({ type: 'TRANSFER', category: 'โอนเงิน' as never, item_title: 'โอน', amount: 100, account_id: 'main', to_account_id: 'b', metadata: { transfer: 'wallet' }, ...over })

const text = (node: ReactNode) => renderToStaticMarkup(node as ReactElement).replace(/<[^>]+>/g, '')
const form = (t: Transaction) => text(<TransactionForm tx={t} date={date} />)
/** What the question says after pressing delete. */
function deleteBody(t: Transaction) {
  form(t)
  buttons.onDelete!()
  const sheet = useUi.getState().sheets.at(-1)
  return sheet?.kind === 'confirm' ? sheet.body : undefined
}

beforeEach(() => {
  useData.setState({ accounts: [main, b, save, fund], transactions: [], cards: [], loans: [], categories: [], user: { id: 'u' } as never, status: 'ready' })
  useUi.setState({ sheets: [], today: date })
})

describe('a move between wallets', () => {
  const says = (from: string, to: string) => `โอนจาก ${from} ไป ${to} · ไม่นับเป็นรายรับ/รายจ่าย แก้ยอดแล้วยอดของทั้งสองกระเป๋าจะคำนวณใหม่ให้`
  const asks = (from: string, to: string) => `ยอดของ ${from} และ ${to} จะกลับไปเหมือนก่อนโอน ลบแล้วกู้คืนไม่ได้`

  it.each([
    ['both in use', [main, b], {}, 'บัญชีหลัก', 'ใบบี'],
    ['no source: the default wallet', [main, b], { account_id: null }, 'บัญชีหลัก', 'ใบบี'],
    ['the destination deleted', [main, { ...b, archived_at }], {}, 'บัญชีหลัก', 'ใบบี (ลบแล้ว)'],
    ['the source deleted', [main, { ...b, archived_at }], { account_id: 'b', to_account_id: 'main' }, 'ใบบี (ลบแล้ว)', 'บัญชีหลัก'],
    ['the destination gone', [main, b], { to_account_id: null }, 'บัญชีหลัก', 'กระเป๋าที่ลบแล้ว'],
    ['the source gone', [main, b], { account_id: 'x' }, 'กระเป๋าที่ลบแล้ว', 'ใบบี'],
  ])('names both, %s', (_, accounts, over, from, to) => {
    useData.setState({ accounts })
    const html = form(move(over))
    expect(html).toContain(says(from, to))
    expect(html).not.toContain('ฝากเข้า')
    expect(deleteBody(move(over))).toBe(asks(from, to))
  })

  it('moves the new amount after an edit, and gives it back when deleted', async () => {
    const balances = () => [main, b].map((w) => walletBalance(w, useData.getState().transactions))
    useData.setState({ transactions: [move()] })
    expect(balances()).toEqual([900, 600])
    await editPayment('t', { title: 'โอน', amount: 250, date })
    expect(balances()).toEqual([750, 750])
    expect(useData.getState().transactions[0]).toMatchObject({ account_id: 'main', to_account_id: 'b' })
    await deleteTransaction('t')
    expect(balances()).toEqual([1000, 500])
  })
})

describe('deposits and withdrawals', () => {
  it.each([
    ['deposit', 'fund', 'ฝากเข้า พอร์ต', 'ฝาก'],
    ['withdraw', 'fund', 'ถอนจาก พอร์ต', 'ถอน'],
    ['deposit', 'save', 'ฝากเข้า ใบออม', 'ฝาก'],
    ['withdraw', 'save', 'ถอนจาก ใบออม', 'ถอน'],
    ['deposit', null, 'ฝากเข้า บัญชีที่ลบแล้ว', 'ฝาก'],
  ] as const)('say the same as before: %s, %s', (transfer, account_id, says, word) => {
    const t = move({ account_id, to_account_id: null, metadata: { transfer } })
    expect(form(t)).toContain(`${says} · ไม่นับเป็นรายจ่าย/รายรับ แก้ยอดแล้วยอดในบัญชีและเงินสดคงเหลือจะคำนวณใหม่ให้`)
    expect(deleteBody(t)).toBe(`ยอดในบัญชีและเงินสดคงเหลือจะกลับไปเหมือนก่อน${word} ลบแล้วกู้คืนไม่ได้`)
  })
})
