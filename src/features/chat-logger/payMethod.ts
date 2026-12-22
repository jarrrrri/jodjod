// "จ่ายด้วย" and "เข้ากระเป๋า" of the transaction form: one wallet or one card.
import { activeWallets, walletGroups } from '../../lib/wallets'
import type { TxInput } from '../../store/data'
import type { Account, Transaction } from '../../types/database'

export interface PayMethod {
  /** null: paid from the wallet. undefined: keep paying with a card that was deleted. */
  cardId: string | null | undefined
  /** null: the default wallet, which is also what money in goes to while a card is picked. */
  walletId: string | null
}

type Row = Pick<Transaction, 'payment_method' | 'card_id' | 'account_id'>

/** Picked at first: what `tx` was paid with, or for a new row the card its slip names, else the default wallet. */
export function startMethod(tx: Row | undefined, slipCardId?: string): PayMethod {
  if (!tx) return { cardId: slipCardId ?? null, walletId: null }
  if (tx.payment_method === 'CREDIT_CARD') return { cardId: tx.card_id ?? undefined, walletId: null }
  return { cardId: null, walletId: tx.account_id ?? null }
}

/** Money in after picking a card goes to the default wallet, not the one picked before the card. */
export const pickCard = (cardId: string | null | undefined): PayMethod => ({ cardId, walletId: null })
export const pickWallet = (walletId: string): PayMethod => ({ cardId: null, walletId })

/** Every wallet in use, savings and those left out of the chat too: spending first, then savings. */
export const walletChoices = (accounts: Account[]) => walletGroups(activeWallets(accounts)).flatMap((g) => g.wallets)

/** The deleted wallet `tx` belongs to, if it does: `account` is undefined when nothing is left of it. */
export function deletedWallet(tx: Row | undefined, accounts: Account[]): { id: string; account: Account | undefined } | undefined {
  const id = tx?.payment_method === 'CASH_TRANSFER' ? tx.account_id : null
  if (id == null || activeWallets(accounts).some((w) => w.id === id)) return undefined
  return { id, account: accounts.find((a) => a.id === id) }
}

/**
 * What is really picked when a wallet or card was deleted while the form is open (e.g. from another device):
 * back to how `tx` was paid (a card now gone stays as "deleted"), or for a new row to the card its slip names, else the default wallet.
 */
export function resolveMethod(method: PayMethod, tx: Row | undefined, accounts: Account[], cards: { id: string }[], slipCardId?: string): PayMethod {
  const cardGone = typeof method.cardId === 'string' && !cards.some((c) => c.id === method.cardId)
  const walletGone =
    method.cardId === null && method.walletId !== null && !activeWallets(accounts).some((w) => w.id === method.walletId) && deletedWallet(tx, accounts)?.id !== method.walletId
  if (!cardGone && !walletGone) return method
  const start = startMethod(tx, slipCardId)
  // Start card is gone too: editing keeps the row on its deleted card (undefined = "(ลบแล้ว)" chip, nothing sent);
  // a new row falls back to the default wallet.
  if (typeof start.cardId === 'string' && !cards.some((c) => c.id === start.cardId)) return { cardId: tx ? undefined : null, walletId: null }
  return start
}

/** The id of the wallet picked. One deleted while the form is open is the default wallet, unless `tx` belongs to it. */
export function pickedWalletId(method: PayMethod, tx: Row | undefined, accounts: Account[]): string | null {
  const wallets = activeWallets(accounts)
  if (method.walletId !== null && (wallets.some((w) => w.id === method.walletId) || deletedWallet(tx, accounts)?.id === method.walletId)) return method.walletId
  return wallets.find((w) => w.is_default)?.id ?? null
}

/** What to save. A wallet that was not changed is left out, so an old row without one stays without. */
export function methodInput(method: PayMethod, tx: Row | undefined, accounts: Account[]): Pick<TxInput, 'cardId' | 'walletId'> {
  const walletId = pickedWalletId(method, tx, accounts)
  const same = tx?.payment_method === 'CASH_TRANSFER' && walletId === pickedWalletId(startMethod(tx), tx, accounts)
  return { cardId: method.cardId, walletId: same ? undefined : walletId }
}
