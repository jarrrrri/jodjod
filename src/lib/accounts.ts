import type { Account, Transaction } from '../types/database'
import { isSameMonth, round2, transferSign } from './calculators'
import { walletEffect } from './wallets'

export { netTransfers, transferSign } from './calculators'

/** Types to pick from for each kind. A savings "กองทุน" became an investment "กองทุนรวม" in 0009. */
export const ACCOUNT_TYPES: Record<Account['kind'], string[]> = {
  bank: ['บัญชีธนาคาร'],
  ewallet: ['e-Wallet'],
  cash: ['เงินสด'],
  save: ['ออมทรัพย์', 'ฝากประจำ', 'อื่นๆ'],
  invest: ['หุ้น', 'กองทุนรวม', 'คริปโต', 'อื่นๆ'],
}

const TYPE_STYLE: Record<string, { fg: string; bg: string }> = {
  ออมทรัพย์: { fg: '#0F766E', bg: '#CCFBF1' },
  ฝากประจำ: { fg: '#1D4ED8', bg: '#DBEAFE' },
  กองทุน: { fg: '#7C3AED', bg: '#EDE9FE' },
  หุ้น: { fg: '#B45309', bg: '#FEF3C7' },
  กองทุนรวม: { fg: '#7C3AED', bg: '#EDE9FE' },
  คริปโต: { fg: '#0E7490', bg: '#CFFAFE' },
}
export const accountStyle = (type: string) => TYPE_STYLE[type] ?? { fg: '#475569', bg: '#F1F5F9' }

/** What the row adds to the account: a wallet as in `walletBalance`, an investment its deposits less withdrawals. */
function movement(account: Pick<Account, 'id' | 'kind' | 'is_default'>, t: Transaction) {
  if (account.kind !== 'invest') return walletEffect(account, t)
  return t.type === 'TRANSFER' && t.account_id === account.id ? transferSign(t) * t.amount : 0
}
const movements = (account: Pick<Account, 'id' | 'kind' | 'is_default'>, transactions: Transaction[]) =>
  round2(transactions.reduce((n, t) => n + movement(account, t), 0))

/** For a wallet, the same as `walletBalance`. */
export const accountBalance = (account: Account, transactions: Transaction[]) => round2(account.base_amount + movements(account, transactions))

/** Net amount moved into the account in the month of `today`. */
export const accountMonthFlow = (account: Pick<Account, 'id' | 'kind' | 'is_default'>, transactions: Transaction[], today: Date) =>
  movements(account, transactions.filter((t) => isSameMonth(new Date(t.tx_date), today)))

/** The `base_amount` that makes the balance `value`, keeping what is already recorded. */
export const baseFor = (value: number, account: Pick<Account, 'id' | 'kind' | 'is_default'> | null, transactions: Transaction[]) =>
  round2(value - (account ? movements(account, transactions) : 0))

/** What a transfer is called in the chat and the history. */
export function transferTitle(account: Pick<Account, 'kind' | 'name'>, direction: 'deposit' | 'withdraw') {
  const invest = account.kind === 'invest'
  if (direction === 'deposit') return `${invest ? 'ซื้อเพิ่ม' : 'ฝากเข้า'} ${account.name}`
  return `${invest ? 'ขาย/ถอนจาก' : 'ถอนจาก'} ${account.name}`
}
