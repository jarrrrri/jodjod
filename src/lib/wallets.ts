import type { Account, Transaction, WalletKind } from '../types/database'
import { isSameMonth, round2 } from './calculators'
import { GONE_NAME, goneLabel } from './deletedLabel'
import { baht } from './format'

type Wallet = Pick<Account, 'id' | 'kind' | 'is_default'>
type WalletRow = Pick<Transaction, 'type' | 'amount' | 'payment_method' | 'account_id' | 'to_account_id' | 'metadata'>

export const isWallet = (a: Pick<Account, 'kind'>): a is Pick<Account, 'kind'> & { kind: WalletKind } => a.kind !== 'invest'

/** Deleted by the user: hidden, but still there for the history. */
export const isArchived = (a: Pick<Account, 'archived_at'>) => a.archived_at != null

/** The wallets in use. History, which names deleted ones too, looks in all the accounts instead. */
export const activeWallets = (accounts: Account[]) => accounts.filter((a) => isWallet(a) && !isArchived(a))

/** JJ-37: there must always be one wallet in use, so this one cannot be deleted. Investments don't count. */
export const isLastWallet = (accounts: Account[], id: string) => {
  const active = activeWallets(accounts)
  return active.length <= 1 && active.some((a) => a.id === id)
}

/** The wallet in use with this id. */
export const findWallet = (accounts: Account[], id: string | null | undefined) => activeWallets(accounts).find((a) => a.id === id)

export const WALLET_KINDS: WalletKind[] = ['bank', 'ewallet', 'cash', 'save']
const SPENDING: WalletKind[] = ['bank', 'ewallet', 'cash']

export const WALLET_KIND_LABEL: Record<WalletKind, string> = {
  bank: 'บัญชีธนาคาร',
  ewallet: 'e-Wallet',
  cash: 'เงินสด',
  save: 'บัญชีเงินเก็บ',
}

/** The 6 wallet colours; `Account.color` is an index into this. */
export const WALLET_COLORS = [
  { name: 'น้ำเงิน', fg: '#2563EB', bg: '#DBEAFE' },
  { name: 'ม่วง', fg: '#7C3AED', bg: '#EDE9FE' },
  { name: 'เขียว', fg: '#059669', bg: '#D1FAE5' },
  { name: 'เขียวหัวเป็ด', fg: '#0F766E', bg: '#CCFBF1' },
  { name: 'ส้ม', fg: '#C2410C', bg: '#FFEDD5' },
  { name: 'ชมพู', fg: '#BE185D', bg: '#FCE7F3' },
] as const

/** Out-of-range colours (e.g. typed in the database by hand) show as the first. */
export const walletColor = (w: Pick<Account, 'color'>) => WALLET_COLORS[w.color] ?? WALLET_COLORS[0]

/** What a new wallet of the kind starts with. Savings are left out of the chat. */
export const WALLET_DEFAULTS: Record<WalletKind, { color: number; showInChat: boolean }> = {
  bank: { color: 0, showInChat: true },
  ewallet: { color: 1, showInChat: true },
  cash: { color: 2, showInChat: true },
  save: { color: 3, showInChat: false },
}

/** Does a row paid by transfer or cash belong to `w`? No account_id: the default wallet's. */
export const owns = (w: Wallet, id: string | null | undefined) => (id == null ? w.is_default : id === w.id)

/**
 * How much the row adds to (or takes from) the wallet. A deposit or withdrawal moves money between
 * a wallet and `account_id`: the wallet `to_account_id` once the default wallet has changed (see
 * `pinDefaultRows`), else the default wallet. With no `account_id` (the account was deleted) only
 * the wallet changes. A wallet transfer whose `to_account_id` is gone only takes money out.
 */
export function walletEffect(w: Wallet, t: WalletRow): number {
  if (w.kind === 'invest') return 0
  switch (t.type) {
    case 'INCOME':
      return t.payment_method === 'CASH_TRANSFER' && owns(w, t.account_id) ? t.amount : 0
    case 'EXPENSE':
      return t.payment_method === 'CASH_TRANSFER' && owns(w, t.account_id) ? -t.amount : 0
    case 'CARD_BILL_PAYMENT':
      return owns(w, t.account_id) ? -t.amount : 0
    case 'TRANSFER': {
      if (t.metadata.transfer === 'wallet') {
        const out = owns(w, t.account_id) ? -t.amount : 0
        const into = t.to_account_id != null && t.to_account_id === w.id ? t.amount : 0
        return out + into
      }
      const sign = t.metadata.transfer === 'withdraw' ? -1 : 1
      const main = owns(w, t.to_account_id) ? -sign * t.amount : 0
      const account = t.account_id != null && t.account_id === w.id ? sign * t.amount : 0
      return main + account
    }
  }
}

