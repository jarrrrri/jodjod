// The chat's "จ่ายจาก" row: which wallet a message is paid from, and whether it may be.
import { round2, transferSign } from '../../lib/calculators'
import { baht, signed } from '../../lib/format'
import type { ParsedItem } from '../../lib/multiParser'
import { checkSpend, isWallet, walletBalance, walletGroups, walletOf } from '../../lib/wallets'
import { logMessage, useData } from '../../store/data'
import { INCOME_CATEGORY, type Account, type Transaction, type TxMetadata } from '../../types/database'

/** The wallet picked in the chat: `chatWalletId`, or the default wallet when it is null or gone. */
export function chatWallet(accounts: Account[], chatWalletId: string | null): Account | undefined {
  const wallets = accounts.filter(isWallet)
  return wallets.find((w) => w.id === chatWalletId) ?? wallets.find((w) => w.is_default)
}

/** Wallets shown as chips: those set to show in the chat, plus the one picked, spending first then savings. */
export const chatWallets = (accounts: Account[], picked: Account | undefined) =>
  walletGroups(accounts.filter(isWallet))
    .flatMap((g) => g.wallets)
    .filter((w) => w.show_in_chat || w.id === picked?.id)

/** Money a message takes out of the wallet: its expenses. Income is always paid into a wallet. */
export const cashSpent = (items: Pick<ParsedItem, 'amount' | 'category'>[]) =>
  round2(items.filter((i) => i.category !== INCOME_CATEGORY).reduce((n, i) => n + i.amount, 0))

export type ChatSpendCheck = { status: 'ok' } | { status: 'short' | 'negative'; message: string }

/**
 * May the message be saved into the wallet? `short`: no, the wallet does not hold enough.
 * `negative`: yes, with a warning (the wallet was below zero already). A message of income only is always fine.
 */
export function checkChatSpend(wallet: Account, items: Pick<ParsedItem, 'amount' | 'category'>[], transactions: Transaction[]): ChatSpendCheck {
  const spent = cashSpent(items)
  if (spent <= 0) return { status: 'ok' }
  const check = checkSpend(wallet, spent, transactions)
  if (check.status === 'short') return { status: 'short', message: `ยอดใน ${wallet.name} มีแค่ ${baht(check.balance)} เลือกกระเป๋าอื่น หรือเติมเงินก่อน` }
  return check.status === 'negative' ? { status: 'negative', message: check.message } : check
}

/** Where a chat message goes: a card, or else the wallet (`chatWalletId`, null: the default wallet). */
export interface ChatTarget {
  cardId: string | null
  walletId: string | null
}

/**
 * Saves a chat message into the card, or into the wallet after checking it holds enough.
 * `saved` false: not saved, because the wallet is short (`check`) or saving failed.
 */
export async function saveChatMessage(said: string, items: ParsedItem[], to: ChatTarget, at: Date, source: Pick<TxMetadata, 'ai' | 'voice'>) {
  const { accounts, transactions } = useData.getState()
  const wallet = to.cardId ? undefined : chatWallet(accounts, to.walletId)
  const check: ChatSpendCheck = wallet ? checkChatSpend(wallet, items, transactions) : { status: 'ok' }
  if (check.status === 'short') return { saved: false, check }
  return { saved: await logMessage(said, items, to.cardId, at, source, wallet?.id ?? null), check }
}

/** The wallets the items of a message were paid from (or into), each once. Card items have none. */
export function walletsOfItems(items: Transaction[], accounts: Account[]): Account[] {
  const found = new Map<string, Account>()
  for (const t of items) {
    const w = walletOf(t, accounts)
    if (w) found.set(w.id, w)
  }
  return [...found.values()]
}

/** The wallet's balance just after `until`: rows dated later are left out. */
export const walletBalanceAt = (wallet: Account, transactions: Transaction[], until: Date) =>
  walletBalance(wallet, transactions.filter((t) => new Date(t.tx_date).getTime() <= until.getTime()))

const isWalletTransfer = (t: Pick<Transaction, 'type' | 'metadata'>) => t.type === 'TRANSFER' && t.metadata.transfer === 'wallet'

/**
 * As it changes cash: money put into savings is money out, money taken back is money in.
 * A move between wallets changes no total, so it is 0 (and never −0).
 */
export const signedAmount = (t: Pick<Transaction, 'type' | 'amount' | 'metadata'>) =>
  t.type === 'INCOME' ? t.amount : t.type === 'TRANSFER' ? (isWalletTransfer(t) ? 0 : -transferSign(t) * t.amount) : -t.amount

/** The amount shown on a row: signed, except a move between wallets, shown as the amount moved. */
export const amountLabel = (t: Pick<Transaction, 'type' | 'amount' | 'metadata'>) => (isWalletTransfer(t) ? baht(t.amount) : signed(signedAmount(t)))

/** The wallet last picked, kept on this device so the chat starts with it after a reload. */
const PICKED_KEY = 'jodjai:chat-wallet'

export function loadPickedWallet(): string | null {
  try {
    return localStorage.getItem(PICKED_KEY)
  } catch {
    return null
  }
}

export function savePickedWallet(id: string | null) {
  try {
    if (id) localStorage.setItem(PICKED_KEY, id)
    else localStorage.removeItem(PICKED_KEY)
  } catch {
    // Private mode: it is only kept until the page is reloaded.
  }
}
