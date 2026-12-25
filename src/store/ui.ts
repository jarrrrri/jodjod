import { create } from 'zustand'
import type { Slip } from '../features/qr-slip-scanner/readSlip'
import type { CategoryRef } from '../lib/categories'
import type { Transaction } from '../types/database'

export type Tab = 'chat' | 'summary' | 'goals' | 'cards'
/** Which list the accounts tab shows. */
export type AccountTab = 'wallets' | 'cards' | 'invest'
/** Which part of "บัตร & สินเชื่อ" shows. "หนี้ & แผน" moved to the goals tab (JJ-84). */
export type DebtTab = 'card' | 'loan'
/** Which part of "เป้าหมาย" shows; `health` is hidden until JJ-06. */
export type GoalsTab = 'health' | 'debt'

/** What a new recurring item starts with. */
export interface SubscriptionDraft {
  kind: 'in' | 'out'
  name: string
  amount: number
  day: number
  category: CategoryRef
  /** First day of a month not to record, as it is already recorded. */
  skipMonth?: string
  /** JJ-73: the wallet of the chat row it comes from; null or missing: the default wallet. */
  walletId?: string | null
}

export type Sheet =
  | { kind: 'account' }
  | { kind: 'deleteAccount' }
  | { kind: 'pins' }
  | { kind: 'cardForm'; cardId?: string }
  /** JJ-152: "อัปเดตยอดจากแอปธนาคาร": limit, used, latest bill and minimum. `isNew`: right after adding the card. */
  | { kind: 'bankUpdate'; cardId: string; isNew?: boolean }
  /** JJ-97: the card delete pop-up, and the list of rows linked to the card. */
  | { kind: 'cardDelete'; cardId: string }
  | { kind: 'cardLinked'; cardId: string; view?: boolean }
  /** JJ-145: full pages of one card's installments and recurring charges. */
  | { kind: 'installments'; cardId: string }
  | { kind: 'cardSubs'; cardId: string }
  | { kind: 'day'; date: Date }
  /** JJ-145: `cardId` is the card picked at first for a new row only. */
  | { kind: 'tx'; tx?: Transaction; slip?: Slip; date: Date; cardId?: string }
  | { kind: 'sortCards' }
  | { kind: 'sortWallets' }
  | { kind: 'pay'; cardId: string }
  | { kind: 'installment'; id: string }
  | { kind: 'installmentForm'; cardId: string; id?: string }
  | { kind: 'subscriptions' }
  /** `cardId` is the payment method picked at first; null is cash. */
  | { kind: 'subscriptionForm'; cardId: string | null; id?: string; type?: 'in' | 'out'; draft?: SubscriptionDraft }
  /** `kind` is the list it was opened from, for a new account. */
  | { kind: 'accountForm'; id?: string; type?: 'save' | 'invest' }
  | { kind: 'transfer'; accountId: string; direction: 'deposit' | 'withdraw' }
  /** Money into the wallet, out of it, or moved to another wallet. `amount` and the destination `toId` are filled in at first. */
  | { kind: 'walletFlow'; walletId: string; mode: 'in' | 'out' | 'xfer'; amount?: number; toId?: string }
  | { kind: 'walletDelete'; walletId: string }
  /** A new wallet, or the one with `id`. */
  /** `onAdded`: opened from the bank statement import (JJ-44); gets the id of the new wallet once it is saved. */
  | { kind: 'walletForm'; id?: string; onAdded?: (id: string) => void }
  /** A credit card or a loan? */
  | { kind: 'addDebt' }
  | { kind: 'loanForm'; id?: string }
  | { kind: 'loanPay'; id: string; extra?: boolean }
  | { kind: 'consent' }
  | { kind: 'privacy' }
  | { kind: 'categories' }
  /** `onCreated` gets the id of the new category. */
  | { kind: 'categoryForm'; id?: string; type: 'in' | 'out'; onCreated?: (id: string) => void }
  /** The "+" in the chat: a slip or a card statement. */
  | { kind: 'attach' }
  | { kind: 'statement' }
  /** A bank account's statement; `walletId` when opened from that wallet's details. */
  | { kind: 'bankStatement'; walletId?: string }
  /** How "เหลือใช้ได้" in the chat header is worked out. */
  | { kind: 'leftToSpend' }
  | { kind: 'confirm'; title: string; body: string; yes: string; danger?: boolean; closes?: number; onYes: () => void }

export interface ToastAction {
  label: string
  run: () => void
}

