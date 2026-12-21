import type { TableName, Tables } from '../types/database'
import { dateInput } from './format'
import { supabase } from './supabase'

type Row<T extends TableName> = Tables[T]
/** `user_id` and `created_at` are filled in by the database. */
type NewRow<T extends TableName> = Omit<Row<T>, 'user_id' | 'created_at'>

export interface Db {
  list<T extends TableName>(table: T): Promise<Row<T>[]>
  insert<T extends TableName>(table: T, rows: NewRow<T>[]): Promise<void>
  /** Like insert, but leaves rows whose id already exists as they are. */
  insertMissing<T extends TableName>(table: T, rows: NewRow<T>[]): Promise<void>
  update<T extends TableName>(table: T, id: string, patch: Partial<Row<T>>): Promise<void>
  remove(table: TableName, id: string): Promise<void>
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
}

// Demo mode: the same operations on localStorage -----------------------------

const DEMO_KEY = 'jodjai:demo'
type Store = { [T in TableName]: Row<T>[] }

function readDemo(): Store {
  const empty: Store = { profiles: [], accounts: [], loans: [], categories: [], credit_cards: [], installments: [], subscriptions: [], transactions: [] }
  const store = { ...empty, ...(JSON.parse(localStorage.getItem(DEMO_KEY) ?? '{}') as Partial<Store>) }
  // Saved before billed_through existed: start with this month, like migration 0002.
  const now = new Date()
  const lastMonth = dateInput(new Date(now.getFullYear(), now.getMonth(), 0))
  store.subscriptions = store.subscriptions.map((s) => ({ ...s, billed_through: s.billed_through ?? lastMonth }))
  store.transactions = store.transactions.map((t) => ({ ...t, category_id: t.category_id ?? null }))
  store.credit_cards = store.credit_cards.map((c) => ({ ...c, limit_group: c.limit_group ?? null }))
  return store
}
function changeDemo(change: (store: Record<TableName, { id: string; card_id?: string | null; category_id?: string | null; account_id?: string | null }[]>) => void) {
  const store = readDemo()
  change(store)
  localStorage.setItem(DEMO_KEY, JSON.stringify(store))
}

const demoDb: Db = {
  async list(table) {
    return readDemo()[table]
  },
  async insert(table, rows) {
    const extra = { user_id: 'demo', created_at: new Date().toISOString() }
    changeDemo((s) => s[table].push(...rows.map((r) => ({ ...r, ...extra }))))
  },
  async insertMissing(table, rows) {
    const known = new Set(readDemo()[table].map((r) => r.id))
    await demoDb.insert(table, rows.filter((r) => !known.has(r.id)))
  },
  async update(table, id, patch) {
    changeDemo((s) => {
      s[table] = s[table].map((r) => (r.id === id ? { ...r, ...patch } : r))
    })
  },
  async remove(table, id) {
    changeDemo((s) => {
      s[table] = s[table].filter((r) => r.id !== id)
      if (table === 'categories') {
        s.transactions = s.transactions.map((r) => (r.category_id === id ? { ...r, category_id: null } : r))
        s.subscriptions = s.subscriptions.map((r) => (r.category_id === id ? { ...r, category_id: null } : r))
      }
      if (table === 'accounts') s.transactions = s.transactions.map((r) => (r.account_id === id ? { ...r, account_id: null } : r))
      if (table !== 'credit_cards') return
      s.installments = s.installments.filter((r) => r.card_id !== id)
      s.subscriptions = s.subscriptions.filter((r) => r.card_id !== id)
      s.transactions = s.transactions.map((r) => (r.card_id === id ? { ...r, card_id: null } : r))
    })
  },
}

export const db: Db = supabase ? remoteDb : demoDb
