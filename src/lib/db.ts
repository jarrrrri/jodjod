import type { Account, Goal, TableName, Tables } from '../types/database'
import { dateInput } from './format'
import { supabase } from './supabase'
import { activeWallets, isArchived, isWallet, nextDefaultWallet, pinDefaultRows } from './wallets'

type Row<T extends TableName> = Tables[T]
/** `user_id`, `created_at` and (goals) `updated_at` are filled in by the database. */
type NewRow<T extends TableName> = Omit<Row<T>, 'user_id' | 'created_at' | 'updated_at'>

export interface Db {
  list<T extends TableName>(table: T): Promise<Row<T>[]>
  insert<T extends TableName>(table: T, rows: NewRow<T>[]): Promise<void>
  /** Like insert, but leaves rows whose id already exists as they are. */
  insertMissing<T extends TableName>(table: T, rows: NewRow<T>[]): Promise<void>
  update<T extends TableName>(table: T, id: string, patch: Partial<Row<T>>): Promise<void>
  remove(table: TableName, id: string): Promise<void>
  /** JJ-100: deletes several transactions in one statement, so all go or none do. */
  removeTransactions(ids: string[]): Promise<void>
  /** A database function; see `Rpc`. */
  rpc<F extends keyof Rpc>(fn: F, args: Rpc[F]['args']): Promise<Rpc[F]['returns']>
}

/** The database functions the app calls, from migration 0012 (JJ-38). */
export interface Rpc {
  /** Makes the wallet the default, pinning the old default's rows first; see `pinDefaultRows`. */
  set_default_wallet: { args: { p_wallet: string }; returns: null }
  /** Hides the wallet, moving the default first if it is the default. Returns the new default wallet, or null. */
  archive_wallet: { args: { p_wallet: string; p_archived_at?: string }; returns: string | null }
  /** JJ-82 (0014): hides the card and deletes its installments and subscriptions, all or nothing. */
  delete_card: { args: { p_card: string; p_deleted_at?: string }; returns: null }
}

const PAGE = 1000 // Supabase returns at most this many rows per request.

// The client has no generated schema, so `as never` skips its row check; the Db interface does that job.
const remoteDb: Db = {
  async list<T extends TableName>(table: T) {
    const rows: Row<T>[] = []
    for (;;) {
      const { data, error } = await supabase!.from(table).select('*').order('created_at').order('id').range(rows.length, rows.length + PAGE - 1)
      if (error) throw error
      rows.push(...(data as Row<T>[]))
      if (data.length < PAGE) return rows
    }
  },
  async insert(table, rows) {
    const { error } = await supabase!.from(table).insert(rows as never)
    if (error) throw error
  },
  async insertMissing(table, rows) {
    const { error } = await supabase!.from(table).upsert(rows as never, { onConflict: 'id', ignoreDuplicates: true })
    if (error) throw error
  },
  async update(table, id, patch) {
    // Asking for the row back turns "nothing matched" into an error.
    const { error } = await supabase!.from(table).update(patch as never).eq('id', id).select('id').single()
    if (error) throw error
  },
  async remove(table, id) {
    const { error } = await supabase!.from(table).delete().eq('id', id)
    if (error) throw error
  },
  async removeTransactions(ids) {
    const { error } = await supabase!.from('transactions').delete().in('id', ids)
    if (error) throw error
  },
  async rpc(fn, args) {
    const { data, error } = await supabase!.rpc(fn, args)
    if (error) throw error
    return data
  },
}

// Demo mode: the same operations on localStorage -----------------------------

const DEMO_KEY = 'jodjai:demo'
/** Deletes every table of demo mode. */
export const clearDemo = () => localStorage.removeItem(DEMO_KEY)
type Store = { [T in TableName]: Row<T>[] }

