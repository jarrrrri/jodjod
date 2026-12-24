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
const { pinDefaultRows } = await import('./wallets')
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
  it('JJ-73: recurring items on the wallet fall back to the default, like the 0017 foreign key', async () => {
    save({ accounts: [old({ id: 'a1' })], transactions: [], subscriptions: [{ id: 's1', account_id: 'a1' }, { id: 's2', account_id: 'a2' }, { id: 's3', card_id: 'c1', account_id: null }] })
    await db.remove('accounts', 'a1')
    expect((await db.list('subscriptions')).map((r) => [r.id, r.account_id])).toEqual([['s1', null], ['s2', 'a2'], ['s3', null]])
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

describe('demo db: moving the default wallet (JJ-38, like 0012)', () => {
  const w = (over: Partial<Account>) => old({ kind: 'bank', color: 0, show_in_chat: true, is_default: false, ...over } as Partial<Account>)
  const rows = () => [
    oldTx({ id: 'out', type: 'EXPENSE', payment_method: 'CASH_TRANSFER', account_id: null, metadata: {} }),
    oldTx({ id: 'card', type: 'EXPENSE', payment_method: 'CREDIT_CARD', account_id: null, metadata: {} }),
    oldTx({ id: 'dep', account_id: 'fund' }),
    oldTx({ id: 'mv', metadata: { transfer: 'wallet' }, account_id: null, to_account_id: 'b' }),
  ]
  const links = (list: { id: string; account_id?: string | null; to_account_id?: string | null }[]) => list.map((t) => [t.id, t.account_id ?? null, t.to_account_id ?? null])
  const start = () => save({ accounts: [w({ id: 'main', is_default: true }), w({ id: 'b', show_in_chat: false }), w({ id: 'fund', kind: 'invest' })], transactions: rows() })

  it('set_default_wallet pins rows like pinDefaultRows, then moves the flag and shows it in the chat', async () => {
    start()
    await db.rpc('set_default_wallet', { p_wallet: 'b' })
    expect(links(stored().transactions)).toEqual(links(pinDefaultRows(rows() as unknown as Transaction[], 'main')))
    expect(stored().accounts.map((a) => [a.id, a.is_default, a.show_in_chat])).toEqual([['main', false, true], ['b', true, true], ['fund', false, true]])
  })

  it('set_default_wallet refuses an investment and a deleted wallet, and does nothing for the default', async () => {
    start()
    await expect(db.rpc('set_default_wallet', { p_wallet: 'fund' })).rejects.toThrow()
    await db.update('accounts', 'b', { archived_at: '2026-12-22T00:00:00Z' })
    await expect(db.rpc('set_default_wallet', { p_wallet: 'b' })).rejects.toThrow()
    await db.rpc('set_default_wallet', { p_wallet: 'main' })
    expect(links(stored().transactions)).toEqual(links(rows()))
  })

  it('refuses is_default changed by an update, either way', async () => {
    start()
    await expect(db.update('accounts', 'main', { is_default: false })).rejects.toThrow()
    await expect(db.update('accounts', 'b', { is_default: true })).rejects.toThrow()
    await db.update('accounts', 'b', { is_default: false, name: 'ใหม่' })
    expect(stored().accounts.filter((a) => a.is_default).map((a) => a.id)).toEqual(['main'])
  })

  it('archive_wallet moves the default to the next wallet first, and returns it', async () => {
    start()
    expect(await db.rpc('archive_wallet', { p_wallet: 'main', p_archived_at: '2026-12-22T00:00:00Z' })).toBe('b')
    expect(stored().accounts.find((a) => a.id === 'main')).toMatchObject({ is_default: false, archived_at: '2026-12-22T00:00:00Z' })
    expect(stored().accounts.find((a) => a.id === 'b')?.is_default).toBe(true)
    expect(stored().transactions.find((t) => t.id === 'out')?.account_id).toBe('main')
  })

  it('archive_wallet refuses the last wallet in use and changes nothing', async () => {
    save({ accounts: [w({ id: 'main', is_default: true }), w({ id: 'fund', kind: 'invest' })], transactions: rows() })
    await expect(db.rpc('archive_wallet', { p_wallet: 'main' })).rejects.toThrow('ต้องมีอย่างน้อยหนึ่งบัญชี')
    expect(stored().accounts.find((a) => a.id === 'main')).toMatchObject({ is_default: true })
    expect(links(stored().transactions)).toEqual(links(rows()))
  })

  it('an update refuses to hide the last wallet in use, like the trigger', async () => {
    save({ accounts: [w({ id: 'main', is_default: true, archived_at: '2026-12-01T00:00:00Z' } as Partial<Account>), w({ id: 'b' })], transactions: [] })
    await expect(db.update('accounts', 'b', { archived_at: '2026-12-22T00:00:00Z' })).rejects.toThrow('ต้องมีอย่างน้อยหนึ่งบัญชี')
  })
})

// Tester (JJ-38): more of what set_default_wallet / archive_wallet of 0012 do, in demo mode.
describe('demo db: 0012 edge cases', () => {
  const w = (over: Partial<Account>) => old({ kind: 'bank', color: 0, show_in_chat: true, is_default: false, ...over } as Partial<Account>)
  const snapshot = () => memory.get(KEY)

  it('set_default_wallet of an id that does not exist throws and saves nothing', async () => {
    save({ accounts: [w({ id: 'main', is_default: true }), w({ id: 'b' })], transactions: [oldTx({ id: 'out', type: 'EXPENSE', payment_method: 'CASH_TRANSFER', account_id: null, metadata: {} })] })
    const before = snapshot()
    await expect(db.rpc('set_default_wallet', { p_wallet: 'nope' })).rejects.toThrow('ไม่พบกระเป๋านี้')
    expect(snapshot()).toBe(before)
  })

  it('archive_wallet of an investment, a deleted wallet or an unknown id throws and saves nothing', async () => {
    save({
      accounts: [w({ id: 'main', is_default: true }), w({ id: 'b' }), w({ id: 'gone', archived_at: '2026-12-01T00:00:00Z' } as Partial<Account>), w({ id: 'fund', kind: 'invest' })],
      transactions: [],
    })
    const before = snapshot()
    for (const id of ['fund', 'gone', 'nope']) {
      await expect(db.rpc('archive_wallet', { p_wallet: id })).rejects.toThrow('ไม่พบกระเป๋านี้')
      expect(snapshot()).toBe(before)
    }
  })

  it('archive_wallet of a wallet that is not the default returns null and moves nothing', async () => {
    const rows = [oldTx({ id: 'out', type: 'EXPENSE', payment_method: 'CASH_TRANSFER', account_id: null, metadata: {} })]
    save({ accounts: [w({ id: 'main', is_default: true }), w({ id: 'b' })], transactions: rows })
    expect(await db.rpc('archive_wallet', { p_wallet: 'b', p_archived_at: '2026-12-22T00:00:00Z' })).toBeNull()
    expect(stored().accounts.map((a) => [a.id, a.is_default, a.archived_at ?? null])).toEqual([['main', true, null], ['b', false, '2026-12-22T00:00:00Z']])
    expect(stored().transactions.map((t) => [t.id, t.account_id, t.to_account_id ?? null])).toEqual([['out', null, null]])
  })

  it('archive_wallet of the default with only savings and an investment left picks the savings wallet in sort order', async () => {
    save({
      accounts: [
        w({ id: 'main', is_default: true, sort_order: 0 }),
        w({ id: 'fund', kind: 'invest', sort_order: 1 }),
        w({ id: 's9', kind: 'save', sort_order: 9, show_in_chat: false }),
        w({ id: 's3', kind: 'save', sort_order: 3, show_in_chat: false }),
      ],
      transactions: [],
    })
    expect(await db.rpc('archive_wallet', { p_wallet: 'main' })).toBe('s3')
    expect(stored().accounts.find((a) => a.id === 's3')).toMatchObject({ is_default: true, show_in_chat: true })
    expect(stored().accounts.find((a) => a.id === 'main')?.archived_at).toEqual(expect.any(String))
  })

  it('main -> b -> main pins each old default in turn: rows with no wallet made while b was the default stay with b', async () => {
    save({ accounts: [w({ id: 'main', is_default: true }), w({ id: 'b' })], transactions: [oldTx({ id: 'first', type: 'EXPENSE', payment_method: 'CASH_TRANSFER', account_id: null, metadata: {} })] })
    await db.rpc('set_default_wallet', { p_wallet: 'b' })
    await db.insert('transactions', [
      { id: 'second', type: 'EXPENSE', payment_method: 'CASH_TRANSFER', account_id: null, metadata: {} } as never,
      { id: 'dep', type: 'TRANSFER', account_id: 'fund', to_account_id: null, metadata: { transfer: 'deposit' } } as never,
    ])
    await db.rpc('set_default_wallet', { p_wallet: 'main' })
    expect(stored().transactions.map((t) => [t.id, t.account_id ?? null, t.to_account_id ?? null])).toEqual([
      ['first', 'main', null],
      ['second', 'b', null],
      ['dep', 'fund', 'b'],
    ])
    expect(stored().accounts.filter((a) => a.is_default).map((a) => a.id)).toEqual(['main'])
  })

  it('a deleted wallet stays deleted: set_default_wallet after archive refuses it, the default keeps its flag', async () => {
    save({ accounts: [w({ id: 'main', is_default: true }), w({ id: 'b' }), w({ id: 'c' })], transactions: [] })
    await db.rpc('archive_wallet', { p_wallet: 'main' })
    await expect(db.rpc('set_default_wallet', { p_wallet: 'main' })).rejects.toThrow('ตั้งเป็นบัญชีหลักไม่ได้')
    expect(stored().accounts.filter((a) => a.is_default).map((a) => a.id)).toEqual(['b'])
  })
})
