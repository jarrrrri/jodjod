import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account, Transaction } from '../types/database'

// Demo mode: no Supabase client, rows live in a fake localStorage. All data is made up.
vi.mock('./supabase', () => ({ supabase: null, isDemo: true }))
const memory = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, v),
  removeItem: (k: string) => void memory.delete(k),
})

const { db } = await import('./db')
const KEY = 'jodjai:demo'
const save = (store: Record<string, unknown>) => memory.set(KEY, JSON.stringify(store))
const stored = () => JSON.parse(memory.get(KEY) ?? '{}') as { accounts: Account[]; transactions: Transaction[] }

// An account as 0007 saved it: no wallet columns.
const old = (over: Partial<Account>) =>
  ({ id: 'a1', user_id: 'demo', kind: 'save', type: 'ออมทรัพย์', name: 'เก่า', institution: null, base_amount: 10, value_updated_at: null, sort_order: 1, created_at: '', ...over }) as Account
const oldTx = (over: Record<string, unknown>) => ({ id: 't1', type: 'TRANSFER', amount: 5, metadata: { transfer: 'deposit' }, ...over })

beforeEach(() => memory.clear())

describe('demo db: the default wallet', () => {
  it('is made once for an empty store, with the values the database gives', async () => {
    const [w, ...rest] = await db.list('accounts')
    expect(rest).toEqual([])
    expect(w).toMatchObject({ kind: 'bank', type: 'บัญชีธนาคาร', name: 'บัญชีหลัก', base_amount: 0, sort_order: 0, color: 0, show_in_chat: true, is_default: true })
  })
  it('is made once for old data, in front, and the old accounts are kept', async () => {
    save({ accounts: [old({ id: 'a1' }), old({ id: 'a2', kind: 'invest', type: 'หุ้น' })], transactions: [] })
    const list = await db.list('accounts')
    expect(list.map((a) => a.id).slice(1)).toEqual(['a1', 'a2'])
    expect(list.filter((a) => a.is_default)).toHaveLength(1)
    expect(list[0].is_default).toBe(true)
  })
  it('keeps its id when read again, and again after other writes', async () => {
    save({ accounts: [old({})], transactions: [] })
    const first = (await db.list('accounts')).find((a) => a.is_default)!
    expect((await db.list('accounts')).find((a) => a.is_default)!.id).toBe(first.id)
    await db.update('accounts', 'a1', { name: 'ใหม่' })
    await db.insert('accounts', [{ ...old({ id: 'a3' }), color: 0, show_in_chat: true, is_default: false }])
    const all = await db.list('accounts')
    expect(all.filter((a) => a.is_default).map((a) => a.id)).toEqual([first.id])
    expect(stored().accounts.filter((a) => a.is_default)).toHaveLength(1)
  })
  it('is saved on the first read, so a second page load finds it', async () => {
    save({ accounts: [], transactions: [] })
    await db.list('accounts')
    expect(stored().accounts).toHaveLength(1)
  })
  it('is not added when the store already has one', async () => {
    save({ accounts: [old({ id: 'main', is_default: true, color: 2, show_in_chat: false })], transactions: [] })
    const list = await db.list('accounts')
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ id: 'main', color: 2, show_in_chat: false })
  })
  it('fills color, show_in_chat and is_default on old accounts like the column defaults', async () => {
    save({ accounts: [old({})], transactions: [] })
    const a = (await db.list('accounts')).find((x) => x.id === 'a1')!
    expect(a).toMatchObject({ color: 0, show_in_chat: true, is_default: false })
  })
  it('does not turn a kept false or 0 into the default', async () => {
    save({ accounts: [old({ id: 'a1', color: 0, show_in_chat: false, is_default: false } as Partial<Account>)], transactions: [] })
    expect((await db.list('accounts')).find((x) => x.id === 'a1')!.show_in_chat).toBe(false)
  })
  it('does not touch other tables’ reads', async () => {
    save({ transactions: [oldTx({})] })
    expect(await db.list('transactions')).toHaveLength(1)
    expect(stored().accounts).toHaveLength(1)
  })
})

