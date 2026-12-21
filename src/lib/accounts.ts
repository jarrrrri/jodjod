import type { Account, Transaction } from '../types/database'
import { isSameMonth, netTransfers, round2 } from './calculators'

export { netTransfers, transferSign } from './calculators'

export const ACCOUNT_TYPES: Record<Account['kind'], string[]> = {
  save: ['ออมทรัพย์', 'ฝากประจำ', 'กองทุน', 'อื่นๆ'],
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

const transfersOf = (account: Pick<Account, 'id'>, transactions: Transaction[]) =>
  transactions.filter((t) => t.type === 'TRANSFER' && t.account_id === account.id)

export const accountBalance = (account: Account, transactions: Transaction[]) =>
  round2(account.base_amount + netTransfers(transfersOf(account, transactions)))

/** Net amount moved into the account in the month of `today`. */
export const accountMonthFlow = (account: Pick<Account, 'id'>, transactions: Transaction[], today: Date) =>
  netTransfers(transfersOf(account, transactions).filter((t) => isSameMonth(new Date(t.tx_date), today)))

/** The `base_amount` that makes the balance `value`, keeping the transfers already recorded. */
export const baseFor = (value: number, account: Pick<Account, 'id'> | null, transactions: Transaction[]) =>
  round2(value - (account ? netTransfers(transfersOf(account, transactions)) : 0))

/** What a transfer is called in the chat and the history. */
export function transferTitle(account: Pick<Account, 'kind' | 'name'>, direction: 'deposit' | 'withdraw') {
  const invest = account.kind === 'invest'
  if (direction === 'deposit') return `${invest ? 'ซื้อเพิ่ม' : 'ฝากเข้า'} ${account.name}`
  return `${invest ? 'ขาย/ถอนจาก' : 'ถอนจาก'} ${account.name}`
}
