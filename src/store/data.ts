import { useMemo } from 'react'
import { create } from 'zustand'
import { CONSENT_VERSION } from '../lib/consent'
import type { ImportRow } from '../lib/statement/match'
import { buildBankRows, walletMatch, type BankRow } from '../lib/bankStatement/match'
import { startsAtOpening } from '../lib/bankStatement/review'
import type { BankStatement } from '../lib/bankStatement/types'
import { cycleView, initialForBill, latestStatementDate, sameCut, signedBill, type CycleView } from '../lib/billingCycle'
import { allocatePayment, cardView, monthIncome, onBillAt, plansToTick, reallocateAfterDelete, reallocateAfterDeletes, reallocateBills, round2, type CardView, type InstallmentView } from '../lib/calculators'
import { switchDirection } from '../lib/direction'
import { cleanName } from '../lib/displayName'
import { baht, dateInput } from '../lib/format'
import type { ParsedItem } from '../lib/multiParser'
import { dueCharges, editedBilling, incomeToCome, startBilling } from '../lib/subscriptions'
import { ACCOUNT_TYPES, baseFor, transferTitle } from '../lib/accounts'
import type { CategoryRef } from '../lib/categories'
import { findWallet, isArchived, isLastWallet, isWallet, nextDefaultWallet, pinDefaultRows, WALLET_DEFAULTS, walletGroups, walletTransferTitle } from '../lib/wallets'
import { loanBaseFor, loanExtraTitle, loanPaymentTitle, loanView, type LoanView } from '../lib/loans'
import * as accountService from '../services/accountService'
import type { AuthUser } from '../services/authService'
import * as categoryService from '../services/categoryService'
import * as cardService from '../services/cardService'
import * as installmentService from '../services/installmentService'
import * as loanService from '../services/loanService'
import * as goalService from '../services/goalService'
import { loadProfile, setAiConsent, setDisplayName, setPayoffStrategy } from '../services/profileService'
import * as subscriptionService from '../services/subscriptionService'
import * as transactionService from '../services/transactionService'
import {
  INCOME_CATEGORY,
  LOAN_CATEGORY,
  PAYMENT_CATEGORY,
  TRANSFER_CATEGORY,
  type Account,
  type CreditCard,
  type CustomCategory,
  type Installment,
  type Loan,
  type LoanType,
  type NewCard,
  type NewCategory,
  type NewInstallment,
  type NewSubscription,
  type NewTransaction,
  type PaymentDetails,
  type PayoffStrategy,
  type PayType,
  type Profile,
  type Subscription,
  type Transaction,
  type TxMetadata,
  type WalletKind,
} from '../types/database'
import type { Goal, GoalKind, NewGoal } from '../types/database'
import { showToast, useUi } from './ui'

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

let pending = 0
type AppliedListener = (before: Data, after: Data) => void
const appliedListeners = new Set<AppliedListener>()
/** Called with the store before and after each change made on this device, when it is shown (not on load, refresh or undo). */
export function onApplied(listener: AppliedListener) {
  appliedListeners.add(listener)
  return () => void appliedListeners.delete(listener)
}
let version = 0
let lastSave: Promise<unknown> = Promise.resolve()
/** Settles once everything changed so far has been saved. */
export const whenSaved = () => lastSave

/**
 * Shows a change at once, then saves it. If saving fails the change is taken back
 * by `undo`, so other edits made meanwhile are kept. Saves run one at a time, so an
 * item changed right after it was added is never updated before it exists.
 * `quiet`: no toast when saving fails, for forms that show the error themselves.
 */
