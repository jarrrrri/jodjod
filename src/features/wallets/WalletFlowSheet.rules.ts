// What the wallet flow sheet (JJ-16) checks and saves, kept apart from the sheet so it can be tested
// without a DOM. Balances and the over-spend rule come from lib/wallets; nothing is worked out here.
import type { CategoryRef } from '../../lib/categories'
import { round2 } from '../../lib/calculators'
import { baht } from '../../lib/format'
import { checkSpend, walletBalance } from '../../lib/wallets'
import { recordWalletExpense, recordWalletIncome, recordWalletTransfer } from '../../store/data'
import { closeSheet, showToast } from '../../store/ui'
import type { Account, Transaction } from '../../types/database'

export type FlowMode = 'in' | 'out' | 'xfer'

export const FLOW_MODES: FlowMode[] = ['in', 'out', 'xfer']

export const FLOW_TEXT = {
  in: {
    tab: 'เงินเข้า',
    title: 'เพิ่มเงินเข้า',
    color: '#059669',
    quick: [1000, 5000, 15000],
    note: 'นับเป็นรายรับของเดือนนี้ และบวกเข้ายอดของกระเป๋านี้',
    save: 'บันทึกเงินเข้า',
  },
  out: {
    tab: 'จ่ายออก',
    title: 'บันทึกรายจ่าย',
    color: '#E11D48',
    quick: [100, 500, 1000],
    note: 'นับเป็นรายจ่ายของเดือนนี้ และหักจากยอดของกระเป๋านี้',
    save: 'บันทึกรายจ่าย',
  },
  xfer: {
    tab: 'โอน',
    title: 'โอนไปกระเป๋าอื่น',
    color: '#4F46E5',
    quick: [100, 500, 1000],
    note: 'ย้ายเงินระหว่างกระเป๋าของคุณเอง ไม่นับเป็นรายรับหรือรายจ่าย',
    save: 'โอนเงิน',
  },
} as const satisfies Record<FlowMode, { tab: string; title: string; color: string; quick: readonly number[]; note: string; save: string }>

/** Where money in came from (design W3): a fixed list, saved as the item title. */
export const INCOME_SOURCES = ['เงินเดือน', 'งานเสริม', 'ได้รับโอน', 'คืนเงิน', 'อื่นๆ'] as const

export interface FlowDraft {
  mode: FlowMode
  amount: number
  /** Money in: one of `INCOME_SOURCES`. */
  source: string
  /** Money out: what it was spent on. */
  title: string
  /** Money out. */
  category: CategoryRef
  /** Transfer: the wallet the money goes to. */
  toId: string | null
}

type FlowWallet = Pick<Account, 'id' | 'kind' | 'is_default' | 'base_amount' | 'name'>

export type FlowCheck =
  | { ok: false; error: string }
  /** `warning`: the wallet was below zero already, so it may be saved anyway (PO answer 3). */
  | { ok: true; warning: string | null }

/** The first thing wrong with the draft, in the order of the design, or that it can be saved. */
export function checkFlow(wallet: FlowWallet, draft: FlowDraft, transactions: Transaction[]): FlowCheck {
  if (!(draft.amount > 0)) return { ok: false, error: 'ใส่จำนวนเงินมากกว่า 0' }
  let warning: string | null = null
  if (draft.mode !== 'in') {
    const spend = checkSpend(wallet, draft.amount, transactions)
    if (spend.status === 'short') return { ok: false, error: spend.message }
    if (spend.status === 'negative') warning = spend.message
  }
  if (draft.mode === 'out' && !draft.title.trim()) return { ok: false, error: 'ใส่ชื่อรายการที่จ่าย' }
  if (draft.mode === 'xfer' && (!draft.toId || draft.toId === wallet.id)) return { ok: false, error: 'เลือกกระเป๋าปลายทาง' }
  return { ok: true, warning }
}

/**
 * The warning shown in the sheet, before saving, when money goes out of a wallet that is below zero
 * already: allowed, unlike going below zero (PO answer 3).
 */
export function flowWarning(wallet: FlowWallet, mode: FlowMode, transactions: Transaction[]) {
  if (mode === 'in') return null
  const spend = checkSpend(wallet, 0, transactions)
  return spend.status === 'negative' ? spend.message : null
}

/** The wallet's balance now and after the draft is saved. */
export function flowPreview(wallet: FlowWallet, draft: Pick<FlowDraft, 'mode' | 'amount'>, transactions: Transaction[]) {
  const before = walletBalance(wallet, transactions)
  const amount = draft.amount > 0 ? draft.amount : 0
  return { before, after: round2(before + (draft.mode === 'in' ? amount : -amount)) }
}

/** The toast once it is saved. */
export function flowToast(wallet: Pick<Account, 'name'>, draft: Pick<FlowDraft, 'mode' | 'amount'>) {
  const amount = baht(draft.amount)
  if (draft.mode === 'in') return `บันทึกเงินเข้า ${amount} แล้ว`
  if (draft.mode === 'out') return `บันทึกจ่าย ${amount} จาก ${wallet.name} แล้ว`
  return `โอน ${amount} แล้ว`
}

/** Saves a draft that passed `checkFlow`, dated today. */
export function saveFlow(wallet: Pick<Account, 'id'>, draft: FlowDraft): Promise<boolean> {
  if (draft.mode === 'in') return recordWalletIncome(wallet.id, draft.amount, draft.source)
  if (draft.mode === 'out') return recordWalletExpense(wallet.id, draft.amount, draft.title, draft.category)
  return recordWalletTransfer(wallet.id, draft.toId ?? '', draft.amount)
}

/**
 * The sheet's save button: checks the draft, then closes the sheet and saves it with a toast.
 * `saved` is one ref per opening of the sheet. The sheet stays on screen until the browser goes back,
 * so a second press is ignored once a draft has been sent; one that failed the check may be pressed again.
 * Returns false only when the check failed.
 */
export function submitFlow(wallet: FlowWallet, draft: FlowDraft, transactions: Transaction[], saved: { current: boolean } = { current: false }): boolean {
  if (saved.current) return true
  if (!checkFlow(wallet, draft, transactions).ok) return false
  saved.current = true
  closeSheet()
  void saveFlow(wallet, draft).then((ok) => ok && showToast(flowToast(wallet, draft)))
  return true
}