function readDemo(): Store {
  const empty: Store = { profiles: [], accounts: [], loans: [], categories: [], credit_cards: [], installments: [], subscriptions: [], transactions: [], goals: [] }
  const store = { ...empty, ...(JSON.parse(localStorage.getItem(DEMO_KEY) ?? '{}') as Partial<Store>) }
  // Saved before billed_through existed: start with this month, like migration 0002.
  const now = new Date()
  const lastMonth = dateInput(new Date(now.getFullYear(), now.getMonth(), 0))
  store.subscriptions = store.subscriptions.map((s) => ({ ...s, billed_through: s.billed_through ?? lastMonth }))
  store.transactions = store.transactions.map((t) => ({ ...t, category_id: t.category_id ?? null }))
  store.credit_cards = store.credit_cards.map((c) => ({ ...c, limit_group: c.limit_group ?? null }))
  // Like migration 0009: wallet columns, savings "กองทุน" become investments, and a default wallet.
  store.accounts = store.accounts.map((a) => ({
    ...a,
    color: a.color ?? 0,
    show_in_chat: a.show_in_chat ?? true,
    is_default: a.is_default ?? false,
    ...(a.kind === 'save' && a.type === 'กองทุน' && { kind: 'invest' as const, type: 'กองทุนรวม' }),
  }))
  if (!store.accounts.some((a) => a.is_default)) {
    store.accounts.unshift(defaultWallet())
    // Saved now, so the wallet keeps its id.
    localStorage.setItem(DEMO_KEY, JSON.stringify(store))
  }
  return store
}

/** "บัญชีหลัก", as the database makes it for a new user. */
const defaultWallet = (): Account => ({
  id: crypto.randomUUID(),
  user_id: 'demo',
  kind: 'bank',
  type: 'บัญชีธนาคาร',
  name: 'บัญชีหลัก',
  institution: null,
  base_amount: 0,
  value_updated_at: null,
  sort_order: 0,
  color: 0,
  show_in_chat: true,
  is_default: true,
  created_at: new Date().toISOString(),
})

type DemoRow = { id: string; card_id?: string | null; category_id?: string | null; account_id?: string | null; to_account_id?: string | null }
function changeDemo(change: (store: Record<TableName, DemoRow[]>) => void) {
  const store = readDemo()
  change(store)
  localStorage.setItem(DEMO_KEY, JSON.stringify(store))
}

/** Like `set_default_wallet` of 0012, on the demo tables. */
function demoSetDefault(store: Store, id: string) {
  const wallet = store.accounts.find((a) => a.id === id)
  if (!wallet) throw new Error('ไม่พบกระเป๋านี้')
  if (!isWallet(wallet) || isArchived(wallet)) throw new Error('ตั้งเป็นบัญชีหลักไม่ได้')
  if (wallet.is_default) return
  const old = store.accounts.find((a) => a.is_default)
  if (old) store.transactions = pinDefaultRows(store.transactions, old.id)
  store.accounts = store.accounts.map((a) =>
    a.id === id ? { ...a, is_default: true, show_in_chat: true } : a.id === old?.id ? { ...a, is_default: false } : a,
  )
}

/** Like the accounts_keep_last_wallet trigger of 0012 (JJ-37). */
function demoKeepLastWallet(store: Store, id: string) {
  const wallet = store.accounts.find((a) => a.id === id)
  if (wallet && isWallet(wallet) && !isArchived(wallet) && activeWallets(store.accounts).length <= 1) throw new Error('ต้องมีอย่างน้อยหนึ่งบัญชี')
}

/** Runs a change to the demo tables as one transaction: nothing is saved if it throws. */
function demoTransaction<R>(change: (store: Store) => R): R {
  const store = readDemo()
  const result = change(store)
  localStorage.setItem(DEMO_KEY, JSON.stringify(store))
  return result
}

