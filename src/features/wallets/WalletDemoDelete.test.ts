// JJ-47: in demo mode every wallet delete goes from the store through archive_wallet of lib/db, which
// emulates migration 0012. Real services, fake localStorage. All data is made up.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account, Transaction } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.stubGlobal('window', { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout, addEventListener: () => {}, removeEventListener: () => {} })
vi.stubGlobal('history', { pushState: () => {}, replaceState: () => {}, go: () => {} })
const memory = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, v),
  removeItem: (k: string) => void memory.delete(k),
})

const { archiveWallet, setDefaultWallet, useData } = await import('../../store/data')
const { useUi } = await import('../../store/ui')
const { walletBalance } = await import('../../lib/wallets')

const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'demo', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: false, is_default: false, created_at: '', ...over,
})
const tx = (over: Partial<Transaction>): Transaction => ({
  id: 't', user_id: 'demo', tx_date: '2026-12-20T10:00:00', type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'ข้าว', amount: 300,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null, to_account_id: null, is_edited: false,
  metadata: {}, created_at: '', ...over,
})
const ACCOUNTS = [
  wallet({ id: 'main', name: 'หลัก', is_default: true, show_in_chat: true, sort_order: 0, base_amount: 1000 }),
  wallet({ id: 'b', kind: 'ewallet', type: 'e-Wallet', sort_order: 1, base_amount: 0.1 }),
  wallet({ id: 'c', kind: 'cash', type: 'เงินสด', sort_order: 2, base_amount: 0.2 }),
  wallet({ id: 'fund', kind: 'invest', type: 'หุ้น', sort_order: 3 }),
]
const ROWS = [tx({ id: 'rice', amount: 300.3 }), tx({ id: 'dep', type: 'TRANSFER', amount: 100, account_id: 'fund', metadata: { transfer: 'deposit' } })]

const stored = () => JSON.parse(memory.get('jodjai:demo')!) as { accounts: Account[]; transactions: Transaction[] }
const flags = (list: Account[]) => list.map((a) => [a.id, a.is_default, !!a.archived_at])
const pins = (list: Transaction[]) => list.map((t) => [t.id, t.account_id, t.to_account_id])
const sameAsDemo = () => {
  expect(flags(useData.getState().accounts)).toEqual(flags(stored().accounts))
  expect(pins(useData.getState().transactions)).toEqual(pins(stored().transactions))
}
const balance = (id: string) => walletBalance(useData.getState().accounts.find((a) => a.id === id)!, useData.getState().transactions)

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  memory.clear()
  memory.set('jodjai:demo', JSON.stringify({ accounts: ACCOUNTS, transactions: ROWS }))
  useData.setState({ accounts: structuredClone(ACCOUNTS), transactions: structuredClone(ROWS), cards: [], categories: [], user: { id: 'demo' } as never, status: 'ready' })
  useUi.setState({ chatWalletId: null, sheets: [], toast: null })
})

describe('demo mode: deleting wallets through the store (JJ-47)', () => {
  it('a wallet that is not the default is hidden; the default, rows and balances stay', async () => {
    const main = balance('main')
    expect(await archiveWallet('b')).toBe(true)
    expect(stored().accounts.find((a) => a.id === 'b')!.archived_at).toEqual(expect.any(String))
    expect(stored().accounts.find((a) => a.id === 'main')!.is_default).toBe(true)
    expect(balance('main')).toBe(main)
    expect(useUi.getState().toast).toBeNull()
    sameAsDemo()
  })

  it('the default: the next wallet becomes it, its rows pinned to the old default, as in the store', async () => {
    const c = balance('c')
    expect(await archiveWallet('main')).toBe(true)
    expect(flags(stored().accounts)).toEqual([
      ['main', false, true],
      ['b', true, false],
      ['c', false, false],
      ['fund', false, false],
    ])
    expect(stored().accounts.find((a) => a.id === 'b')!.show_in_chat).toBe(true)
    expect(balance('b')).toBe(0.1)
    expect(balance('c')).toBe(c)
    sameAsDemo()
  })

  it('switch to b, then delete main (now not the default) right away: both saved, b stays the default', async () => {
    expect(await Promise.all([setDefaultWallet('b'), archiveWallet('main')])).toEqual([true, true])
    expect(flags(stored().accounts).filter(([, d]) => d)).toEqual([['b', true, false]])
    expect(useUi.getState().toast).toBeNull()
    sameAsDemo()
  })

  it('the last wallet in use is refused by the store with its toast, and the demo data is not touched', async () => {
    expect(await archiveWallet('b')).toBe(true)
    expect(await archiveWallet('main')).toBe(true)
    const before = memory.get('jodjai:demo')
    expect(await archiveWallet('c')).toBe(false)
    expect(useUi.getState().toast).toBe('ต้องมีอย่างน้อยหนึ่งบัญชี')
    expect(memory.get('jodjai:demo')).toBe(before)
    expect(flags(useData.getState().accounts).filter(([, d]) => d)).toEqual([['c', true, false]])
    sameAsDemo()
  })

  it('an investment is not a wallet: archiveWallet does nothing', async () => {
    const before = memory.get('jodjai:demo')
    expect(await archiveWallet('fund')).toBe(false)
    expect(memory.get('jodjai:demo')).toBe(before)
  })
})
