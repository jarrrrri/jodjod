import { Banknote, Landmark, PiggyBank, Smartphone, type LucideIcon } from 'lucide-react'
import type { WalletKind } from '../../types/database'

/** The icon of each wallet kind. Kept out of lib/wallets.ts, which has no UI. */
export const WALLET_ICON: Record<WalletKind, LucideIcon> = {
  bank: Landmark,
  ewallet: Smartphone,
  cash: Banknote,
  save: PiggyBank,
}
