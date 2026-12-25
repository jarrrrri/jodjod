import { baseFor, transferTitle } from '../../lib/accounts'
import { isArchived, isWallet, walletGroups } from '../../lib/wallets'
import * as accountService from '../../services/accountService'
import { TRANSFER_CATEGORY, type Account, type WalletKind } from '../../types/database'
import { showToast } from '../ui'
import { useData, commit, without, patched, find, serverFields, newId } from './core'
import { addTransactions } from './transactions'
import { forgetPickedDefault } from './walletSwitch'

// Accounts ------------------------------------------------------------------

export interface AccountInput {
  kind: Account['kind']
  type: string
  name: string
  institution: string
  /** The balance now, or the value of an investment. */
  value: number
  /** Wallets only; left as they are when not given. */
  color?: number
  showInChat?: boolean
}

/** No `value`: the balance is left as it is. */
type AccountChange = Omit<AccountInput, 'value'> & { value?: number }

const accountFields = (input: AccountChange) => ({
  kind: input.kind,
  type: input.type,
  name: input.name.trim(),
  institution: input.institution.trim() || null,
  ...(input.color !== undefined && { color: input.color }),
  ...(input.showInChat !== undefined && { show_in_chat: input.showInChat }),
})
export const baseFields = (base_amount: number) => ({ base_amount, value_updated_at: new Date().toISOString() })

/** The default wallet is made by the database (or `lib/db` in demo mode), never here. */
export function addAccount(input: AccountInput) {
  const sort_order = Math.max(0, ...useData.getState().accounts.map((a) => a.sort_order)) + 1
  const row = { id: newId(), color: 0, show_in_chat: true, ...accountFields(input), ...baseFields(input.value), sort_order, is_default: false }
  return commit(
    (d) => ({ accounts: [...d.accounts, { ...row, ...serverFields() }] }),
    (d) => ({ accounts: without(d.accounts, row.id) }),
    () => accountService.addAccount(row),
  )
}

/** The group a wallet kind is in; see `walletGroups`. */
const groupOf = (kind: Account['kind']) => (kind === 'save' ? 'savings' : 'spending')
/** The `sort_order` that puts a wallet at the end of the group of `kind`. */
export const endOfGroup = (accounts: Account[], kind: WalletKind) =>
  Math.max(0, ...walletGroups(accounts).find((g) => g.id === groupOf(kind))!.wallets.map((w) => w.sort_order)) + 1

/**
 * Typing in a new balance keeps the transfers already recorded; see `baseFor`. Without one, the
 * balance is not sent, so it can't undo a change made on another device.
 * A wallet that moves between spending and savings goes to the end of its new group.
 */
export function updateAccount(id: string, input: AccountChange) {
  const { accounts, transactions } = useData.getState()
  const before = find(accounts, id)
  if (!before) return Promise.resolve(false)
  const next = { kind: input.kind }
  const moved = isWallet(before) && isWallet(next) && groupOf(before.kind) !== groupOf(next.kind)
  const patch = {
    ...accountFields(input),
    ...(input.value !== undefined && baseFields(baseFor(input.value, before, transactions))),
    ...(moved && { sort_order: endOfGroup(accounts, next.kind) }),
  }
  return commit(
    (d) => ({ accounts: patched(d.accounts, id, patch) }),
    // A wallet deleted while this was being saved stays deleted.
    (d) => ({ accounts: d.accounts.map((a) => (a.id === id ? { ...before, archived_at: a.archived_at } : a)) }),
    () => accountService.updateAccount(id, patch),
  ).then((saved) => {
    // JJ-40: a wallet switched out of the chat is forgotten as the pick, so switching it back on does not select it again.
    if (saved && input.showInChat === false) forgetPickedDefault(id)
    return saved
  })
}

/**
 * JJ-82: hides the account (`archived_at`, as wallets do); its rows keep `account_id` / `to_account_id`,
 * so the history still names it and the cash left is unchanged. The default wallet stays.
 * For investments. Not for wallets: their default may have to move; see `archiveWallet`.
 */
export function deleteAccount(id: string) {
  const before = find(useData.getState().accounts, id)
  if (!before || isArchived(before)) return Promise.resolve(false)
  if (before.is_default) {
    showToast('ลบบัญชีหลักไม่ได้')
    return Promise.resolve(false)
  }
  const archived_at = new Date().toISOString()
  return commit(
    (d) => ({ accounts: patched(d.accounts, id, { archived_at }) }),
    (d) => ({ accounts: patched(d.accounts, id, { archived_at: before.archived_at ?? null }) }),
    () => accountService.deleteAccount(id, archived_at),
  )
}

/** Records cash moved into an account, or back out of it. Only a record: no money moves. */
export const recordTransfer = (account: Account, transfer: 'deposit' | 'withdraw', amount: number) =>
  addTransactions([
    {
      id: newId(),
      tx_date: new Date().toISOString(),
      type: 'TRANSFER',
      category: TRANSFER_CATEGORY,
      category_id: null,
      item_title: transferTitle(account, transfer),
      amount,
      payment_method: 'CASH_TRANSFER',
      card_id: null,
      card_name_snapshot: null,
      account_id: account.id,
      is_edited: false,
      metadata: { transfer },
    },
  ])

