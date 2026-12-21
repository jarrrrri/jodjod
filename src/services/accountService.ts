import { db } from '../lib/db'
import type { Account, NewAccount } from '../types/database'

/** Rows saved before migration 0009 have no wallet columns: give them the database defaults. */
const withWalletFields = (a: Account): Account => ({ ...a, color: a.color ?? 0, show_in_chat: a.show_in_chat ?? true, is_default: a.is_default ?? false })

/** Before migration 0007 there is no accounts table: show none rather than fail to load. */
export async function listAccounts(): Promise<Account[]> {
  try {
    return (await db.list('accounts')).map(withWalletFields)
  } catch (err) {
    if ((err as { code?: string }).code === 'PGRST205') return []
    throw err
  }
}
export const addAccount = (item: NewAccount) => db.insert('accounts', [item])
export const updateAccount = (id: string, patch: Partial<Account>) => db.update('accounts', id, patch)
/** The database keeps its transfers, without the account. */
export const deleteAccount = (id: string) => db.remove('accounts', id)
