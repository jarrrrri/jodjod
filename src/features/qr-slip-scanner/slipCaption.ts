// Saving a slip from the attach sheet: the item's name and category from what the user typed, where it was paid from,
// and whether the slip has to go through the full form instead.
import { matchCustom, type CategoryRef } from '../../lib/categories'
import { detectExpenseCategory } from '../../lib/multiParser'
import { walletColor } from '../../lib/wallets'
import type { Account, CreditCard, CustomCategory, Transaction } from '../../types/database'
import { chatWallet, type ChatTarget } from '../chat-logger/payFrom'
import type { Slip } from './readSlip'

/** "อันนี้", "นี่คือ" and "นี่" in front of the caption are left out. "นี่คือ" first, or "นี่" would leave "คือ...". */
const LEAD = /^(?:อันนี้|นี่คือ|นี่)\s*/

/** The item's name: the caption without its leading "this is", else the payee, else "โอนผ่าน QR". Numbers stay part of the name. */
export function slipTitle(caption: string, payee?: string) {
  return caption.trim().replace(LEAD, '').trim() || payee?.trim() || 'โอนผ่าน QR'
}

/** What the chat shows as the message: the caption, or "สลิปโอนเงิน" when nothing was typed. */
export const slipMessage = (caption: string) => caption.trim() || 'สลิปโอนเงิน'

/** A slip is always money out: the user's own expense category first, else the built-in words, else "อื่นๆ". No AI. */
export function slipCategory(title: string, custom: CustomCategory[]): CategoryRef {
  return matchCustom(title, custom, 'out') ?? { category: detectExpenseCategory(title), category_id: null }
}

const byLastFour = <C extends Pick<CreditCard, 'last_four_digits'>>(cards: C[], digits?: string) =>
  digits ? cards.find((c) => c.last_four_digits?.trim() === digits) : undefined

/**
 * The slip can't be saved from the sheet as it is, so the full "เพิ่มจากสลิป" form opens: amount or date not read,
 * a card number not in the app, a card bill (the sheet can't save a payment), or a slip already saved.
 */
export function slipNeedsForm(slip: Slip, cards: Pick<CreditCard, 'id' | 'last_four_digits'>[], transactions: Pick<Transaction, 'metadata'>[]) {
  if (!slip.amount || !slip.date) return true
  if (slip.payerCard && !byLastFour(cards, slip.payerCard)) return true
  if (slip.billCard) return true
  return !!slip.ref && transactions.some((t) => t.metadata.slip?.ref === slip.ref)
}

export interface SlipPayMethod {
  to: ChatTarget
  label: string
  color: string
}

/** Cash with no wallet loaded yet: the design's green dot. */
const CASH_COLOR = '#059669'

/**
 * What the slip is paid with: the card the slip names, else the card picked in the chat, else the chat's wallet
 * (named, no balance), else "โอน/เงินสด".
 */
export function slipPayMethod(
  slip: Pick<Slip, 'payerCard'>,
  cards: Pick<CreditCard, 'id' | 'last_four_digits' | 'card_name' | 'card_color'>[],
  payWith: string | null,
  chatWalletId: string | null,
  accounts: Account[],
): SlipPayMethod {
  const card = byLastFour(cards, slip.payerCard) ?? cards.find((c) => c.id === payWith)
  if (card) return { to: { cardId: card.id, walletId: chatWalletId }, label: card.card_name, color: card.card_color }
  const wallet = chatWallet(accounts, chatWalletId)
  const to = { cardId: null, walletId: chatWalletId }
  return wallet ? { to, label: wallet.name, color: walletColor(wallet).fg } : { to, label: 'โอน/เงินสด', color: CASH_COLOR }
}
