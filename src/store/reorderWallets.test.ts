import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account } from '../types/database'

vi.mock('../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../services/accountService', () => ({ updateAccount: vi.fn(async () => {}), listAccounts: vi.fn(async () => []) }))
vi.mock('../services/transactionService', () => ({ listTransactions: vi.fn(async () => []) }))
vi.stubGlobal('window', globalThis)

const accountService = await import('../services/accountService')
const { reorderWallets, useData } = await import('./data')
const { nextDefaultWallet, walletGroups } = await import('../lib/wallets')

const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const main = wallet({ id: 'main', is_default: true, sort_order: 0 })
const a = wallet({ id: 'a', sort_order: 1 })
const b = wallet({ id: 'b', sort_order: 2 })
const s = wallet({ id: 's', kind: 'save', sort_order: 3 })
const gone = wallet({ id: 'gone', sort_order: 9, archived_at: '2026-01-01' })
const update = vi.mocked(accountService.updateAccount)
const orderOf = () => Object.fromEntries(useData.getState().accounts.map((x) => [x.id, x.sort_order]))

beforeEach(() => {
  update.mockClear()
  update.mockImplementation(async () => {})
  useData.setState({ accounts: [main, a, b, s, gone], transactions: [], cards: [], user: { id: 'u' } as never, status: 'ready' })
})

describe('reorderWallets', () => {
  it('saves only the rows whose number changed and leaves the main and archived wallets alone', async () => {
    await reorderWallets(['b', 'a', 's'])
    expect(update.mock.calls.map((c) => c[0]).sort()).toEqual(['a', 'b'])
    expect(orderOf()).toMatchObject({ main: 0, a: 2, b: 1, s: 3, gone: 9 })
    const groups = walletGroups(useData.getState().accounts.filter((x) => !x.archived_at))
    expect(groups[0].wallets.map((w) => w.id)).toEqual(['main', 'b', 'a'])
  })

  it('writes nothing when the order is unchanged', async () => {
    await reorderWallets(['a', 'b', 's'])
    expect(update).not.toHaveBeenCalled()
  })

  it('rolls back when saving fails', async () => {
    update.mockRejectedValue(new Error('offline'))
    await reorderWallets(['b', 'a', 's'])
    expect(orderOf()).toMatchObject({ main: 0, a: 1, b: 2, s: 3 })
  })

  it('keeps nextDefaultWallet right after a reorder', async () => {
    await reorderWallets(['b', 'a', 's'])
    expect(nextDefaultWallet(useData.getState().accounts, 'main')?.id).toBe('b')
  })
})
