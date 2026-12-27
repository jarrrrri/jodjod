// Saving a slip from the attach sheet: the item's name and category from what the user typed, where it was paid from,
// and whether the slip has to go through the full form instead.
import { customRef, matchCustom, type CategoryRef } from '../../lib/categories'
import { detectExpenseCategory } from '../../lib/multiParser'
import { activeWallets, walletChoices, walletColor } from '../../lib/wallets'
import { EXPENSE_CATEGORIES, type Account, type CreditCard, type CustomCategory, type Transaction } from '../../types/database'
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

/** The categories a slip can be moved to: money out only, the built-in ones first. */
export const slipCategoryChoices = (custom: CustomCategory[]): CategoryRef[] => [
  ...EXPENSE_CATEGORIES.map((category) => ({ category, category_id: null })),
  ...custom.filter((c) => c.kind === 'out').map(customRef),
]

export const sameCategory = (a: CategoryRef, b: CategoryRef) => a.category === b.category && a.category_id === b.category_id

/** The category picked by hand, unless it was deleted since: then the one found in `title`. */
export const pickedCategory = (picked: CategoryRef | null, title: string, custom: CustomCategory[]): CategoryRef =>
  (picked && slipCategoryChoices(custom).find((c) => sameCategory(c, picked))) ?? slipCategory(title, custom)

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

/** What the user picked on the sheet instead: one card or one wallet. */
export type SlipPick = { cardId: string } | { walletId: string }

/** The card or wallet picked by hand, unless it was deleted since: then undefined. Any wallet in use, also one hidden from the chat. */
export function pickedPayMethod(
  pick: SlipPick | null,
  cards: Pick<CreditCard, 'id' | 'card_name' | 'card_color'>[],
  accounts: Account[],
): SlipPayMethod | undefined {
  if (!pick) return undefined
  if ('cardId' in pick) {
    const card = cards.find((c) => c.id === pick.cardId)
    return card && { to: { cardId: card.id, walletId: null }, label: card.card_name, color: card.card_color }
  }
  const wallet = activeWallets(accounts).find((w) => w.id === pick.walletId)
  return wallet && { to: { cardId: null, walletId: wallet.id, exact: true }, label: wallet.name, color: walletColor(wallet).fg }
}

/** What the user changed by hand on one slip. */
export interface SlipPicked {
  category?: CategoryRef
  pay?: SlipPick
}

/** The user's own lists and what is picked in the chat. */
export interface SlipData {
  custom: CustomCategory[]
  cards: CreditCard[]
  accounts: Account[]
  payWith: string | null
  chatWalletId: string | null
}

/** Where one slip is saved: what was picked by hand, else what was found. The row shown and the save both use this. */
export const slipTarget = (slip: Slip, title: string, picked: SlipPicked, { custom, cards, accounts, payWith, chatWalletId }: SlipData) => ({
  category: pickedCategory(picked.category ?? null, title, custom),
  pay: pickedPayMethod(picked.pay ?? null, cards, accounts) ?? slipPayMethod(slip, cards, payWith, chatWalletId, accounts),
})

/** JJ-165: is there any wallet or card to pay with? Without one there is nothing to check. */
export const hasPayChoices = ({ accounts, cards }: Pick<SlipData, 'accounts' | 'cards'>) => walletChoices(accounts).length + cards.length > 0
