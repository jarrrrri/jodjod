import { create } from 'zustand'
import * as accountService from '../../services/accountService'
import type { AuthUser } from '../../services/authService'
import * as categoryService from '../../services/categoryService'
import * as cardService from '../../services/cardService'
import * as installmentService from '../../services/installmentService'
import * as loanService from '../../services/loanService'
import * as goalService from '../../services/goalService'
import { loadProfile } from '../../services/profileService'
import * as subscriptionService from '../../services/subscriptionService'
import * as transactionService from '../../services/transactionService'
import { type Account, type CreditCard, type CustomCategory, type Installment, type Loan, type Profile, type Subscription, type Transaction } from '../../types/database'
import type { Goal } from '../../types/database'
import { showToast, useUi } from '../ui'
import { billSubscriptions } from './subscriptions'

export interface Data {
  accounts: Account[]
  loans: Loan[]
  categories: CustomCategory[]
  /** Cards in use. Every picker, list and total reads these. */
  cards: CreditCard[]
  /** JJ-82: cards the user deleted, kept only to name their transactions; see `cardLabel`. */
  deletedCards: CreditCard[]
  installments: Installment[]
  subscriptions: Subscription[]
  transactions: Transaction[]
  /** JJ-83: every goal, ended and done ones included; at most one active per kind. */
  goals: Goal[]
  profile: Profile | null
}
interface DataState extends Data {
  user: AuthUser | null
  status: 'idle' | 'loading' | 'ready' | 'error'
}

const EMPTY: Data = { accounts: [], loans: [], categories: [], cards: [], deletedCards: [], installments: [], subscriptions: [], transactions: [], goals: [], profile: null }

export const useData = create<DataState>(() => ({ ...EMPTY, user: null, status: 'idle' }))

async function fetchAll(user: AuthUser): Promise<Data> {
  const [profile, accounts, loans, categories, cards, installments, subscriptions, transactions, goals] = await Promise.all([
    loadProfile(user.id, user.name),
    accountService.listAccounts(),
    loanService.listLoans(),
    categoryService.listCategories(),
    cardService.listCards(),
    installmentService.listInstallments(),
    subscriptionService.listSubscriptions(),
    transactionService.listTransactions(),
    goalService.listGoals(),
  ])
  // JJ-82: deleted cards are split off here, once, so nothing else has to skip them.
  const deletedCards = cards.filter((c) => c.deleted_at != null)
  return { profile, accounts, loans, categories, cards: cards.filter((c) => c.deleted_at == null), deletedCards, installments, subscriptions, transactions, goals }
}

/** Loads everything for an account, or clears it all on logout. */
export async function startSession(user: AuthUser | null) {
  if (user && user.id === useData.getState().user?.id && useData.getState().status !== 'error') return
  useData.setState({ ...EMPTY, user, status: user ? 'loading' : 'idle' })
  // Another user's wallets must not stay picked, e.g. when switching accounts without logging out.
  useUi.setState({ walletDetailId: null, chatWalletId: null })
  if (!user) {
    useUi.setState({ tab: 'chat', accountTab: 'wallets', cardId: null, walletDetailId: null, chatWalletId: null, payWith: null, sheets: [] })
    return
  }
  try {
    const data = await fetchAll(user)
    if (useData.getState().user?.id !== user.id) return
    useData.setState({ ...data, status: 'ready' })
    void billSubscriptions()
  } catch (err) {
    console.error('load failed', err)
    if (useData.getState().user?.id === user.id) useData.setState({ status: 'error' })
  }
}

/** Picks up changes made on another device. */
export async function refresh() {
  const { user, status } = useData.getState()
  if (!user || status !== 'ready' || pending) return
  const before = version
  try {
    const data = await fetchAll(user)
    // Skip if something was changed here in the meantime.
    if (before !== version || useData.getState().user?.id !== user.id) return
    useData.setState(data)
    void billSubscriptions()
  } catch {
    // Offline: keep what is on screen.
  }
}

export let pending = 0
type AppliedListener = (before: Data, after: Data) => void
const appliedListeners = new Set<AppliedListener>()
/** Called with the store before and after each change made on this device, when it is shown (not on load, refresh or undo). */
export function onApplied(listener: AppliedListener) {
  appliedListeners.add(listener)
  return () => void appliedListeners.delete(listener)
}
export let version = 0
export let lastSave: Promise<unknown> = Promise.resolve()
/** Settles once everything changed so far has been saved. */
export const whenSaved = () => lastSave

/**
 * Shows a change at once, then saves it. If saving fails the change is taken back
 * by `undo`, so other edits made meanwhile are kept. Saves run one at a time, so an
 * item changed right after it was added is never updated before it exists.
 * `quiet`: no toast when saving fails, for forms that show the error themselves.
 */
export async function commit(apply: (d: Data) => Partial<Data>, undo: (d: Data) => Partial<Data>, save: () => Promise<void>, quiet = false) {
  const userId = useData.getState().user?.id
  pending++
  version++
  const before = useData.getState()
  useData.setState(apply)
  const after = useData.getState()
  for (const listener of appliedListeners) listener(before, after)
  try {
    const saving = lastSave.then(save)
    lastSave = saving.catch(() => {})
    await saving
    return true
  } catch (err) {
    console.error('save failed', err)
    // Signed out meanwhile: the store and the screen are the next user's, so neither is touched.
    if (useData.getState().user?.id !== userId) return false
    useData.setState(undo)
    if (!quiet) showToast('บันทึกไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่')
    return false
  } finally {
    pending--
  }
}

export const without = <T extends { id: string }>(list: T[], id: string) => list.filter((x) => x.id !== id)
export const patched = <T extends { id: string }>(list: T[], id: string, patch: Partial<T>) =>
  list.map((x) => (x.id === id ? { ...x, ...patch } : x))
export const find = <T extends { id: string }>(list: T[], id: string) => list.find((x) => x.id === id)
export const serverFields = () => ({ user_id: useData.getState().user?.id ?? '', created_at: new Date().toISOString() })
export const newId = () => crypto.randomUUID()

