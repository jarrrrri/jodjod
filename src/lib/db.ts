import type { TableName, Tables } from '../types/database'
import { supabase } from './supabase'

type Row<T extends TableName> = Tables[T]
/** `user_id` and `created_at` are filled in by the database. */
type NewRow<T extends TableName> = Omit<Row<T>, 'user_id' | 'created_at'>

export interface Db {
  list<T extends TableName>(table: T): Promise<Row<T>[]>
  insert<T extends TableName>(table: T, rows: NewRow<T>[]): Promise<void>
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
  const empty: Store = { profiles: [], credit_cards: [], installments: [], subscriptions: [], transactions: [] }
  return { ...empty, ...(JSON.parse(localStorage.getItem(DEMO_KEY) ?? '{}') as Partial<Store>) }
}
function changeDemo(change: (store: Record<TableName, { id: string; card_id?: string | null }[]>) => void) {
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
  async update(table, id, patch) {
    changeDemo((s) => {
      s[table] = s[table].map((r) => (r.id === id ? { ...r, ...patch } : r))
    })
  },
  async remove(table, id) {
    changeDemo((s) => {
      s[table] = s[table].filter((r) => r.id !== id)
      if (table !== 'credit_cards') return
      s.installments = s.installments.filter((r) => r.card_id !== id)
      s.subscriptions = s.subscriptions.filter((r) => r.card_id !== id)
      s.transactions = s.transactions.map((r) => (r.card_id === id ? { ...r, card_id: null } : r))
    })
  },
}

export const db: Db = supabase ? remoteDb : demoDb