const sumEffect = (w: Wallet, transactions: WalletRow[]) => round2(transactions.reduce((n, t) => n + walletEffect(w, t), 0))

/** Balance of a wallet: what it started with, plus money in, less money out, give or take transfers. */
export const walletBalance = (wallet: Wallet & Pick<Account, 'base_amount'>, transactions: WalletRow[]) =>
  round2(wallet.base_amount + sumEffect(wallet, transactions))

/** Money into and out of the wallet in the month of `today`, transfers left out. */
export function walletMonthFlow(wallet: Wallet, transactions: Transaction[], today: Date) {
  let into = 0
  let out = 0
  for (const t of transactions) {
    if (t.type === 'TRANSFER' || !isSameMonth(new Date(t.tx_date), today)) continue
    const n = walletEffect(wallet, t)
    if (n > 0) into += n
    else out -= n
  }
  return { in: round2(into), out: round2(out) }
}

/** What transfers of every kind moved into and out of the wallet in the month of `today`: what `walletMonthFlow` leaves out. */
export function walletMonthTransfers(wallet: Wallet, transactions: Transaction[], today: Date) {
  let into = 0
  let out = 0
  for (const t of transactions) {
    if (t.type !== 'TRANSFER' || !isSameMonth(new Date(t.tx_date), today)) continue
    const n = walletEffect(wallet, t)
    if (n > 0) into += n
    else out -= n
  }
  return { in: round2(into), out: round2(out) }
}

/**
 * JJ-130: how much `walletsTotal` (and so "เหลือใช้ได้") changes when the deposit or withdrawal
 * `recordTransfer` would write is saved. Into an investment: −amount; between two wallets: 0.
 */
export function transferEffect(accounts: Account[], account: Pick<Account, 'id'>, transfer: 'deposit' | 'withdraw', amount: number) {
  const row: WalletRow = { type: 'TRANSFER', amount, payment_method: 'CASH_TRANSFER', account_id: account.id, to_account_id: null, metadata: { transfer } }
  return round2(activeWallets(accounts).reduce((n, w) => n + walletEffect(w, row), 0))
}

/** All the money in wallets, savings wallets included, investments and deleted wallets not. */
export const walletsTotal = (wallets: Account[], transactions: Transaction[]) =>
  round2(activeWallets(wallets).reduce((n, w) => n + walletBalance(w, transactions), 0))

/**
 * Money into and out of all wallets in the month of `today`, deleted ones too, and what moved between them.
 * JJ-55: reconciles with the monthly summary (`wallets.reconcile.test.ts`): `in` = the month's INCOME
 * rows, `out` = `monthSpendSplit().cash` + card bill payments + loan payments paid from a wallet.
 * Can't match: a row naming an investment account or a wallet not in `wallets` (the app writes
 * neither) counts in the summary only.
 */
export function monthFlowAll(wallets: Account[], transactions: Transaction[], today: Date) {
  let into = 0
  let out = 0
  for (const w of wallets.filter(isWallet)) {
    const flow = walletMonthFlow(w, transactions, today)
    into += flow.in
    out += flow.out
  }
  const transfer = transactions
    .filter((t) => t.type === 'TRANSFER' && t.metadata.transfer === 'wallet' && isSameMonth(new Date(t.tx_date), today))
    .reduce((n, t) => n + t.amount, 0)
  return { in: round2(into), out: round2(out), transfer: round2(transfer) }
}

/**
 * The wallet whose money the row spends or receives: `account_id`, or the default wallet when it is
 * null. Deposits and withdrawals are the default wallet's (or `to_account_id`'s, once pinned); a
 * wallet transfer is its source's.
 * Card spending has none. A deleted wallet is still found.
 */
export function walletOf(tx: WalletRow, wallets: Account[]): Account | undefined {
  const main = () => wallets.find((w) => w.is_default)
  if (tx.type === 'TRANSFER' && tx.metadata.transfer !== 'wallet') return tx.to_account_id == null ? main() : wallets.find((w) => w.id === tx.to_account_id)
  if (tx.type !== 'TRANSFER' && tx.type !== 'CARD_BILL_PAYMENT' && tx.payment_method !== 'CASH_TRANSFER') return undefined
  if (tx.account_id == null) return main()
  return wallets.find((w) => w.id === tx.account_id && isWallet(w))
}

