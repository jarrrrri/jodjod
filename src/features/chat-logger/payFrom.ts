// The chat's "จ่ายจาก" row: which wallet a message is paid from, and whether it may be.
import { round2, transferSign } from '../../lib/calculators'
import { baht, signed } from '../../lib/format'
import type { ParsedItem } from '../../lib/multiParser'
import { activeWallets, checkSpend, isWallet, walletBalance, walletEffect, walletGroups, walletOf } from '../../lib/wallets'
import { logMessage, useData } from '../../store/data'
import { INCOME_CATEGORY, type Account, type Transaction, type TxMetadata } from '../../types/database'

/** The wallet picked in the chat: `chatWalletId`, or the default wallet when it is null or deleted. */
export function chatWallet(accounts: Account[], chatWalletId: string | null): Account | undefined {
  const wallets = activeWallets(accounts)
  return wallets.find((w) => w.id === chatWalletId) ?? wallets.find((w) => w.is_default)
}

/** Wallets shown as chips: those set to show in the chat, plus the one picked, spending first then savings. */
export const chatWallets = (accounts: Account[], picked: Account | undefined) =>
  walletGroups(activeWallets(accounts))
    .flatMap((g) => g.wallets)
    .filter((w) => w.show_in_chat || w.id === picked?.id)

/** Money a message takes out of the wallet: its expenses. Income is always paid into a wallet. */
export const cashSpent = (items: Pick<ParsedItem, 'amount' | 'category'>[]) =>
  round2(items.filter((i) => i.category !== INCOME_CATEGORY).reduce((n, i) => n + i.amount, 0))

export type ChatSpendCheck = { status: 'ok' } | { status: 'short' | 'negative'; message: string }

/**
 * Does saving the message leave the wallet below zero? `short`: it did not hold enough.
 * `negative`: it was below zero already. Either way the message is saved, with a warning
 * giving the balance after it, the message's income counted. A message of income only is always fine.
 */
export function checkChatSpend(wallet: Account, items: Pick<ParsedItem, 'amount' | 'category'>[], transactions: Transaction[]): ChatSpendCheck {
  const spent = cashSpent(items)
  if (spent <= 0) return { status: 'ok' }
  const check = checkSpend(wallet, spent, transactions)
  if (check.status === 'ok') return check
  const income = items.filter((i) => i.category === INCOME_CATEGORY).reduce((n, i) => n + i.amount, 0)
  const after = round2(check.balance + income - spent)
  if (after >= 0) return { status: 'ok' }
  return { status: check.status, message: `ยอดใน ${wallet.name} ติดลบ ${baht(-after)} ลองแก้ยอดยกมาให้ตรงกับยอดจริง` }
}

/** Where a chat message goes: a card, or else the wallet (`chatWalletId`, null: the default wallet). */
export interface ChatTarget {
  cardId: string | null
  walletId: string | null
}

/**
 * Saves a chat message into the card, or into the wallet, with `check` warning when the wallet
 * goes below zero. `saved` false: saving failed.
 */
export async function saveChatMessage(said: string, items: ParsedItem[], to: ChatTarget, at: Date, source: Pick<TxMetadata, 'ai' | 'voice' | 'slip'>) {
  const { accounts, transactions } = useData.getState()
  const wallet = to.cardId ? undefined : chatWallet(accounts, to.walletId)
  const check: ChatSpendCheck = wallet ? checkChatSpend(wallet, items, transactions) : { status: 'ok' }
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

/**
 * For each message (`message_id`, or the row id): each wallet it was paid from or into, and that
 * wallet's balance just after the message's last row, rows at the same moment included. The same as
 * `walletBalanceAt` for each, worked out in one pass over the rows sorted by time.
 */
export function messageWalletBalances(transactions: Transaction[], accounts: Account[]): Map<string, Map<string, number>> {
  const wallets = accounts.filter(isWallet)
  const rows = transactions.map((t) => ({ t, at: new Date(t.tx_date).getTime() })).sort((a, b) => a.at - b.at)
  const messages = new Map<string, { until: number; wallets: Map<string, Account> }>()
  for (const { t, at } of rows) {
    const id = t.metadata.message_id ?? t.id
    const m = messages.get(id) ?? { until: at, wallets: new Map<string, Account>() }
    m.until = Math.max(m.until, at)
    const w = walletOf(t, accounts)
    if (w) m.wallets.set(w.id, w)
    messages.set(id, m)
  }
  const pending = [...messages].filter(([, m]) => m.wallets.size).sort((a, b) => a[1].until - b[1].until)
  const sums = new Map(wallets.map((w) => [w.id, 0]))
  const found = new Map<string, Map<string, number>>()
  let next = 0
  rows.forEach(({ t, at }, i) => {
    for (const w of wallets) sums.set(w.id, (sums.get(w.id) ?? 0) + walletEffect(w, t))
    if (rows[i + 1]?.at === at) return
    for (; next < pending.length && pending[next][1].until <= at; next++) {
      const [id, m] = pending[next]
      found.set(id, new Map([...m.wallets.values()].map((w) => [w.id, round2(w.base_amount + round2(sums.get(w.id) ?? 0))])))
    }
  })
  return found
}

/** The wallet last picked, kept on this device for each user so the chat starts with it after a reload. */
const pickedKey = (userId: string) => `jodjai:chat-wallet:${userId}`
/** Kept for every user of the device before it was kept for each user; removed when a user's is read. */
const OLD_PICKED_KEY = 'jodjai:chat-wallet'

export function loadPickedWallet(): string | null {
  const user = useData.getState().user?.id
  if (!user) return null
  try {
    localStorage.removeItem(OLD_PICKED_KEY)
    return localStorage.getItem(pickedKey(user))
  } catch {
    return null
  }
}

export function savePickedWallet(id: string | null) {
  const user = useData.getState().user?.id
  if (!user) return
  try {
    if (id) localStorage.setItem(pickedKey(user), id)
    else localStorage.removeItem(pickedKey(user))
  } catch {
    // Private mode: it is only kept until the page is reloaded.
  }
}