async function commit(apply: (d: Data) => Partial<Data>, undo: (d: Data) => Partial<Data>, save: () => Promise<void>, quiet = false) {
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

const without = <T extends { id: string }>(list: T[], id: string) => list.filter((x) => x.id !== id)
const patched = <T extends { id: string }>(list: T[], id: string, patch: Partial<T>) =>
  list.map((x) => (x.id === id ? { ...x, ...patch } : x))
const find = <T extends { id: string }>(list: T[], id: string) => list.find((x) => x.id === id)
const serverFields = () => ({ user_id: useData.getState().user?.id ?? '', created_at: new Date().toISOString() })
const newId = () => crypto.randomUUID()

// Transactions --------------------------------------------------------------

function addTransactions(items: NewTransaction[]) {
  const rows = items.map((i) => ({ ...i, ...serverFields() }))
  const ids = new Set(items.map((i) => i.id))
  return commit(
    (d) => ({ transactions: [...d.transactions, ...rows] }),
    (d) => ({ transactions: d.transactions.filter((t) => !ids.has(t.id)) }),
    () => transactionService.addTransactions(items),
  )
}

function methodFields(cardId: string | null) {
  const card = cardId ? find(useData.getState().cards, cardId) : undefined
  return {
    payment_method: card ? ('CREDIT_CARD' as const) : ('CASH_TRANSFER' as const),
    card_id: card?.id ?? null,
    card_name_snapshot: card?.card_name ?? null,
  }
}

export interface TxInput extends ParsedItem {
  date: Date
  /** null is cash. undefined keeps the current method (e.g. a deleted card). */
  cardId: string | null | undefined
  /** The wallet when not by card; null is the default wallet. undefined keeps the current one. A card has none. */
  walletId?: string | null
}

function txFields({ title, amount, category, category_id, date, cardId, walletId }: TxInput) {
  const income = category === INCOME_CATEGORY
  const method = income ? methodFields(null) : cardId === undefined ? undefined : methodFields(cardId)
  const account_id = method?.payment_method === 'CREDIT_CARD' ? null : method && walletId
  return {
    item_title: title,
    amount,
    category,
    category_id: category_id ?? null,
    type: income ? ('INCOME' as const) : ('EXPENSE' as const),
    tx_date: date.toISOString(),
    ...method,
    ...(account_id !== undefined && { account_id }),
  }
}

/** `walletId`: the wallet paid from (or into) when not by card; null or left out: the default wallet. */
export function logMessage(
  text: string,
  items: ParsedItem[],
  cardId: string | null,
  date = new Date(),
  source: Pick<TxMetadata, 'ai' | 'voice' | 'slip'> = {},
  walletId: string | null = null,
) {
  const message_id = newId()
  return addTransactions(
    items.map((item, item_index) => {
      const fields = { ...methodFields(null), ...txFields({ ...item, date, cardId }) }
      return {
        id: newId(),
        ...fields,
        account_id: fields.payment_method === 'CASH_TRANSFER' ? walletId : null,
        is_edited: false,
        metadata: { message_id, message_text: text, item_index, ...source },
      }
    }),
  )
}

export const addTransaction = (input: TxInput, metadata: TxMetadata = {}) =>
  addTransactions([{ id: newId(), ...methodFields(null), ...txFields(input), is_edited: false, metadata }])

/** Edits of transactions still being saved, oldest first, each with the row as it was before it. */
const txEdits: { id: string; before: Transaction; patch: Partial<Transaction> }[] = []

/** `row` with `key` as `from` has it, which may be not at all, e.g. account_id. */
function withKeyOf(row: Transaction, from: Transaction, key: keyof Transaction): Transaction {
  const next = { ...row, [key]: from[key] }
  if (!(key in from)) delete next[key]
  return next
}

/**
 * Takes back an edit that was not saved, one field at a time. A field that a later edit also
 * sets stays on screen. If that edit took its old value from this one, it goes back to the
 * older value when it fails too; if something came in between, e.g. a switch to income or a
 * fresh load, it keeps what it saw. A field changed by anything else is left alone.
 */
function undoEdit(list: Transaction[], edit: (typeof txEdits)[number]) {
  const later = txEdits.slice(txEdits.indexOf(edit) + 1).filter((e) => e.id === edit.id)
  return list.map((row) => {
    if (row.id !== edit.id) return row
    let shown = row
    for (const key of Object.keys(edit.patch) as (keyof Transaction)[]) {
      const next = later.find((e) => key in e.patch)
      if (!next) {
        if (row[key] === edit.patch[key]) shown = withKeyOf(shown, edit.before, key)
      } else if (next.before[key] === edit.patch[key]) next.before = withKeyOf(next.before, edit.before, key)
    }
    return shown
  })
}

const updateTx = (id: string, patch: Partial<Transaction>) => updateTxs([{ id, patch }])

/**
 * Edits several rows as one change: shown at once, saved one after the other, and if any save fails
 * the rows saved already are put back and all of them are taken back on screen (JJ-74).
 * `removed`: rows deleted in the same change, after the edits are saved (JJ-77, JJ-100); put back with them.
 * False if the first row is gone.
 */
function updateTxs(changes: { id: string; patch: Partial<Transaction> }[], removed: Transaction[] = []) {
  const { transactions } = useData.getState()
  if (!removed.length && !find(transactions, changes[0].id)) return Promise.resolve(false)
  const gone = new Set(removed.map((r) => r.id))
  const edits = changes.flatMap(({ id, patch }) => {
    const before = find(transactions, id)
    return before ? [{ id, before, patch }] : []
  })
  txEdits.push(...edits)
  return commit(
    (d) => ({ transactions: edits.reduce((list, e) => patched(list, e.id, e.patch), d.transactions.filter((t) => !gone.has(t.id))) }),
    (d) => ({ transactions: edits.reduce(undoEdit, [...d.transactions, ...removed]) }),
    async () => {
      const saved: typeof edits = []
      try {
        for (const e of edits) {
          await transactionService.updateTransaction(e.id, e.patch)
          saved.push(e)
        }
        // One statement for several rows (JJ-100): the database deletes all of them or none.
        if (removed.length === 1) await transactionService.deleteTransaction(removed[0].id)
        else if (removed.length) await transactionService.deleteTransactions(removed.map((r) => r.id))
      } catch (err) {
        // The database never keeps half of the change. Known gap: if this fails too, it does until reloaded.
        const back = (e: (typeof edits)[number]) =>
          Object.fromEntries(Object.keys(e.patch).map((key) => [key, e.before[key as keyof Transaction] ?? null]))
        await Promise.allSettled(saved.map((e) => transactionService.updateTransaction(e.id, back(e))))
        throw err
      }
    },
  ).finally(() => edits.forEach((e) => txEdits.splice(txEdits.indexOf(e), 1)))
}

export const editTransaction = (id: string, input: TxInput) => updateTx(id, { ...txFields(input), is_edited: true })

/** Marks every item of a chat message as money in or money out. */
export async function setDirection(items: Transaction[], income: boolean) {
  const changes = switchDirection(items, income, useData.getState().cards, useData.getState().categories)
  if (!changes.length) return
  const saved = await commit(
    (d) => ({ transactions: changes.reduce((list, c) => patched(list, c.before.id, c.patch), d.transactions) }),
    (d) => ({ transactions: changes.reduce((list, c) => patched(list, c.before.id, c.before), d.transactions) }),
    async () => {
      await Promise.all(changes.map((c) => transactionService.updateTransaction(c.before.id, c.patch)))
    },
  )
  // Some of the items may have been saved: show what is really stored.
  if (!saved) void refresh()
}

/**
 * A bill payment stays a bill payment of the same card, and a transfer one of the same account.
 * The installment periods a bill payment ticks follow its new amount and day.
 * `walletId`: the wallet a bill payment now comes from; left out, it stays as it was.
 */
export function editPayment(id: string, input: { title: string; amount: number; date: Date; walletId?: string | null }) {
  const { cards, installments, transactions } = useData.getState()
  const before = find(transactions, id)
  const card = find(cards, before?.card_id ?? '')
  // The other payments of the bills it leaves and joins are split again too (JJ-74).
  const splits = before && card ? reallocateBills(before, input.amount, input.date, card, installments, transactions) : new Map<string, PaymentDetails>()
  const payment = splits.get(id)
  const others = splitPatches(splits, transactions, id)
  const edited = {
    item_title: input.title,
    amount: input.amount,
    tx_date: input.date.toISOString(),
    ...(input.walletId !== undefined && { account_id: input.walletId }),
    ...(before && (payment || splitUnsaved(id)) && { metadata: { ...before.metadata, ...(payment && { payment }) } }),
    is_edited: true,
  }
  return updateTxs([{ id, patch: edited }, ...others])
}

const sameSplit = (a: PaymentDetails | undefined, b: PaymentDetails) =>
  !!a &&
  a.pay_type === b.pay_type &&
  a.installment_amount === b.installment_amount &&
  a.installments.length === b.installments.length &&
  a.installments.every((e, n) => e.id === b.installments[n].id && e.periods === b.installments[n].periods)

/** An edit still being saved may fail: the row then has to carry the split its amount goes with. */
const splitUnsaved = (rowId: string) => txEdits.some((e) => e.id === rowId && 'metadata' in e.patch)

/** The rows other than `skip` whose split changes, as edits of their metadata. */
const splitPatches = (splits: Map<string, PaymentDetails>, transactions: Transaction[], skip: string) =>
  [...splits].flatMap(([rowId, split]) => {
    const row = find(transactions, rowId)
    if (rowId === skip || !row || (sameSplit(row.metadata.payment, split) && !splitUnsaved(rowId))) return []
    return [{ id: rowId, patch: { metadata: { ...row.metadata, payment: split } } }]
  })

/** Deleting a bill payment splits the other payments of its bill again, in the same change (JJ-77). */
export function deleteTransaction(id: string) {
  const { cards, installments, transactions } = useData.getState()
  const before = find(transactions, id)
  if (!before) return Promise.resolve(false)
  const card = find(cards, before.card_id ?? '')
  const splits = card ? reallocateAfterDelete(before, card, installments, transactions) : new Map<string, PaymentDetails>()
  return updateTxs(splitPatches(splits, transactions, id), [before])
}

/**
 * JJ-100: deletes the rows together, all or none; the other payments of their bills are split
 * again in the same change, as for one delete. False if nothing was deleted.
 */
export function deleteTransactions(ids: string[]) {
  const { cards, installments, transactions } = useData.getState()
  const gone = [...new Set(ids)].flatMap((id) => find(transactions, id) ?? [])
  if (!gone.length) return Promise.resolve(false)
  if (gone.length === 1) return deleteTransaction(gone[0].id)
  const skip = new Set(gone.map((t) => t.id))
  const patches = [...new Set(gone.map((t) => t.card_id))].flatMap((cardId) => {
    const card = find(cards, cardId ?? '')
    if (!card) return []
    return splitPatches(reallocateAfterDeletes(gone, card, installments, transactions), transactions, '').filter((p) => !skip.has(p.id))
  })
  return updateTxs(patches, gone)
}

// Payments ------------------------------------------------------------------

/** `walletId`: the wallet it is paid from; null: the default wallet. */
const addPayment = (
  card: { id: string; card_name: string },
  title: string,
  amount: number,
  payment: PaymentDetails,
  { walletId = null, date = new Date(), slip, id = newId() }: { walletId?: string | null; date?: Date; slip?: TxMetadata['slip']; id?: string } = {},
) =>
  addTransactions([
    {
      id,
      tx_date: date.toISOString(),
      type: 'CARD_BILL_PAYMENT',
      category: PAYMENT_CATEGORY,
      category_id: null,
      item_title: title,
      amount,
      payment_method: 'CASH_TRANSFER',
      card_id: card.id,
      card_name_snapshot: card.card_name,
      account_id: walletId,
      is_edited: false,
      metadata: slip ? { payment, slip } : { payment },
    },
  ])

export const PAY_LABEL: Record<PayType, string> = {
  min: 'ขั้นต่ำ',
  custom: 'ระบุเอง',
  full: 'ตามยอด',
  installment: 'ผ่อนรายเดือน',
  installment_close: 'ปิดยอดผ่อน',
}

export const payBill = (card: CardView, amount: number, type: 'min' | 'custom' | 'full', walletId: string | null = null) =>
  addPayment(card, `ชำระบัตร ${card.card_name} (${PAY_LABEL[type]})`, amount, allocatePayment(card, amount, type), { walletId })

/**
 * "จ่ายเต็มบิลแล้ว" in the chat: the same row as PaySheet "เต็มบิล", for `amount` (what is left of the
 * latest bill). `id` is the new row's, so the toast can undo it.
 */
export function payFullBill(card: CardView, amount: number, walletId: string | null = null) {
  const id = newId()
  return { id, saved: addPayment(card, `ชำระบัตร ${card.card_name} (${PAY_LABEL.full})`, amount, allocatePayment(card, amount, 'full'), { walletId, id }) }
}

/** A bill payment read from a slip, on the slip's date. */
export function payBillFromSlip(card: CardView, amount: number, date: Date, ref?: string, walletId: string | null = null) {
  const { cards, transactions } = useData.getState()
  const payment = splitPayment(cards.find((c) => c.id === card.id) ?? card, amount, date, transactions)
  return addPayment(card, `ชำระบัตร ${card.card_name} (${PAY_LABEL[payment.pay_type === 'full' ? 'full' : 'custom']})`, amount, payment, { walletId, date, slip: { ref } })
}

/** How a payment made on `date`, which may be before today, is split over the card as it was then. */
function splitPayment(base: CreditCard, amount: number, date: Date, transactions: Transaction[]) {
  const { installments, subscriptions } = useData.getState()
  const onDate = cardView(base, installments, subscriptions, transactions, date)
  const type = amount === cycleView(onDate, transactions, date).due ? 'full' : 'custom'
  // Plans an imported statement dated after the payment reconciled count its period already (JJ-75).
  const plans = plansToTick(base.id, installments, transactions, date)
  return allocatePayment(plans === installments ? onDate : cardView(base, plans, subscriptions, transactions, date), amount, type)
}

/**
 * "ผ่อนเดือนนี้แล้ว": once per billing cycle; does nothing if the latest bill's period is already
 * ticked, or the plan is not on that bill yet (JJ-56: added after its statement date).
 */
export const payInstallmentMonth = async (card: CardView, inst: InstallmentView) =>
  inst.closed || inst.paidThisCycle || !onBillAt(inst, card.statementDate) ? false : addPayment(card, `ผ่อน ${inst.item_name} (งวด ${inst.paid + 1}/${inst.total_months})`, inst.monthly_amount, {
    pay_type: 'installment',
    installment_amount: inst.monthly_amount,
    installments: [{ id: inst.id, periods: 1 }],
  })

export const closeInstallment = (card: CardView, inst: InstallmentView) =>
  addPayment(card, `ปิดยอดผ่อน ${inst.item_name}`, inst.remaining, {
    pay_type: 'installment_close',
    installment_amount: inst.remaining,
    installments: [{ id: inst.id, periods: inst.left }],
  })

// Statements ----------------------------------------------------------------

export interface StatementImport {
  fingerprint: string
  statementDate: string
  rows: ImportRow[]
  /** The app's card for each card of the statement. */
  cardIds: (string | null)[]
  /** New normal spending per card, when its balance should follow the statement. */
  normals: Map<string, number>
  /** Printed total and minimum per card (JJ-141). */
  bills?: Map<string, { total: number; minimum?: number }>
  /** Installment plans of the statement: new ones to add, and periods paid to move. */
  installments?: { add: Omit<NewInstallment, 'id'>[]; update: { id: string; patch: Partial<Pick<Installment, 'paid_months' | 'statement_ref'>> }[] }
}

/**
 * Saves the ticked rows on the statement's dates, as one chat message, with the installments to
 * add or move, and records the import on each card of the file (JJ-57). All of it is taken back if
 * saving fails.
 */
export function importStatement(input: StatementImport) {
  const { cards } = useData.getState()
  const message_id = newId()
  const meta = (line: string) => ({ fp: input.fingerprint, line, at: new Date().toISOString(), period: input.statementDate })
  const items: NewTransaction[] = []
  input.rows.forEach((r, item_index) => {
    const card = find(cards, input.cardIds[r.card] ?? '')
    if (!card || !r.on || r.locked) return
    const base = {
      id: newId(),
      tx_date: new Date(`${r.date}T12:00:00`).toISOString(),
      item_title: r.title,
      amount: r.amount,
      card_id: card.id,
      card_name_snapshot: card.card_name,
      is_edited: false,
    }
    if (r.payment) {
      items.push({
        ...base,
        type: 'CARD_BILL_PAYMENT',
        category: PAYMENT_CATEGORY,
        category_id: null,
        payment_method: 'CASH_TRANSFER',
        metadata: { message_id, item_index, payment: { pay_type: 'custom', installment_amount: 0, installments: [] }, statement: meta(r.id) },
      })
    } else {
      items.push({ ...base, type: 'EXPENSE', category: r.category.category, category_id: r.category.category_id ?? null, payment_method: 'CREDIT_CARD', metadata: { message_id, item_index, statement: meta(r.id) } })
    }
  })
  // What the saved rows add to each card, so its balance can be set to follow the statement.
  const added = new Map<string, number>()
  for (const t of items) added.set(t.card_id!, round2((added.get(t.card_id!) ?? 0) + (t.type === 'EXPENSE' ? t.amount : -t.amount)))
  const patches = new Map<string, Partial<CreditCard>>()
  for (const [id, normal] of input.normals) {
    const card = find(cards, id)
    if (!card) continue
    const view = cardView(card, useData.getState().installments, [], useData.getState().transactions, useUi.getState().today)
    const after = round2(view.normalSigned + (added.get(id) ?? 0))
    if (after !== normal) patches.set(id, { initial_balance: round2(card.initial_balance + normal - after) })
  }
  // JJ-57: every card of the file records this import, even when no row is saved, so its bill shows
  // as exact. The printed date is kept; a file older than the card's last one changes nothing.
  const importedAt = new Date().toISOString()
  for (const id of new Set(input.cardIds)) {
    const card = id ? find(cards, id) : undefined
    if (!card || (card.last_statement_date && card.last_statement_date > input.statementDate)) continue
    patches.set(card.id, { ...patches.get(card.id), last_statement_date: input.statementDate, last_statement_imported_at: importedAt })
    const bill = input.bills?.get(card.id)
    // A bill the user typed for a later cut stays (JJ-141).
    if (bill && !(card.bill_date && card.bill_date > input.statementDate && !sameCut(card.bill_date, input.statementDate)))
      patches.set(card.id, { ...patches.get(card.id), bill_date: input.statementDate, bill_total: bill.total, bill_minimum: bill.minimum ?? null, bill_source: 'statement' })
  }
  const rows = items.map((i) => ({ ...i, ...serverFields() }))
  const ids = new Set(items.map((i) => i.id))
  const known = new Set(cards.map((c) => c.id))
  const newInst: NewInstallment[] = (input.installments?.add ?? []).filter((i) => known.has(i.card_id)).map((i) => ({ id: newId(), ...i }))
  const instIds = new Set(newInst.map((i) => i.id))
  const instPatches = new Map((input.installments?.update ?? []).map((u) => [u.id, u.patch]))
  const oldInst = useData.getState().installments.filter((i) => instPatches.has(i.id))
  for (const id of instPatches.keys()) if (!oldInst.some((i) => i.id === id)) instPatches.delete(id)
  // A file older than the bill stored on the card: what it adds is in that bill already, so the bill stays (JJ-141).
  for (const id of input.normals.keys()) {
    const card = find(cards, id)
    if (!card?.bill_date || card.bill_date <= input.statementDate || sameCut(card.bill_date, input.statementDate)) continue
    const { installments, transactions } = useData.getState()
    const { today } = useUi.getState()
    const bill = signedBill(cycleView(cardView(card, installments, [], transactions, today), transactions, today))
    const plans = [...installments.map((i) => ({ ...i, ...instPatches.get(i.id) })), ...newInst.map((i) => ({ ...i, ...serverFields() }))]
    const initial = initialForBill(card, bill, plans, [...transactions, ...rows], today, true)
    if (initial !== null) patches.set(id, { ...patches.get(id), initial_balance: initial })
  }
  const before = cards.filter((c) => patches.has(c.id))
  return commit(
    (d) => ({
      transactions: [...d.transactions, ...rows],
      cards: d.cards.map((c) => (patches.has(c.id) ? { ...c, ...patches.get(c.id) } : c)),
      installments: [...d.installments.map((i) => (instPatches.has(i.id) ? { ...i, ...instPatches.get(i.id) } : i)), ...newInst.map((i) => ({ ...i, ...serverFields() }))],
    }),
    (d) => ({
      transactions: d.transactions.filter((t) => !ids.has(t.id)),
      // Only the fields this import set go back, also ones the card did not have yet (JJ-57).
      cards: d.cards.map((c) => {
        const old = before.find((b) => b.id === c.id)
        const keys = Object.keys(patches.get(c.id) ?? {}) as (keyof CreditCard)[]
        return old ? { ...c, ...Object.fromEntries(keys.map((k) => [k, old[k]])) } : c
      }),
      installments: oldInst.reduce((list, i) => patched(list, i.id, i), d.installments.filter((i) => !instIds.has(i.id))),
    }),
    async () => {
      if (items.length) await transactionService.addTransactions(items)
      if (newInst.length) await installmentService.addInstallments(newInst)
      await Promise.all([...instPatches].map(([id, p]) => installmentService.updateInstallment(id, p)))
      await Promise.all([...patches].map(([id, p]) => cardService.updateCard(id, p)))
    },
  ).then((ok) => (ok ? items.length : null))
}

export interface BankStatementImport {
  statement: BankStatement
  walletId: string
  rows: BankRow[]
  /** The wallet was added during this import: with nothing in it yet, it starts at the statement's opening balance (JJ-44). */
  addedNow?: boolean
}

export type BankImportResult = { ok: true; saved: number } | { ok: false; reason: string }

/**
 * JJ-43: saves the ticked rows of a bank statement in the wallet, as one chat message. Income and
 * interest are INCOME, money out is EXPENSE (both paid by transfer), card payments CARD_BILL_PAYMENT,
 * and a `self` row with another wallet chosen a wallet TRANSFER. Every row has `account_id = walletId`
 * (never null, even for the default wallet) except a transfer into the wallet, which is stored like
 * `recordWalletTransfer` does (its source is the other wallet). A wallet with no saved bank + last 4
 * gets the file's. A file whose numbers don't add up is refused, and rows already saved here are
 * dropped again (a double tap or a second device can't save them twice). All of it is taken back if
 * saving fails.
 */
export async function importBankStatement(input: BankStatementImport): Promise<BankImportResult> {
  const { accounts, cards, categories, transactions } = useData.getState()
  const { statement } = input
  const wallet = findWallet(accounts, input.walletId)
  if (!wallet) return { ok: false, reason: 'ไม่พบบัญชีนี้' }
  const fresh = buildBankRows(statement, wallet, { transactions, cards, custom: categories })
  if (!fresh.ok) return fresh
  const done = new Set(fresh.rows.filter((r) => r.flag === 'done').map((r) => r.id))

  const message_id = newId()
  const at = new Date().toISOString()
  const meta = (line: string) => ({ fp: statement.fingerprint, line, at, until: statement.periodTo })
  const items: NewTransaction[] = []
  for (const r of input.rows) {
    if (!r.on || done.has(r.id)) continue
    const base = {
      id: newId(),
      tx_date: new Date(`${r.date}T12:00:00`).toISOString(),
      item_title: r.title,
      amount: r.amount,
      card_id: null,
      card_name_snapshot: null,
      account_id: wallet.id,
      is_edited: false,
    }
    const metadata = { message_id, item_index: items.length, statement: meta(r.line.key) }
    const other = r.toWalletId && r.toWalletId !== wallet.id ? findWallet(accounts, r.toWalletId) : undefined
    // The other wallet was deleted meanwhile: never save a transfer as income or spending.
    if (r.toWalletId && r.toWalletId !== wallet.id && !other) continue
    const card = !r.income && r.cardId ? find(cards, r.cardId) : undefined
    // Nor a card's bill as spending, when the card was deleted meanwhile.
    if (!other && !r.income && r.cardId && !card) continue
    if (other) {
      items.push({
        ...base,
        type: 'TRANSFER',
        category: TRANSFER_CATEGORY,
        category_id: null,
        payment_method: 'CASH_TRANSFER',
        account_id: r.income ? other.id : wallet.id,
        to_account_id: r.income ? wallet.id : other.id,
        metadata: { ...metadata, transfer: 'wallet' },
      })
    } else if (card) {
      items.push({
        ...base,
        type: 'CARD_BILL_PAYMENT',
        category: PAYMENT_CATEGORY,
        category_id: null,
        payment_method: 'CASH_TRANSFER',
        card_id: card.id,
        card_name_snapshot: card.card_name,
        // Split over the card's installments below, once all the payments are known.
        metadata: { ...metadata, payment: { pay_type: 'custom', installment_amount: 0, installments: [] } },
      })
    } else {
      items.push({ ...base, type: r.income ? 'INCOME' : 'EXPENSE', category: r.category.category, category_id: r.category.category_id ?? null, payment_method: 'CASH_TRANSFER', metadata })
    }
  }
  if (!items.length) return { ok: true, saved: 0 }

  // Like a slip (`payBillFromSlip`): each payment on the card as it was on its day, oldest first, so
  // two payments in one file don't tick the same period.
  let known: Transaction[] = transactions
  for (const pay of items.filter((i) => i.type === 'CARD_BILL_PAYMENT').sort((a, b) => a.tx_date.localeCompare(b.tx_date))) {
    pay.metadata = { ...pay.metadata, payment: splitPayment(find(cards, pay.card_id!)!, pay.amount, new Date(pay.tx_date), known) }
    known = [...known, { ...pay, ...serverFields() }]
  }

  // Remember which bank account the wallet is; never replace a different one.
  const match = walletMatch(statement, wallet, accounts)
  const pair = match.status === 'unknown' && !match.owner && /^[0-9]{4}$/.test(statement.accountLast4)
  const opening = startsAtOpening(input.addedNow ?? false, wallet, transactions)
  const patch: Partial<Account> | null =
    pair || opening ? { ...(pair && { statement_bank: statement.bank, account_last4: statement.accountLast4 }), ...(opening && baseFields(statement.openingBalance)) } : null
  const rows = items.map((i) => ({ ...i, ...serverFields() }))
  const ids = new Set(items.map((i) => i.id))
  const old: Partial<Account> = {
    ...(pair && { statement_bank: wallet.statement_bank ?? null, account_last4: wallet.account_last4 ?? null }),
    ...(opening && { base_amount: wallet.base_amount, value_updated_at: wallet.value_updated_at }),
  }
  const ok = await commit(
    (d) => ({ transactions: [...d.transactions, ...rows], accounts: patch ? patched(d.accounts, wallet.id, patch) : d.accounts }),
    (d) => ({ transactions: d.transactions.filter((t) => !ids.has(t.id)), accounts: patch ? patched(d.accounts, wallet.id, old) : d.accounts }),
    async () => {
      // The wallet first: if it fails nothing is half saved, and a bank remembered for nothing is harmless.
      if (patch) await accountService.updateAccount(wallet.id, patch)
      await transactionService.addTransactions(items)
    },
  )
  return ok ? { ok: true, saved: items.length } : { ok: false, reason: 'บันทึกไม่สำเร็จ' }
}

// Cards ---------------------------------------------------------------------

export function updateCard(id: string, patch: Partial<CreditCard>) {
  const before = find(useData.getState().cards, id)
  if (!before) return Promise.resolve(false)
  return commit(
    (d) => ({ cards: patched(d.cards, id, patch) }),
    // Every field of the patch goes back, also ones the card did not have yet (JJ-141).
    (d) => ({ cards: patched(d.cards, id, Object.fromEntries((Object.keys(patch) as (keyof CreditCard)[]).map((k) => [k, before[k]]))) }),
    () => cardService.updateCard(id, patch),
  )
}

/** JJ-141: sets the latest bill to what the bank printed. `minimum` null: not known. */
export async function saveBill(id: string, total: number, minimum: number | null) {
  const { cards, installments, transactions } = useData.getState()
  const { today } = useUi.getState()
  const card = find(cards, id)
  const initial = card && initialForBill(card, total, installments, transactions, today)
  if (!card || initial == null) return false
  return updateCard(id, {
    ...(initial === card.initial_balance ? {} : { initial_balance: initial }),
    bill_date: dateInput(latestStatementDate(card, today)),
    bill_total: total,
    bill_minimum: minimum,
    bill_source: 'user',
  })
}

export type CardInput = Omit<NewCard, 'id' | 'sort_order' | 'limit_group'>

/**
 * Adds a card, or saves the one with `id`. `shareWith` is a card whose credit limit this one uses
 * too, or null for a limit of its own. Every card of the shared group gets the limit typed in.
 * Resolves to the card's id once saved, or null when saving failed.
 */
export async function saveCard(id: string | null, input: CardInput, shareWith: string | null): Promise<string | null> {
  const { cards } = useData.getState()
  const before = id ? find(cards, id) : undefined
  if (id && !before) return null
  const target = shareWith ? find(cards, shareWith) : undefined
  const limit_group = target ? (target.limit_group ?? newId()) : null
  const others = new Map<string, Partial<CreditCard>>()
  if (target) {
    for (const c of cards) {
      if (c.id === id || (c.id !== target.id && (!target.limit_group || c.limit_group !== target.limit_group))) continue
      const patch: Partial<CreditCard> = {}
      if (c.limit_group !== limit_group) patch.limit_group = limit_group
      if (c.credit_limit !== input.credit_limit) patch.credit_limit = input.credit_limit
      if (Object.keys(patch).length) others.set(c.id, patch)
    }
  }
  const row = before ? { ...input, limit_group } : { id: newId(), ...input, limit_group, sort_order: Math.max(0, ...cards.map((c) => c.sort_order)) + 1 }
  const cardId = before?.id ?? (row as CreditCard).id
  // Sent only when it changes, so a database without migration 0008 still saves other edits.
  // A stored bill belongs to the old statement day's cut: a new day drops it (JJ-141).
  const dropBill = before?.bill_date && before.statement_day !== input.statement_day ? { bill_date: null, bill_total: null, bill_minimum: null, bill_source: null } : {}
  const patch: Partial<CreditCard> = { ...input, ...dropBill, ...(before?.limit_group === limit_group ? {} : { limit_group }) }
  const oldOthers = cards.filter((c) => others.has(c.id))
  if (!before) useUi.setState({ cardId })
  const applyOthers = (list: CreditCard[]) => list.map((c) => (others.has(c.id) ? { ...c, ...others.get(c.id) } : c))
  return commit(
    (d) => ({ cards: applyOthers(before ? patched(d.cards, cardId, patch) : [...d.cards, { ...(row as CreditCard), ...serverFields() }]) }),
    (d) => ({ cards: oldOthers.reduce((list, c) => patched(list, c.id, c), before ? patched(d.cards, cardId, before) : without(d.cards, cardId)) }),
    async () => {
      await (before ? cardService.updateCard(cardId, patch) : cardService.addCard(row as NewCard))
      await Promise.all([...others].map(([otherId, p]) => cardService.updateCard(otherId, p)))
    },
  ).then((ok) => (ok ? cardId : null))
}

/**
 * JJ-101: saves the order of wallets. `ids` = the movable wallets, spending then savings, without the
 * default wallet (locked first in its group) and without archived ones; their `sort_order` stays.
 * Only rows whose number changed are written.
 */
export async function reorderWallets(ids: string[]) {
  const before = new Map(useData.getState().accounts.map((a) => [a.id, a.sort_order]))
  const order = new Map(ids.map((id, i) => [id, i + 1]))
  const changed = ids.filter((id) => before.has(id) && before.get(id) !== order.get(id))
  if (!changed.length) return
  const apply = (to: Map<string, number>) => (d: Data) => ({
    accounts: d.accounts.map((a) => (to.has(a.id) ? { ...a, sort_order: to.get(a.id) as number } : a)),
  })
  const saved = await commit(apply(order), apply(before), async () => {
    await Promise.all(changed.map((id) => accountService.updateAccount(id, { sort_order: order.get(id) })))
  })
  // Some of them may have been saved: show what is really stored.
  if (!saved) void refresh()
}

/** Saves the order of `ids` as the order cards are shown in everywhere. */
export async function reorderCards(ids: string[]) {
  const before = new Map(useData.getState().cards.map((c) => [c.id, c.sort_order]))
  const order = new Map(ids.map((id, i) => [id, i + 1]))
  const changed = ids.filter((id) => before.get(id) !== order.get(id))
  if (!changed.length) return
  const apply = (to: Map<string, number>) => (d: Data) => ({
    cards: cardService.sortCards(d.cards.map((c) => ({ ...c, sort_order: to.get(c.id) ?? c.sort_order }))),
  })
  const saved = await commit(apply(order), apply(before), async () => {
    await Promise.all(changed.map((id) => cardService.updateCard(id, { sort_order: order.get(id) })))
  })
  // Some of them may have been saved: show what is really stored.
  if (!saved) void refresh()
}

export function deleteCard(id: string) {
  const before = useData.getState()
  const card = find(before.cards, id)
  if (!card) return Promise.resolve(false)
  const installments = before.installments.filter((i) => i.card_id === id)
  const subscriptions = before.subscriptions.filter((s) => s.card_id === id)
  const deleted_at = new Date().toISOString()
  useUi.setState((s) => ({ cardId: null, payWith: s.payWith === id ? null : s.payWith }))
  // JJ-82: the card is hidden, not removed, so its transactions keep card_id and are left alone.
  return commit(
    (d) => ({
      cards: without(d.cards, id),
      deletedCards: [...without(d.deletedCards, id), { ...card, deleted_at }],
      installments: d.installments.filter((i) => i.card_id !== id),
      subscriptions: d.subscriptions.filter((s) => s.card_id !== id),
    }),
    (d) => ({
      cards: cardService.sortCards([...without(d.cards, id), card]),
      deletedCards: without(d.deletedCards, id),
      installments: [...d.installments, ...installments],
      subscriptions: [...d.subscriptions, ...subscriptions],
    }),
    () => cardService.deleteCard(id, deleted_at),
  )
}

// Installments --------------------------------------------------------------

/**
 * `fromBalance` is the part of the card's balance that was this installment all along, as when the
 * balance was copied from a bank app: it moves out of normal spending so it isn't counted twice.
 */
export function addInstallment(item: Omit<NewInstallment, 'id'>, fromBalance = 0) {
  const row = { id: newId(), ...item }
  const card = fromBalance ? find(useData.getState().cards, item.card_id) : undefined
  const initial = card ? { initial_balance: round2(card.initial_balance - fromBalance) } : undefined
  return commit(
    (d) => ({
      installments: [...d.installments, { ...row, ...serverFields() }],
      ...(card && initial ? { cards: patched(d.cards, card.id, initial) } : {}),
    }),
    (d) => ({
      installments: without(d.installments, row.id),
      ...(card ? { cards: patched(d.cards, card.id, { initial_balance: card.initial_balance }) } : {}),
    }),
    async () => {
      await installmentService.addInstallment(row)
      if (card && initial) await cardService.updateCard(card.id, initial)
    },
  )
}

export function updateInstallment(id: string, patch: Partial<Installment>) {
  const before = find(useData.getState().installments, id)
  if (!before) return Promise.resolve(false)
  return commit(
    (d) => ({ installments: patched(d.installments, id, patch) }),
    (d) => ({ installments: patched(d.installments, id, before) }),
    () => installmentService.updateInstallment(id, patch),
  )
}

export function deleteInstallment(id: string) {
  const before = find(useData.getState().installments, id)
  if (!before) return Promise.resolve(false)
  return commit(
    (d) => ({ installments: without(d.installments, id) }),
    (d) => ({ installments: [...d.installments, before] }),
    () => installmentService.deleteInstallment(id),
  )
}

// Subscriptions -------------------------------------------------------------

/**
 * Records every recurring item whose day has arrived, as an expense or as income. Runs on
 * fresh data only, so a charge the user deleted on another device does not come back.
 */
async function billSubscriptions() {
  const { subscriptions, transactions, cards, accounts } = useData.getState()
  const { charges, billed } = dueCharges(subscriptions, transactions, cards, accounts, new Date())
  if (!billed.length) return
  const rows = charges.map((c) => ({ ...c, ...serverFields() }))
  const ids = new Set(charges.map((c) => c.id))
  const before = subscriptions.filter((s) => billed.some((b) => b.id === s.id))
  const saved = await commit(
    (d) => ({
      transactions: [...d.transactions, ...rows],
      subscriptions: billed.reduce((list, b) => patched(list, b.id, b), d.subscriptions),
    }),
    (d) => ({
      transactions: d.transactions.filter((t) => !ids.has(t.id)),
      subscriptions: before.reduce((list, b) => patched(list, b.id, { billed_through: b.billed_through }), d.subscriptions),
    }),
    async () => {
      // Charges first: if the second step fails, the next run skips the ones already saved.
      if (charges.length) await transactionService.addSubscriptionCharges(charges)
      await Promise.all(billed.map(({ id, ...patch }) => subscriptionService.updateSubscription(id, patch)))
    },
  )
  if (!saved || !charges.length) return
  showToast(
    charges.length === 1
      ? `บันทึก ${charges[0].item_title} ${baht(charges[0].amount)} เป็น${charges[0].type === 'INCOME' ? 'รายรับ' : 'รายจ่าย'}แล้ว`
      : `บันทึกรายการประจำที่ถึงรอบแล้ว ${charges.length} รายการ`,
  )
}

export async function addSubscription(item: Omit<NewSubscription, 'id' | 'billed_through'>) {
  const row = { id: newId(), ...item, billed_through: startBilling(item.billing_day, new Date()) }
  const saved = await commit(
    (d) => ({ subscriptions: [...d.subscriptions, { ...row, ...serverFields() }] }),
    (d) => ({ subscriptions: without(d.subscriptions, row.id) }),
    () => subscriptionService.addSubscription(row),
  )
  if (saved) void billSubscriptions()
  return saved
}

export async function updateSubscription(id: string, patch: Partial<Subscription>) {
  const before = find(useData.getState().subscriptions, id)
  if (!before) return false
  const billed_through = editedBilling(before, { ...before, ...patch }, new Date())
  // Sent only when it changes, so a date another device has moved on is not set back.
  if (billed_through !== before.billed_through) patch = { ...patch, billed_through }
  // JJ-73: left out when unchanged, so items still save before migration 0017.
  if ('account_id' in patch && (patch.account_id ?? null) === (before.account_id ?? null)) {
    const { account_id: _same, ...rest } = patch
    patch = rest
  }
  const saved = await commit(
    (d) => ({ subscriptions: patched(d.subscriptions, id, patch) }),
    (d) => ({ subscriptions: patched(d.subscriptions, id, before) }),
    () => subscriptionService.updateSubscription(id, patch),
  )
  if (saved) void billSubscriptions()
  return saved
}

export function deleteSubscription(id: string) {
  const before = find(useData.getState().subscriptions, id)
  if (!before) return Promise.resolve(false)
  return commit(
    (d) => ({ subscriptions: without(d.subscriptions, id) }),
    (d) => ({ subscriptions: [...d.subscriptions, before] }),
    () => subscriptionService.deleteSubscription(id),
  )
}

// Accounts ------------------------------------------------------------------

export interface AccountInput {
  kind: Account['kind']
  type: string
  name: string
  institution: string
  /** The balance now, or the value of an investment. */
  value: number
  /** Wallets only; left as they are when not given. */
  color?: number
  showInChat?: boolean
}

/** No `value`: the balance is left as it is. */
type AccountChange = Omit<AccountInput, 'value'> & { value?: number }

const accountFields = (input: AccountChange) => ({
  kind: input.kind,
  type: input.type,
  name: input.name.trim(),
  institution: input.institution.trim() || null,
  ...(input.color !== undefined && { color: input.color }),
  ...(input.showInChat !== undefined && { show_in_chat: input.showInChat }),
})
const baseFields = (base_amount: number) => ({ base_amount, value_updated_at: new Date().toISOString() })

/** The default wallet is made by the database (or `lib/db` in demo mode), never here. */
export function addAccount(input: AccountInput) {
  const sort_order = Math.max(0, ...useData.getState().accounts.map((a) => a.sort_order)) + 1
  const row = { id: newId(), color: 0, show_in_chat: true, ...accountFields(input), ...baseFields(input.value), sort_order, is_default: false }
  return commit(
    (d) => ({ accounts: [...d.accounts, { ...row, ...serverFields() }] }),
    (d) => ({ accounts: without(d.accounts, row.id) }),
    () => accountService.addAccount(row),
  )
}

/** The group a wallet kind is in; see `walletGroups`. */
const groupOf = (kind: Account['kind']) => (kind === 'save' ? 'savings' : 'spending')
/** The `sort_order` that puts a wallet at the end of the group of `kind`. */
const endOfGroup = (accounts: Account[], kind: WalletKind) =>
  Math.max(0, ...walletGroups(accounts).find((g) => g.id === groupOf(kind))!.wallets.map((w) => w.sort_order)) + 1

/**
 * Typing in a new balance keeps the transfers already recorded; see `baseFor`. Without one, the
 * balance is not sent, so it can't undo a change made on another device.
 * A wallet that moves between spending and savings goes to the end of its new group.
 */
export function updateAccount(id: string, input: AccountChange) {
  const { accounts, transactions } = useData.getState()
  const before = find(accounts, id)
  if (!before) return Promise.resolve(false)
  const next = { kind: input.kind }
  const moved = isWallet(before) && isWallet(next) && groupOf(before.kind) !== groupOf(next.kind)
  const patch = {
    ...accountFields(input),
    ...(input.value !== undefined && baseFields(baseFor(input.value, before, transactions))),
    ...(moved && { sort_order: endOfGroup(accounts, next.kind) }),
  }
  return commit(
    (d) => ({ accounts: patched(d.accounts, id, patch) }),
    // A wallet deleted while this was being saved stays deleted.
    (d) => ({ accounts: d.accounts.map((a) => (a.id === id ? { ...before, archived_at: a.archived_at } : a)) }),
    () => accountService.updateAccount(id, patch),
  ).then((saved) => {
    // JJ-40: a wallet switched out of the chat is forgotten as the pick, so switching it back on does not select it again.
    if (saved && input.showInChat === false) forgetPickedDefault(id)
    return saved
  })
}

/**
 * JJ-82: hides the account (`archived_at`, as wallets do); its rows keep `account_id` / `to_account_id`,
 * so the history still names it and the cash left is unchanged. The default wallet stays.
 * For investments. Not for wallets: their default may have to move; see `archiveWallet`.
 */
export function deleteAccount(id: string) {
  const before = find(useData.getState().accounts, id)
  if (!before || isArchived(before)) return Promise.resolve(false)
  if (before.is_default) {
    showToast('ลบบัญชีหลักไม่ได้')
    return Promise.resolve(false)
  }
  const archived_at = new Date().toISOString()
  return commit(
    (d) => ({ accounts: patched(d.accounts, id, { archived_at }) }),
    (d) => ({ accounts: patched(d.accounts, id, { archived_at: before.archived_at ?? null }) }),
    () => accountService.deleteAccount(id, archived_at),
  )
}

/** Records cash moved into an account, or back out of it. Only a record: no money moves. */
export const recordTransfer = (account: Account, transfer: 'deposit' | 'withdraw', amount: number) =>
  addTransactions([
    {
      id: newId(),
      tx_date: new Date().toISOString(),
      type: 'TRANSFER',
      category: TRANSFER_CATEGORY,
      category_id: null,
      item_title: transferTitle(account, transfer),
      amount,
      payment_method: 'CASH_TRANSFER',
      card_id: null,
      card_name_snapshot: null,
      account_id: account.id,
      is_edited: false,
      metadata: { transfer },
    },
  ])

// Wallets -------------------------------------------------------------------

export interface WalletInput {
  kind: WalletKind
  name: string
  /** Bank or app, e.g. KBank, TrueMoney. */
  institution?: string
  /** Defaults to the first of `ACCOUNT_TYPES[kind]`. */
  type?: string
  /** Balance now. */
  base: number
  /** Default: `WALLET_DEFAULTS[kind]`. */
  color?: number
  showInChat?: boolean
}

/** Adds a wallet at the end of its group (spending or savings); see `walletGroups`. */
export function addWallet(input: WalletInput) {
  const { accounts } = useData.getState()
  const sort_order = endOfGroup(accounts, input.kind)
  const defaults = WALLET_DEFAULTS[input.kind]
  const row = {
    id: newId(),
    kind: input.kind,
    type: input.type ?? ACCOUNT_TYPES[input.kind][0],
    name: input.name.trim(),
    institution: input.institution?.trim() || null,
    base_amount: input.base,
    value_updated_at: null,
    sort_order,
    color: input.color ?? defaults.color,
    show_in_chat: input.showInChat ?? defaults.showInChat,
    is_default: false,
  }
  return commit(
    (d) => ({ accounts: [...d.accounts, { ...row, ...serverFields() }] }),
    (d) => ({ accounts: without(d.accounts, row.id) }),
    () => accountService.addAccount(row),
  )
}

/** Rows a switch pinned, by id, with the wallet each side shows now (null: back to no wallet). */
interface Pins {
  from: Map<string, string | null>
  to: Map<string, string | null>
}
const noPins = (): Pins => ({ from: new Map(), to: new Map() })

/**
 * JJ-38: a change of the default wallet shown but not answered yet. The server runs them in the
 * order they were made (`commit`), so the first one waiting starts from the default the server has.
 */
interface Switch {
  userId: string | undefined
  /** archive_wallet: the wallet deleted. It moves the default only if it is the default then. */
  archive?: string
  /** The wallet that becomes the default. */
  target: string
  /** The default before and after it, as the server will have them; the same if it moves nothing. */
  oldId: string | undefined
  newId: string | undefined
  /**
   * `target`'s show_in_chat before it, put back if it showed it and does not become the default after
   * all. One that moves nothing shows nothing, so it puts nothing back.
   */
  shown: boolean
  /**
   * Rows with no wallet it pinned to `oldId`, as `set_default_wallet` pins them. One that moves
   * nothing keeps the rows it would pin, with no wallet, and the rows still waiting when it runs
   * (JJ-47), so a later replay that has it move the default pins them; the first to move wins.
   */
  pins: Pins
}
let switches: Switch[] = []

/** Shows the switch: pins the old default's rows that name no wallet to it (`pinDefaultRows`), so no balance moves. */
function applySwitch(s: Switch, d: Data): Partial<Data> {
  if (s.newId === s.oldId) {
    // Moves nothing now, but a replay may have it move the default (JJ-47): it keeps the rows it
    // would pin then, still with no wallet, so that replay can pin them.
    if (s.oldId) {
      pinDefaultRows(d.transactions, s.oldId).forEach((t, i) => {
        const was = d.transactions[i]
        if (t.account_id !== was.account_id) s.pins.from.set(t.id, null)
        if (t.to_account_id !== was.to_account_id) s.pins.to.set(t.id, null)
      })
    }
    switches.push(s)
    return {}
  }
  const pinned = s.oldId ? pinDefaultRows(d.transactions, s.oldId) : d.transactions
  pinned.forEach((t, i) => {
    const was = d.transactions[i]
    if (t.account_id !== was.account_id) s.pins.from.set(t.id, t.account_id!)
    if (t.to_account_id !== was.to_account_id) s.pins.to.set(t.id, t.to_account_id!)
  })
  // A switch before it that keeps one of these rows sees it pinned now.
  for (const o of switches) {
    for (const [id, wallet] of s.pins.from) if (o.pins.from.has(id)) o.pins.from.set(id, wallet)
    for (const [id, wallet] of s.pins.to) if (o.pins.to.has(id)) o.pins.to.set(id, wallet)
  }
  switches.push(s)
  const flags = (a: Account): Account =>
    a.id === s.newId ? { ...a, is_default: true, show_in_chat: true } : a.id === s.oldId ? { ...a, is_default: false } : a
  return { accounts: d.accounts.map(flags), transactions: pinned }
}

/**
 * Called once the server has answered `s` and its default is `serverDefault`, when that is not what
 * the store shows: on a failed save, or archive_wallet picking another wallet. Replays the switches
 * still waiting from there the way the server will run them, so the store ends with the server's one
 * default and every row pinned as the server will pin it. `waiting`: rows the store pinned that the
 * server has not; the next switch that moves the default pins them, or none does and they go back to
 * no wallet. A row changed since it was pinned is left alone.
 */
function resettle(s: Switch, serverDefault: string | undefined, waiting: Pins, d: Data, shownId?: string): Partial<Data> {
  const at = switches.indexOf(s)
  if (at < 0) return {}
  const later = switches.slice(at + 1)
  switches = later
  // Each row: the value the store shows, and the wallet it ends with. The server pins a row once,
  // by the first switch that moves the default while it names no wallet, so the first one wins.
  const from = new Map<string, [string | null, string | null]>()
  const to = new Map<string, [string | null, string | null]>()
  const unclaimed = (pins: Pins): Pins => ({
    from: new Map([...pins.from].filter(([id]) => !from.has(id))),
    to: new Map([...pins.to].filter(([id]) => !to.has(id))),
  })
  const merged = (a: Pins, b: Pins): Pins => ({ from: new Map([...a.from, ...b.from]), to: new Map([...a.to, ...b.to]) })
  const claim = (pins: Pins, wallet: string | null): Pins => {
    for (const [id, was] of pins.from) from.set(id, [was, wallet])
    for (const [id, was] of pins.to) to.set(id, [was, wallet])
    return { from: new Map([...pins.from.keys()].map((id) => [id, wallet])), to: new Map([...pins.to.keys()].map((id) => [id, wallet])) }
  }
  // The switches whose wallet the store shows in the chat now, before the replay.
  const showing = new Set([s, ...later].filter((o) => o.newId !== o.oldId))
  let current = serverDefault
  let pending = unclaimed(waiting)
  const held: Switch[] = []
  for (const o of later) {
    pending = merged(pending, unclaimed(o.pins))
    const moves = o.archive ? o.archive === current : o.target !== current
    if (moves) {
      // From no default there is nothing to pin: the rows go back to no wallet.
      const pinned = claim(pending, current ?? null)
      o.pins = current ? pinned : noPins()
      pending = noPins()
    } else {
      o.pins = pending
      held.push(o)
    }
    o.oldId = current
    if (moves) current = o.target
    o.newId = current
  }
  claim(pending, null)
  // A switch that moves nothing keeps its rows with the wallet they end with, here or at a later switch.
  for (const o of held) {
    o.pins = {
      from: new Map([...o.pins.from.keys()].map((id) => [id, from.get(id)![1]])),
      to: new Map([...o.pins.to.keys()].map((id) => [id, to.get(id)![1]])),
    }
  }
  // show_in_chat (JJ-47). Each switch keeps its wallet's value from before it, as the server will
  // have it: the value from before the first of them for that wallet, or true once one of them
  // moves the default there (set_default_wallet shows it). A wallet that becomes the default in the
  // replay is shown; one shown by a switch that no longer moves it gets its value back. A wallet no
  // switch has shown keeps whatever the store has, e.g. after a delete that moved nothing.
  const before = new Map<string, boolean>()
  if (shownId) before.set(shownId, true)
  const shown = new Map<string, boolean>()
  for (const o of [s, ...later]) {
    if (before.has(o.target)) o.shown = before.get(o.target)!
    else before.set(o.target, o.shown)
    const moves = o !== s && o.newId !== o.oldId
    if (moves) before.set(o.target, true)
    if (moves || showing.has(o)) shown.set(o.target, true)
  }
  for (const id of shown.keys()) shown.set(id, before.get(id)!)
  if (shownId) shown.set(shownId, true)
  const pinnedTo = <V extends string | null | undefined>(map: Map<string, [string | null, string | null]>, id: string, value: V) => {
    const p = map.get(id)
    return p && p[0] === value ? p[1] : value
  }
  return {
    accounts: d.accounts.map((a) => {
      const is_default = a.id === current
      const show = shown.get(a.id)
      return a.is_default === is_default && (show === undefined || a.show_in_chat === show)
        ? a
        : { ...a, is_default, ...(show !== undefined && { show_in_chat: show }) }
    }),
    transactions: d.transactions.map((t) => {
      const account_id = pinnedTo(from, t.id, t.account_id)
      const to_account_id = pinnedTo(to, t.id, t.to_account_id)
      return account_id === t.account_id && to_account_id === t.to_account_id ? t : { ...t, account_id, to_account_id }
    }),
  }
}

/** The switch is saved as planned: nothing left to take back. */
function settled(s: Switch) {
  const at = switches.indexOf(s)
  if (at >= 0) switches = switches.slice(at + 1)
}

/** The user who made the switch has signed out (JJ-47): the store holds another user's data now. */
const userChanged = (s: Switch) => useData.getState().user?.id !== s.userId

/**
 * Saves the switch. When the user changes before the save fails, `commit` takes nothing back: that
 * user's switches waiting are dropped, and the new user's are kept.
 */
async function saveSwitch<T>(s: Switch, save: () => Promise<T>) {
  try {
    return await save()
  } catch (err) {
    if (userChanged(s)) switches = switches.filter((o) => o.userId !== s.userId)
    throw err
  }
}

/** The chat keeps null for the default wallet, so a wallet picked that becomes the default is forgotten. */
function forgetPickedDefault(id: string) {
  if (useUi.getState().chatWalletId === id) useUi.setState({ chatWalletId: null })
  if (loadPickedWallet() === id) savePickedWallet(null)
}

/**
 * JJ-38: makes the wallet the default ("บัญชีหลัก"), keeping every balance and the total as they
 * were, and shows it in "จ่ายจาก". The one way to change the default; see `set_default_wallet`.
 */
export function setDefaultWallet(id: string) {
  const { accounts, user } = useData.getState()
  const wallet = findWallet(accounts, id)
  if (!wallet) {
    showToast(find(accounts, id) ? 'ตั้งเป็นบัญชีหลักไม่ได้' : 'ไม่พบกระเป๋านี้ อาจถูกลบไปแล้ว')
    return Promise.resolve(false)
  }
  if (wallet.is_default) return Promise.resolve(true)
  const old = accounts.find((a) => a.is_default)
  const s: Switch = { userId: user?.id, target: id, oldId: old?.id, newId: id, shown: wallet.show_in_chat, pins: noPins() }
  return commit(
    (d) => applySwitch(s, d),
    (d) => resettle(s, s.oldId, s.pins, d),
    async () => {
      await saveSwitch(s, () => accountService.setDefaultWallet(id))
      settled(s)
    },
  ).then((saved) => {
    if (saved) forgetPickedDefault(id)
    return saved
  })
}

/**
 * Deletes a wallet by hiding it. Nothing recorded in it is touched, so every other balance, the
 * monthly summary and its name in the history stay as they are. The default wallet first moves to
 * `nextDefaultWallet` (JJ-38), its rows that name no wallet pinned to it, all in one save.
 * Every delete goes through archive_wallet (JJ-47): a switch still waiting may make this wallet the
 * default there after all, so the server decides and the store follows the default it returns.
 */
export function archiveWallet(id: string) {
  const { accounts, user } = useData.getState()
  const wallet = findWallet(accounts, id)
  if (!wallet) return Promise.resolve(false)
  // Checked here too, not only by the disabled button: another tab may have deleted the others.
  if (isLastWallet(accounts, id)) {
    showToast('ต้องมีอย่างน้อยหนึ่งบัญชี')
    return Promise.resolve(false)
  }
  const archived_at = new Date().toISOString()
  const old = accounts.find((a) => a.is_default)
  const next = nextDefaultWallet(accounts, id)!
  const newId = wallet.is_default ? next.id : old?.id
  const s: Switch = { userId: user?.id, archive: id, target: next.id, oldId: old?.id, newId, shown: next.show_in_chat, pins: noPins() }
  let newDefault: string | undefined
  let stale = false
  const saving = commit(
    (d) => {
      const switched = applySwitch(s, d)
      return { ...switched, accounts: patched(switched.accounts ?? d.accounts, id, { archived_at }) }
    },
    (d) => {
      const back = { ...d, accounts: patched(d.accounts, id, { archived_at: null }) }
      return { accounts: back.accounts, ...resettle(s, s.oldId, s.pins, back) }
    },
    async () => {
      const moved = await saveSwitch(s, () => accountService.archiveWallet(id, archived_at))
      // Signed out meanwhile: the store holds the next user's wallets, which this must not touch.
      if (userChanged(s)) return settled(s)
      // JJ-48: no new default although the store moved it: the wallet was gone already (P0002),
      // deleted on another device, which moved the default and pinned the rows itself, maybe to
      // another wallet than the one shown. The store takes the server's wallets and rows instead.
      if (moved === null && s.newId !== s.oldId) {
        stale = true
        return settled(s)
      }
      newDefault = moved ?? (s.newId !== s.oldId ? s.newId : undefined)
      // The server picks the next default itself: follow it if it picked another wallet, e.g. one
      // whose delete failed after this was shown. Rows stay pinned to the old default, as there.
      if (!moved || moved === s.newId) return settled(s)
      useData.setState((d) => resettle(s, moved, noPins(), d, moved))
    },
  )
  return saving.then(async (saved) => {
    if (saved && stale) newDefault = await reloadWallets(s.userId)
    if (saved && newDefault) forgetPickedDefault(newDefault)
    return saved
  })
}

/**
 * JJ-48: the store's default and pins are a guess the server did not follow. Once every save waiting
 * has answered, loads the wallets and rows from the server in their place; tried again if something
 * changed meanwhile, kept as shown when offline or signed out. Returns the server's default.
 */
async function reloadWallets(userId: string | undefined) {
  for (let tries = 0; tries < 3; tries++) {
    while (pending) await lastSave
    const before = version
    try {
      const [accounts, transactions] = await Promise.all([accountService.listAccounts(), transactionService.listTransactions()])
      if (useData.getState().user?.id !== userId) return undefined
      if (before !== version || pending) continue
      useData.setState({ accounts, transactions })
      return accounts.find((a) => a.is_default)?.id
    } catch {
      return undefined
    }
  }
  return undefined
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


const walletRow = (walletId: string, amount: number, title: string, ref: CategoryRef, type: 'INCOME' | 'EXPENSE'): NewTransaction => ({
  id: newId(),
  tx_date: new Date().toISOString(),
  type,
  ...ref,
  category_id: ref.category_id ?? null,
  item_title: title.trim(),
  amount,
  payment_method: 'CASH_TRANSFER',
  card_id: null,
  card_name_snapshot: null,
  account_id: walletId,
  is_edited: false,
  metadata: {},
})

/** Money into the wallet today, as income. */
export const recordWalletIncome = (walletId: string, amount: number, title: string) =>
  addTransactions([walletRow(walletId, amount, title, { category: INCOME_CATEGORY, category_id: null }, 'INCOME')])

/** Money out of the wallet today, as an expense. Check it first with `checkSpend`. */
export const recordWalletExpense = (walletId: string, amount: number, title: string, category: CategoryRef) =>
  addTransactions([walletRow(walletId, amount, title, category, 'EXPENSE')])

/** Money moved from one wallet to another today: neither income nor an expense. Check it first with `checkSpend`. */
export function recordWalletTransfer(fromId: string, toId: string, amount: number) {
  const { accounts } = useData.getState()
  const from = findWallet(accounts, fromId)
  const to = findWallet(accounts, toId)
  if (!from || !to || fromId === toId) return Promise.resolve(false)
  return addTransactions([
    {
      id: newId(),
      tx_date: new Date().toISOString(),
      type: 'TRANSFER',
      category: TRANSFER_CATEGORY,
      category_id: null,
      item_title: walletTransferTitle(from, to),
      amount,
      payment_method: 'CASH_TRANSFER',
      card_id: null,
      card_name_snapshot: null,
      account_id: fromId,
      to_account_id: toId,
      is_edited: false,
      metadata: { transfer: 'wallet' },
    },
  ])
}

// Loans ---------------------------------------------------------------------

export interface LoanInput {
  type: LoanType
  name: string
  lender: string
  /** Principal owed now. */
  balance: number
  monthly: number
  day: number
  rate: number | null
  total: number | null
  /** Periods paid so far. */
  paid: number
}

const loanFields = (input: LoanInput, base: { base_balance: number; paid_months: number }) => ({
  type: input.type,
  name: input.name.trim(),
  lender: input.lender.trim() || null,
  ...base,
  monthly_amount: input.monthly,
  due_day: input.day,
  interest_rate: input.rate,
  total_months: input.total,
})

export function addLoan(input: LoanInput) {
  const sort_order = Math.max(0, ...useData.getState().loans.map((l) => l.sort_order)) + 1
  const row = { id: newId(), ...loanFields(input, loanBaseFor(input.balance, input.paid, null, [])), sort_order }
  return commit(
    (d) => ({ loans: [...d.loans, { ...row, ...serverFields() }] }),
    (d) => ({ loans: without(d.loans, row.id) }),
    () => loanService.addLoan(row),
  )
}

/** Typing in a new balance or number of periods paid keeps the payments recorded in the app. */
export function updateLoan(id: string, input: LoanInput) {
  const { loans, transactions } = useData.getState()
  const before = find(loans, id)
  if (!before) return Promise.resolve(false)
  const patch = loanFields(input, loanBaseFor(input.balance, input.paid, before, transactions))
  return commit(
    (d) => ({ loans: patched(d.loans, id, patch) }),
    (d) => ({ loans: patched(d.loans, id, before) }),
    () => loanService.updateLoan(id, patch),
  )
}

/** Its payments stay in the history as expenses. */
export function deleteLoan(id: string) {
  const before = find(useData.getState().loans, id)
  if (!before) return Promise.resolve(false)
  return commit(
    (d) => ({ loans: without(d.loans, id) }),
    (d) => ({ loans: [...d.loans, before] }),
    () => loanService.deleteLoan(id),
  )
}

/**
 * Records a loan payment of `amount` from the wallet `walletId` (null: the default wallet).
 * `extra`: an extra payment (โปะ, JJ-142), which is not a period and goes to principal in full.
 */
export const payLoan = (loan: Pick<LoanView, 'id' | 'name'>, amount: number, walletId: string | null, extra = false) =>
  addTransactions([
    {
      id: newId(),
      tx_date: new Date().toISOString(),
      type: 'EXPENSE',
      category: LOAN_CATEGORY,
      category_id: null,
      item_title: extra ? loanExtraTitle(loan) : loanPaymentTitle(loan),
      amount,
      ...methodFields(null),
      account_id: walletId,
      is_edited: false,
      metadata: extra ? { loan_id: loan.id, loan_extra: true } : { loan_id: loan.id },
    },
  ])

// Profile -------------------------------------------------------------------

export function changeStrategy(payoff_strategy: PayoffStrategy) {
  const profile = useData.getState().profile
  if (!profile || profile.payoff_strategy === payoff_strategy) return
  void commit(
    (d) => ({ profile: d.profile && { ...d.profile, payoff_strategy } }),
    () => ({ profile }),
    () => setPayoffStrategy(profile.id, payoff_strategy),
  )
}

/** Saves the name the app calls the user. False when it was not saved. */
export function saveDisplayName(name: string) {
  const profile = useData.getState().profile
  const display_name = cleanName(name)
  if (!profile || !display_name) return Promise.resolve(false)
  return commit(
    (d) => ({ profile: d.profile && { ...d.profile, display_name } }),
    (d) => ({ profile: d.profile && { ...d.profile, display_name: profile.display_name } }),
    () => setDisplayName(profile.id, display_name),
    true,
  )
}

/** Saves the answer to the AI consent screen. */
export function answerAiConsent(yes: boolean) {
  const profile = useData.getState().profile
  if (!profile) return Promise.resolve(false)
  const { ai_consent, ai_consent_at, ai_consent_version } = profile
  const answer = { ai_consent: yes, ai_consent_at: new Date().toISOString(), ai_consent_version: CONSENT_VERSION }
  return commit(
    (d) => ({ profile: d.profile && { ...d.profile, ...answer } }),
    (d) => ({ profile: d.profile && { ...d.profile, ai_consent, ai_consent_at, ai_consent_version } }),
    () => setAiConsent(profile.id, answer),
  )
}

// Categories ----------------------------------------------------------------

export function addCategory(item: Omit<NewCategory, 'id'>) {
  const row = { id: newId(), ...item }
  void commit(
    (d) => ({ categories: [...d.categories, { ...row, ...serverFields() }] }),
    (d) => ({ categories: without(d.categories, row.id) }),
    () => categoryService.addCategory(row),
  )
  return row.id
}

export function updateCategory(id: string, patch: Partial<CustomCategory>) {
  const before = find(useData.getState().categories, id)
  if (!before) return Promise.resolve(false)
  return commit(
    (d) => ({ categories: patched(d.categories, id, patch) }),
    (d) => ({ categories: patched(d.categories, id, before) }),
    () => categoryService.updateCategory(id, patch),
  )
}

/** Its transactions and recurring items go back to 'อื่นๆ' or 'รายรับ', which they already hold in `category`. */
export function deleteCategory(id: string) {
  const { categories, transactions, subscriptions } = useData.getState()
  const before = find(categories, id)
  if (!before) return Promise.resolve(false)
  const txIds = new Set(transactions.filter((t) => t.category_id === id).map((t) => t.id))
  const subIds = new Set(subscriptions.filter((s) => s.category_id === id).map((s) => s.id))
  const set = <T extends { id: string; category_id: string | null }>(list: T[], ids: Set<string>, to: string | null) =>
    list.map((x) => (ids.has(x.id) ? { ...x, category_id: to } : x))
  return commit(
    (d) => ({ categories: without(d.categories, id), transactions: set(d.transactions, txIds, null), subscriptions: set(d.subscriptions, subIds, null) }),
    (d) => ({ categories: [...d.categories, before], transactions: set(d.transactions, txIds, id), subscriptions: set(d.subscriptions, subIds, id) }),
    () => categoryService.deleteCategory(id),
  )
}

// Derived -------------------------------------------------------------------

/** Recurring income (or the profile's monthly income) still to come this month. */
export function useIncomeToCome() {
  const { subscriptions, transactions, profile } = useData()
  const today = useUi((s) => s.today)
  return useMemo(
    () => incomeToCome(subscriptions, profile?.monthly_income ?? 0, monthIncome(transactions, today), today),
    [subscriptions, transactions, profile, today],
  )
}

// Goals (JJ-83) -------------------------------------------------------------

/** What the goal screens fill in; the rest is set here. */
export type GoalInput = Omit<NewGoal, 'id' | 'status' | 'completed_at'>

/** The user's active goal of that kind, if any. */
export const activeGoal = (goals: Goal[], kind: GoalKind) => goals.find((g) => g.kind === kind && g.status === 'active')

function setGoal(id: string, patch: Partial<Goal>) {
  const before = find(useData.getState().goals, id)
  if (!before) return Promise.resolve(false)
  const full = { ...patch, updated_at: new Date().toISOString() }
  return commit(
    (d) => ({ goals: patched(d.goals, id, full) }),
    (d) => ({ goals: patched(d.goals, id, before) }),
    // updated_at is set by the database.
    () => goalService.updateGoal(id, patch),
  )
}

/** Starts a goal. An active goal of the same kind is ended first, as the database allows only one. */
export async function createGoal(input: GoalInput) {
  const old = activeGoal(useData.getState().goals, input.kind)
  if (old && !(await endGoal(old.id))) return false
  const row: NewGoal = { ...input, id: newId(), status: 'active', completed_at: null }
  const now = new Date().toISOString()
  const saved = await commit(
    (d) => ({ goals: [...d.goals, { ...row, ...serverFields(), updated_at: now }] }),
    (d) => ({ goals: without(d.goals, row.id) }),
    () => goalService.addGoal(row),
  )
  // The new goal did not save: the old one comes back rather than leaving none.
  if (!saved && old) await setGoal(old.id, { status: 'active' })
  return saved
}

/** Changes what the user set, e.g. the target month. */
export const updateGoal = (id: string, patch: Partial<Pick<Goal, 'name' | 'target_amount' | 'target_month' | 'account_id' | 'start_date' | 'start_amount' | 'monthly_amount'>>) =>
  setGoal(id, patch)

/** The user stopped the goal ("เลิกเป้านี้"). */
export const endGoal = (id: string) => setGoal(id, { status: 'ended' })

/** The goal was reached and the user tapped "เสร็จ". */
export const completeGoal = (id: string) => setGoal(id, { status: 'done', completed_at: new Date().toISOString() })

/** Every loan with its balance and this month's payment worked out from the latest data. */
export function useLoanViews(): LoanView[] {
  const { loans, transactions } = useData()
  const today = useUi((s) => s.today)
  return useMemo(() => loans.map((l) => loanView(l, transactions, today)), [loans, transactions, today])
}

/** Every card with its balance, bill and installments worked out from the latest data. */
export function useCardViews(): CardView[] {
  const { cards, installments, subscriptions, transactions } = useData()
  const today = useUi((s) => s.today)
  return useMemo(
    () => cards.map((c) => cardView(c, installments, subscriptions, transactions, today)),
    [cards, installments, subscriptions, transactions, today],
  )
}

/** Every card's real billing cycle (latest bill, paid, spending this cycle), worked out once for all screens. */
export function useCycleViews(): CycleView[] {
  const cards = useCardViews()
  const transactions = useData((s) => s.transactions)
  const today = useUi((s) => s.today)
  return useMemo(() => cards.map((c) => cycleView(c, transactions, today)), [cards, transactions, today])
}
