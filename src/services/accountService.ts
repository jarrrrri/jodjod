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
/**
 * JJ-82: hides an investment account by setting `archived_at` (0010); the row and the links of its
 * transfers stay. For wallets see `archiveWallet`, which also moves the default wallet.
 */
export const deleteAccount = (id: string, archived_at: string) => db.update('accounts', id, { archived_at })
/** JJ-38: makes the wallet the default, keeping every balance; see `set_default_wallet` in 0012. */
export const setDefaultWallet = async (id: string) => {
  await db.rpc('set_default_wallet', { p_wallet: id })
}
/**
 * JJ-38: hides a wallet, the default one too, which first moves on; its row and everything recorded
 * in it stay. Returns the new default wallet, or null. A wallet already deleted, e.g. on another
 * device, answers P0002: it is gone as asked, so that is null too, not an error (JJ-47).
 */
export async function archiveWallet(id: string, archived_at: string) {
  try {
    return await db.rpc('archive_wallet', { p_wallet: id, p_archived_at: archived_at })
  } catch (err) {
    if ((err as { code?: string }).code === 'P0002') return null
    throw err
  }
}
