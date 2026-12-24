import type { Account, Transaction } from '../types/database'
import { walletBalance, walletEffect } from './wallets'

/** JJ-101: one-shot orders for the "จัดลำดับบัญชี" sheet. Ties keep the current order (stable sort). */
export interface WalletPreset {
  label: string
  /** The wallets of one group in the order they should end up in. */
  sort: (wallets: Account[], transactions: Transaction[]) => Account[]
}

/**
 * Rows that move the wallet's money, on either side of a transfer. A row that doesn't touch it
 * (a card purchase, another wallet's expense) isn't counted.
 */
export const walletUseCount = (w: Account, transactions: Transaction[]) => transactions.filter((t) => walletEffect(w, t) !== 0).length

export const WALLET_PRESETS: WalletPreset[] = [
  { label: 'ยอดเงินมากก่อน', sort: (ws, tx) => [...ws].sort((a, b) => walletBalance(b, tx) - walletBalance(a, tx)) },
  { label: 'ใช้บ่อยก่อน', sort: (ws, tx) => [...ws].sort((a, b) => walletUseCount(b, tx) - walletUseCount(a, tx)) },
  { label: 'ชื่อ ก–ฮ / A–Z', sort: (ws) => [...ws].sort((a, b) => a.name.localeCompare(b.name, 'th')) },
]
