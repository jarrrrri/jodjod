import { ACCOUNT_TYPES } from '../../lib/accounts'
import type { CategoryRef } from '../../lib/categories'
import { findWallet, WALLET_DEFAULTS, walletTransferTitle } from '../../lib/wallets'
import * as accountService from '../../services/accountService'
import { INCOME_CATEGORY, TRANSFER_CATEGORY, type NewTransaction, type WalletKind } from '../../types/database'
import { useData, commit, without, serverFields, newId } from './core'
import { addTransactions } from './transactions'
import { endOfGroup } from './accounts'

// Wallets -------------------------------------------------------------------

export interface WalletInput {
  kind: WalletKind
  name: string
  /** Bank or app, e.g. KBank, TrueMoney. */
  institution?: string
  /** Defaults to the first of `ACCOUNT_TYPES[kind]`. */
  type?: string
  /** Balance now. */
  base: number
  /** Default: `WALLET_DEFAULTS[kind]`. */
  color?: number
  showInChat?: boolean
}

/** Adds a wallet at the end of its group (spending or savings); see `walletGroups`. */
export function addWallet(input: WalletInput) {
  const { accounts } = useData.getState()
  const sort_order = endOfGroup(accounts, input.kind)
  const defaults = WALLET_DEFAULTS[input.kind]
  const row = {
    id: newId(),
    kind: input.kind,
    type: input.type ?? ACCOUNT_TYPES[input.kind][0],
    name: input.name.trim(),
    institution: input.institution?.trim() || null,
    base_amount: input.base,
    value_updated_at: null,
    sort_order,
    color: input.color ?? defaults.color,
    show_in_chat: input.showInChat ?? defaults.showInChat,
    is_default: false,
  }
  return commit(
    (d) => ({ accounts: [...d.accounts, { ...row, ...serverFields() }] }),
    (d) => ({ accounts: without(d.accounts, row.id) }),
    () => accountService.addAccount(row),
  )
}


const walletRow = (walletId: string, amount: number, title: string, ref: CategoryRef, type: 'INCOME' | 'EXPENSE'): NewTransaction => ({
  id: newId(),
  tx_date: new Date().toISOString(),
  type,
  ...ref,
  category_id: ref.category_id ?? null,
  item_title: title.trim(),
  amount,
  payment_method: 'CASH_TRANSFER',
  card_id: null,
  card_name_snapshot: null,
  account_id: walletId,
  is_edited: false,
  metadata: {},
})

/** Money into the wallet today, as income. */
export const recordWalletIncome = (walletId: string, amount: number, title: string) =>
  addTransactions([walletRow(walletId, amount, title, { category: INCOME_CATEGORY, category_id: null }, 'INCOME')])

/** Money out of the wallet today, as an expense. Check it first with `checkSpend`. */
export const recordWalletExpense = (walletId: string, amount: number, title: string, category: CategoryRef) =>
  addTransactions([walletRow(walletId, amount, title, category, 'EXPENSE')])

/** Money moved from one wallet to another today: neither income nor an expense. Check it first with `checkSpend`. */
export function recordWalletTransfer(fromId: string, toId: string, amount: number) {
  const { accounts } = useData.getState()
  const from = findWallet(accounts, fromId)
  const to = findWallet(accounts, toId)
  if (!from || !to || fromId === toId) return Promise.resolve(false)
  return addTransactions([
    {
      id: newId(),
      tx_date: new Date().toISOString(),
      type: 'TRANSFER',
      category: TRANSFER_CATEGORY,
      category_id: null,
      item_title: walletTransferTitle(from, to),
      amount,
      payment_method: 'CASH_TRANSFER',
      card_id: null,
      card_name_snapshot: null,
      account_id: fromId,
      to_account_id: toId,
      is_edited: false,
      metadata: { transfer: 'wallet' },
    },
  ])
}