describe('demo db: savings "กองทุน"', () => {
  it('become investments of type กองทุนรวม, other savings stay', async () => {
    save({ accounts: [old({ id: 'f', type: 'กองทุน' }), old({ id: 's', type: 'ฝากประจำ' }), old({ id: 'k', kind: 'invest', type: 'กองทุน' })], transactions: [] })
    const by = Object.fromEntries((await db.list('accounts')).map((a) => [a.id, a]))
    expect(by.f).toMatchObject({ kind: 'invest', type: 'กองทุนรวม', base_amount: 10 })
    expect(by.s).toMatchObject({ kind: 'save', type: 'ฝากประจำ' })
    // already an investment: left as it was, like the migration's where clause
    expect(by.k).toMatchObject({ kind: 'invest', type: 'กองทุน' })
  })
  it('keeps the transfers of the converted account', async () => {
    save({ accounts: [old({ id: 'f', type: 'กองทุน' })], transactions: [oldTx({ account_id: 'f' })] })
    await db.list('accounts')
    expect((await db.list('transactions'))[0]).toMatchObject({ account_id: 'f' })
  })
  it('converting twice changes nothing more', async () => {
    save({ accounts: [old({ id: 'f', type: 'กองทุน' })], transactions: [] })
    const once = await db.list('accounts')
    expect(await db.list('accounts')).toEqual(once)
  })
})

describe('demo db: removing an account', () => {
  it('unlinks account_id and to_account_id of every row, and only for that account', async () => {
    save({
      accounts: [old({ id: 'a1' }), old({ id: 'a2' })],
      transactions: [
        oldTx({ id: 't1', account_id: 'a1', to_account_id: 'a2' }),
        oldTx({ id: 't2', account_id: 'a2', to_account_id: 'a1' }),
        oldTx({ id: 't3', account_id: 'a1', to_account_id: 'a1' }),
        oldTx({ id: 't4', account_id: 'a2' }),
        oldTx({ id: 't5' }),
      ],
    })
    await db.remove('accounts', 'a1')
    const rows = Object.fromEntries((await db.list('transactions')).map((t) => [t.id, [t.account_id ?? null, t.to_account_id ?? null]]))
    expect(rows).toEqual({ t1: [null, 'a2'], t2: ['a2', null], t3: [null, null], t4: ['a2', null], t5: [null, null] })
    expect((await db.list('accounts')).map((a) => a.id)).not.toContain('a1')
  })
  it('keeps the rows themselves', async () => {
    save({ accounts: [old({ id: 'a1' })], transactions: [oldTx({ account_id: 'a1' })] })
    await db.remove('accounts', 'a1')
    expect(await db.list('transactions')).toHaveLength(1)
  })
  it('does not unlink card or category columns', async () => {
    save({ accounts: [old({ id: 'a1' })], transactions: [oldTx({ account_id: 'a1', card_id: 'c1', category_id: 'k1' })] })
    await db.remove('accounts', 'a1')
    expect((await db.list('transactions'))[0]).toMatchObject({ card_id: 'c1', category_id: 'k1' })
  })
  it('leaves the default wallet and its rows as they are, like the delete policy', async () => {
    save({ accounts: [old({ id: 'main', kind: 'bank', is_default: true } as Partial<Account>)], transactions: [oldTx({ account_id: 'main', to_account_id: 'main' })] })
    await db.remove('accounts', 'main')
    expect((await db.list('accounts')).map((a) => [a.id, a.is_default])).toEqual([['main', true]])
    expect((await db.list('transactions'))[0]).toMatchObject({ account_id: 'main', to_account_id: 'main' })
  })
  it('will not make the default wallet an ordinary one, like the trigger', async () => {
    save({ accounts: [old({ id: 'main', kind: 'bank', is_default: true } as Partial<Account>)], transactions: [] })
    await expect(db.update('accounts', 'main', { is_default: false })).rejects.toThrow()
    await db.update('accounts', 'main', { name: 'ใหม่' })
    expect((await db.list('accounts'))[0]).toMatchObject({ name: 'ใหม่', is_default: true })
  })
})

describe('demo db: deleted wallets', () => {
  it('hides a wallet without touching its rows, and never the default one', async () => {
    save({ accounts: [old({ id: 'main', is_default: true }), old({ id: 'b' })], transactions: [oldTx({ account_id: 'b', to_account_id: 'main' })] })
    await db.update('accounts', 'b', { archived_at: '2026-12-22T00:00:00Z' })
    expect(stored().accounts.find((a) => a.id === 'b')?.archived_at).toBe('2026-12-22T00:00:00Z')
    expect(stored().transactions[0]).toMatchObject({ account_id: 'b', to_account_id: 'main' })
    await expect(db.update('accounts', 'main', { archived_at: '2026-12-22T00:00:00Z' })).rejects.toThrow()
    expect(stored().accounts.find((a) => a.id === 'main')?.archived_at).toBeUndefined()
  })
})
