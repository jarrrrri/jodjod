import { create } from 'zustand'
import type { Slip } from '../features/qr-slip-scanner/readSlip'
import type { CategoryRef } from '../lib/categories'
import type { Transaction } from '../types/database'

export type Tab = 'chat' | 'summary' | 'cards'
/** Which list the accounts tab shows. */
export type AccountTab = 'cards' | 'save' | 'invest'
/** Which part of "บัตร & สินเชื่อ" shows. */
export type DebtTab = 'card' | 'loan' | 'debt'

/** What a new recurring item starts with. */
export interface SubscriptionDraft {
  kind: 'in' | 'out'
  name: string
  amount: number
  day: number
  category: CategoryRef
  /** First day of a month not to record, as it is already recorded. */
  skipMonth?: string
}

export type Sheet =
  | { kind: 'account' }
  | { kind: 'pins' }
  | { kind: 'cardForm'; cardId?: string }
  | { kind: 'day'; date: Date }
  | { kind: 'tx'; tx?: Transaction; slip?: Slip; date: Date }
  | { kind: 'sortCards' }
  | { kind: 'pay'; cardId: string }
  | { kind: 'installment'; id: string }
  | { kind: 'installmentForm'; cardId: string; id?: string }
  | { kind: 'subscriptions' }
  /** `cardId` is the payment method picked at first; null is cash. */
  | { kind: 'subscriptionForm'; cardId: string | null; id?: string; type?: 'in' | 'out'; draft?: SubscriptionDraft }
  /** `kind` is the list it was opened from, for a new account. */
  | { kind: 'accountForm'; id?: string; type?: 'save' | 'invest' }
  | { kind: 'transfer'; accountId: string; direction: 'deposit' | 'withdraw' }
  /** A credit card or a loan? */
  | { kind: 'addDebt' }
  | { kind: 'loanForm'; id?: string }
  | { kind: 'consent' }
  | { kind: 'privacy' }
  | { kind: 'categories' }
  /** `onCreated` gets the id of the new category. */
  | { kind: 'categoryForm'; id?: string; type: 'in' | 'out'; onCreated?: (id: string) => void }
  /** The "+" in the chat: a slip or a card statement. */
  | { kind: 'attach' }
  | { kind: 'statement' }
  | { kind: 'confirm'; title: string; body: string; yes: string; danger?: boolean; closes?: number; onYes: () => void }

interface UiState {
  tab: Tab
  accountTab: AccountTab
  debtTab: DebtTab
  /** Card shown in the cards tab. */
  cardId: string | null
  /** Payment method for the next chat message: null is cash. Never saved, so it starts as cash. */
  payWith: string | null
  sheets: Sheet[]
  toast: string | null
  today: Date
  /** 0–100 while a slip is being read. */
  slipProgress: number | null
}

export const useUi = create<UiState>(() => ({
  tab: 'chat',
  accountTab: 'cards',
  debtTab: 'card',
  cardId: null,
  payWith: null,
  sheets: [],
  toast: null,
  today: new Date(),
  slipProgress: null,
}))

// Each open sheet is one browser history entry, so the phone's back gesture closes it.
export function openSheet(sheet: Sheet) {
  const sheets = [...useUi.getState().sheets, sheet]
  history.pushState({ depth: sheets.length }, '')
  useUi.setState({ sheets })
}

/** Shows `sheet` in place of the top one, in the same history entry. */
export function replaceSheet(sheet: Sheet) {
  useUi.setState((s) => ({ sheets: [...s.sheets.slice(0, -1), sheet] }))
}

export function closeSheet(count = 1) {
  const open = useUi.getState().sheets.length
  if (open) history.go(-Math.min(count, open))
}

export function listenToBack() {
  const onPop = (e: PopStateEvent) => {
    const depth = (e.state as { depth?: number } | null)?.depth ?? 0
    useUi.setState((s) => ({ sheets: s.sheets.slice(0, depth) }))
  }
  window.addEventListener('popstate', onPop)
  return () => window.removeEventListener('popstate', onPop)
}

/** Moves "today" forward when the app stays open past midnight. */
export function watchToday() {
  const check = () => {
    const now = new Date()
    if (now.toDateString() !== useUi.getState().today.toDateString()) useUi.setState({ today: now })
  }
  const timer = window.setInterval(check, 60_000)
  document.addEventListener('visibilitychange', check)
  return () => {
    window.clearInterval(timer)
    document.removeEventListener('visibilitychange', check)
  }
}

let toastTimer: number | undefined
export function showToast(toast: string) {
  window.clearTimeout(toastTimer)
  useUi.setState({ toast })
  toastTimer = window.setTimeout(() => useUi.setState({ toast: null }), 4000)
}