/**
 * JJ-38: before the default wallet changes from `oldId`, every row that counts as its money only
 * because it names no wallet is made to name it, so no balance moves with the switch. Rows paid by
 * transfer or cash, card bill payments and wallet transfers with no `account_id` get `oldId`; a
 * deposit or withdrawal gets it as `to_account_id`, its wallet side. The same as `set_default_wallet`
 * in migration 0012. Rows left as they were are the same objects.
 */
export function pinDefaultRows<T extends WalletRow>(transactions: T[], oldId: string): T[] {
  return transactions.map((t) => {
    if (t.type === 'TRANSFER' && t.metadata.transfer !== 'wallet') return t.to_account_id == null ? { ...t, to_account_id: oldId } : t
    if (t.account_id != null) return t
    const counted = t.type === 'CARD_BILL_PAYMENT' || t.type === 'TRANSFER' || t.payment_method === 'CASH_TRANSFER'
    return counted ? { ...t, account_id: oldId } : t
  })
}

/**
 * JJ-38: the wallet that becomes the default when `removedId` is deleted: the first in use as the
 * wallet list shows them (spending, then savings, each in `sort_order`). Never an investment.
 */
export const nextDefaultWallet = (accounts: Account[], removedId: string): Account | undefined =>
  walletGroups(activeWallets(accounts).filter((a) => a.id !== removedId)).flatMap((g) => g.wallets)[0]

export interface WalletGroup {
  id: 'spending' | 'savings'
  label: string
  wallets: Account[]
}

/**
 * Wallets to spend from (bank, e-wallet, cash), then savings, each in `sort_order`, the default
 * wallet first in its group (JJ-39). Without it the order is `sort_order` alone, which
 * `nextDefaultWallet` relies on: it drops the old default before asking.
 */
export function walletGroups(wallets: Account[]): WalletGroup[] {
  const sorted = [...wallets].sort((a, b) => Number(b.is_default) - Number(a.is_default) || a.sort_order - b.sort_order)
  return [
    { id: 'spending', label: 'กระเป๋าใช้จ่าย', wallets: sorted.filter((w) => (SPENDING as string[]).includes(w.kind)) },
    { id: 'savings', label: 'เงินเก็บ', wallets: sorted.filter((w) => w.kind === 'save') },
  ]
}

/** Every wallet in use, savings and those left out of the chat too: spending first, then savings. */
export const walletChoices = (accounts: Account[]) => walletGroups(activeWallets(accounts)).flatMap((g) => g.wallets)

/**
 * The wallets a card bill or loan can be paid from: every wallet in use. `show_in_chat` is for the
 * chat's own row only (JJ-154). `savedId`, the wallet a saved payment came from, is listed too when deleted.
 */
export function payWallets(accounts: Account[], savedId?: string | null): Account[] {
  const deleted = accounts.filter((a) => a.id === savedId && isWallet(a) && isArchived(a))
  return [...walletChoices(accounts), ...deleted]
}

export type SpendCheck =
  | { status: 'ok' }
  /** More than the wallet holds: not allowed. */
  | { status: 'short'; balance: number; message: string }
  /** The wallet was below zero already: allowed, with a warning (PO answer 3). */
  | { status: 'negative'; balance: number; message: string }

/**
 * May `amount` be paid or moved out of the wallet? Not more than it holds, unless it is below zero
 * already, as a default wallet starting at 0 can be: then it is allowed with a warning.
 */
export function checkSpend(wallet: Pick<Account, 'id' | 'kind' | 'is_default' | 'base_amount' | 'name'>, amount: number, transactions: WalletRow[]): SpendCheck {
  const balance = walletBalance(wallet, transactions)
  if (balance < 0) return { status: 'negative', balance, message: `ยอดใน ${wallet.name} ติดลบอยู่ ${baht(-balance)} ลองแก้ยอดยกมาให้ตรงกับยอดจริง` }
  if (amount > balance) return { status: 'short', balance, message: `ยอดใน ${wallet.name} มีแค่ ${baht(balance)}` }
  return { status: 'ok' }
}

/** The title of a move between wallets, in the chat and the history. */
export const walletTransferTitle = (from: Pick<Account, 'name'>, to: Pick<Account, 'name'>) => `โอนจาก ${from.name} ไป ${to.name}`

/** How a wallet is named on the rows of the history: "(ลบแล้ว)" after the name of a deleted one. */
export const walletLabel = (w: Pick<Account, 'name' | 'archived_at'> | undefined) => (!w ? GONE_NAME.wallet : isArchived(w) ? goneLabel(w.name, 'wallet') : w.name)

/** The wallet a recurring item without a card is counted in: the default one. Undefined while no wallet is loaded. */
export const defaultWallet = (accounts: Account[]) => activeWallets(accounts).find((a) => a.is_default)
