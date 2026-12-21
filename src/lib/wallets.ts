import type { Account, Transaction, WalletKind } from '../types/database'
import { isSameMonth, round2 } from './calculators'

type Wallet = Pick<Account, 'id' | 'kind' | 'is_default'>
type WalletRow = Pick<Transaction, 'type' | 'amount' | 'payment_method' | 'account_id' | 'to_account_id' | 'metadata'>

export const isWallet = (a: Pick<Account, 'kind'>): a is Pick<Account, 'kind'> & { kind: WalletKind } => a.kind !== 'invest'

const SPENDING: WalletKind[] = ['bank', 'ewallet', 'cash']

/** Does a row paid by transfer or cash belong to `w`? No account_id: the default wallet's. */
const owns = (w: Wallet, id: string | null | undefined) => (id == null ? w.is_default : id === w.id)

/**
 * How much the row adds to (or takes from) the wallet. A deposit or withdrawal always moves money
 * between the default wallet and `account_id`; with no `account_id` (the account was deleted) only
 * the default wallet changes. A wallet transfer whose `to_account_id` is gone only takes money out.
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
      const main = w.is_default ? -sign * t.amount : 0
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

/** All the money in wallets, savings wallets included, investments not. */
export const walletsTotal = (wallets: Account[], transactions: Transaction[]) =>
  round2(wallets.filter(isWallet).reduce((n, w) => n + walletBalance(w, transactions), 0))

/** Money into and out of all wallets in the month of `today`, and what moved between them. */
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
 * null. Deposits and withdrawals are the default wallet's; a wallet transfer is its source's.
 * Card spending has none.
 */
export function walletOf(tx: WalletRow, wallets: Account[]): Account | undefined {
  const main = () => wallets.find((w) => w.is_default)
  if (tx.type === 'TRANSFER' && tx.metadata.transfer !== 'wallet') return main()
  if (tx.type !== 'TRANSFER' && tx.type !== 'CARD_BILL_PAYMENT' && tx.payment_method !== 'CASH_TRANSFER') return undefined
  if (tx.account_id == null) return main()
  return wallets.find((w) => w.id === tx.account_id && isWallet(w))
}

export interface WalletGroup {
  id: 'spending' | 'savings'
  label: string
  wallets: Account[]
}

/** Wallets to spend from (bank, e-wallet, cash), then savings, each in `sort_order`. */
export function walletGroups(wallets: Account[]): WalletGroup[] {
  const sorted = [...wallets].sort((a, b) => a.sort_order - b.sort_order)
  return [
    { id: 'spending', label: 'กระเป๋าใช้จ่าย', wallets: sorted.filter((w) => (SPENDING as string[]).includes(w.kind)) },
    { id: 'savings', label: 'เงินเก็บ', wallets: sorted.filter((w) => w.kind === 'save') },
  ]
}