const demoDb: Db = {
  async list(table) {
    return readDemo()[table]
  },
  async insert(table, rows) {
    const extra = { user_id: 'demo', created_at: new Date().toISOString() }
    // Like goals_one_active of 0016: one active goal per kind.
    if (table === 'goals') {
      const active = (rows as unknown as Goal[]).concat(readDemo().goals).filter((g) => g.status === 'active')
      if (new Set(active.map((g) => g.kind)).size < active.length) throw Object.assign(new Error('มีเป้าแบบนี้อยู่แล้ว'), { code: '23505' })
    }
    const touched = table === 'goals' ? { updated_at: extra.created_at } : {}
    changeDemo((s) => s[table].push(...rows.map((r) => ({ ...r, ...extra, ...touched }))))
  },
  async insertMissing(table, rows) {
    const known = new Set(readDemo()[table].map((r) => r.id))
    await demoDb.insert(table, rows.filter((r) => !known.has(r.id)))
  },
  async update(table, id, patch) {
    if (table === 'accounts') {
      const change = patch as Partial<Account>
      const before = readDemo().accounts.find((a) => a.id === id)
      // Like the accounts_keep_default trigger of 0012: only set_default_wallet moves it.
      if (before && change.is_default !== undefined && change.is_default !== before.is_default) {
        throw new Error('บัญชีหลักเปลี่ยนได้ผ่าน set_default_wallet เท่านั้น')
      }
      // Like accounts_default_not_archived_check of 0010.
      if (change.archived_at && before?.is_default) throw new Error('ลบบัญชีหลักไม่ได้')
      if (change.archived_at) demoKeepLastWallet(readDemo(), id)
    }
    changeDemo((s) => {
      s[table] = s[table].map((r) => (r.id === id ? { ...r, ...patch } : r))
    })
  },
  async remove(table, id) {
    // Like the delete policy of 0009: the default wallet is left as it is, without an error.
    if (table === 'accounts' && readDemo().accounts.some((a) => a.id === id && a.is_default)) return
    changeDemo((s) => {
      s[table] = s[table].filter((r) => r.id !== id)
      if (table === 'categories') {
        s.transactions = s.transactions.map((r) => (r.category_id === id ? { ...r, category_id: null } : r))
        s.subscriptions = s.subscriptions.map((r) => (r.category_id === id ? { ...r, category_id: null } : r))
      }
      if (table === 'accounts') {
        s.transactions = s.transactions.map((r) => ({
          ...r,
          ...(r.account_id === id && { account_id: null }),
          ...(r.to_account_id === id && { to_account_id: null }),
        }))
        // Like subscriptions_account_id_fkey of 0017.
        s.subscriptions = s.subscriptions.map((r) => (r.account_id === id ? { ...r, account_id: null } : r))
      }
      if (table !== 'credit_cards') return
      s.installments = s.installments.filter((r) => r.card_id !== id)
      s.subscriptions = s.subscriptions.filter((r) => r.card_id !== id)
      s.transactions = s.transactions.map((r) => (r.card_id === id ? { ...r, card_id: null } : r))
    })
  },
  async removeTransactions(ids) {
    const gone = new Set(ids)
    changeDemo((s) => {
      s.transactions = s.transactions.filter((r) => !gone.has(r.id))
    })
  },
  async rpc(fn, args) {
    if (fn === 'set_default_wallet') {
      demoTransaction((s) => demoSetDefault(s, (args as Rpc['set_default_wallet']['args']).p_wallet))
      return null as never
    }
    if (fn === 'delete_card') {
      const { p_card, p_deleted_at } = args as Rpc['delete_card']['args']
      demoTransaction((s) => {
        if (!s.credit_cards.some((c) => c.id === p_card && !c.deleted_at)) throw Object.assign(new Error('ไม่พบบัตรนี้'), { code: 'P0002' })
        s.installments = s.installments.filter((r) => r.card_id !== p_card)
        s.subscriptions = s.subscriptions.filter((r) => r.card_id !== p_card)
        s.credit_cards = s.credit_cards.map((c) => (c.id === p_card ? { ...c, deleted_at: p_deleted_at ?? new Date().toISOString() } : c))
      })
      return null as never
    }
    const { p_wallet, p_archived_at } = args as Rpc['archive_wallet']['args']
    return demoTransaction((s) => {
      const wallet = s.accounts.find((a) => a.id === p_wallet)
      if (!wallet || !isWallet(wallet) || isArchived(wallet)) throw new Error('ไม่พบกระเป๋านี้')
      demoKeepLastWallet(s, p_wallet)
      const next = wallet.is_default ? nextDefaultWallet(s.accounts, p_wallet) : undefined
      if (next) demoSetDefault(s, next.id)
      s.accounts = s.accounts.map((a) => (a.id === p_wallet ? { ...a, archived_at: p_archived_at ?? new Date().toISOString() } : a))
      return (next?.id ?? null) as never
    })
  },
}

export const db: Db = supabase ? remoteDb : demoDb