interface UiState {
  tab: Tab
  accountTab: AccountTab
  debtTab: DebtTab
  goalsTab: GoalsTab
  /** Card shown in the cards tab. */
  cardId: string | null
  /** Wallet whose details show over the accounts tab; null: none. */
  walletDetailId: string | null
  /** Wallet last picked as "จ่ายจาก" in the chat; null: the default wallet. */
  chatWalletId: string | null
  /** Payment method for the next chat message: null is cash. Never saved, so it starts as cash. */
  payWith: string | null
  sheets: Sheet[]
  toast: string | null
  /** A button on the toast, e.g. "ยกเลิก" to undo what it reports. */
  toastAction: ToastAction | null
  today: Date
  /** Months before the current one that the summary tab shows; shared with the all-transactions page (JJ-79). */
  summaryBack: number
  /** 0–100 while a slip is being read. */
  slipProgress: number | null
  /** JJ-118: which slip of a batch is being read (1-based). */
  slipBatch: { index: number; total: number } | null
  /** Email of an account just deleted, while the page that says so shows. */
  deletedEmail: string | null
}

export const useUi = create<UiState>(() => ({
  tab: 'chat',
  accountTab: 'wallets',
  debtTab: 'card',
  goalsTab: 'debt',
  cardId: null,
  walletDetailId: null,
  chatWalletId: null,
  payWith: null,
  sheets: [],
  toast: null,
  toastAction: null,
  today: new Date(),
  summaryBack: 0,
  slipProgress: null,
  slipBatch: null,
  deletedEmail: null,
}))

/** What a history entry holds: how many sheets are open, over which wallet's details, from which page load. */
interface HistoryState {
  depth?: number
  walletDetailId?: string | null
  load?: string
}

// Entries pushed before a reload outlive the store: back must not reopen what they name.
const load = Math.random().toString(36).slice(2)

// Each open sheet is one browser history entry, so the phone's back gesture closes it.
export function openSheet(sheet: Sheet) {
  const { sheets: open, walletDetailId } = useUi.getState()
  const sheets = [...open, sheet]
  history.pushState({ depth: sheets.length, walletDetailId, load } satisfies HistoryState, '')
  useUi.setState({ sheets })
}

/**
 * Shows the wallet's details in place of the accounts tab, as one history entry under any sheets,
 * so the back gesture closes it. Opening another wallet replaces it.
 */
export function openWalletDetail(id: string) {
  const { sheets, walletDetailId } = useUi.getState()
  if (sheets.length) return
  if (walletDetailId) history.replaceState({ depth: 0, walletDetailId: id, load } satisfies HistoryState, '')
  else history.pushState({ depth: 0, walletDetailId: id, load } satisfies HistoryState, '')
  useUi.setState({ tab: 'cards', walletDetailId: id })
}

/** Closes every sheet, then shows the wallet's details once the history has gone back. */
export function closeSheetsToWallet(id: string) {
  const { sheets } = useUi.getState()
  if (!sheets.length) return openWalletDetail(id)
  // Runs after `listenToBack`, which was added first and has emptied `sheets` by then.
  window.addEventListener('popstate', () => openWalletDetail(id), { once: true })
  closeSheet(sheets.length)
}

/** Goes back to the accounts tab, closing any sheets over the details too. */
export function closeWalletDetail() {
  const { sheets, walletDetailId } = useUi.getState()
  if (walletDetailId) history.go(-(sheets.length + 1))
}

/**
 * The bottom tab bar. Leaving the wallet's details closes them through history, so their entry
 * goes too; tapping the accounts tab on the details goes back to the list.
 */
export function selectTab(tab: Tab) {
  if (useUi.getState().walletDetailId) {
    closeWalletDetail()
    // Shown at once; the popstate that follows agrees.
    useUi.setState({ walletDetailId: null })
  }
  useUi.setState({ tab })
}

/** "ดูแผนปลดหนี้": the goals tab on "หนี้ & แผน". */
export function openDebtPlan() {
  selectTab('goals')
  useUi.setState({ goalsTab: 'debt' })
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
    const raw = e.state as HistoryState | null
    // An entry from before a reload counts as the plain tab, sheets and details closed.
    const state = raw?.load === load ? raw : null
    const depth = state?.depth ?? 0
    useUi.setState((s) => ({ sheets: s.sheets.slice(0, depth), walletDetailId: s.tab === 'cards' ? (state?.walletDetailId ?? null) : null }))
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
/** `action`: a button on the toast; the toast then stays a little longer, and goes once it is tapped. */
export function showToast(toast: string, action?: ToastAction) {
  window.clearTimeout(toastTimer)
  useUi.setState({ toast, toastAction: action ?? null })
  toastTimer = window.setTimeout(hideToast, action ? 6000 : 4000)
}

export function hideToast() {
  window.clearTimeout(toastTimer)
  useUi.setState({ toast: null, toastAction: null })
}
