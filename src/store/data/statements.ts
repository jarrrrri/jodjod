import type { ImportRow } from '../../lib/statement/match'
import { buildBankRows, walletMatch, type BankRow } from '../../lib/bankStatement/match'
import { startsAtOpening } from '../../lib/bankStatement/review'
import type { BankStatement } from '../../lib/bankStatement/types'
import { cycleView, initialForBill, sameCut, signedBill } from '../../lib/billingCycle'
import { billedAt, cardView, round2 } from '../../lib/calculators'
import { findWallet } from '../../lib/wallets'
import * as accountService from '../../services/accountService'
import * as cardService from '../../services/cardService'
import * as installmentService from '../../services/installmentService'
import * as transactionService from '../../services/transactionService'
import { PAYMENT_CATEGORY, TRANSFER_CATEGORY, type Account, type CreditCard, type Installment, type NewInstallment, type NewTransaction } from '../../types/database'
import { useUi } from '../ui'
import { useData, commit, patched, find, serverFields, newId } from './core'
import { baseFields } from './accounts'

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
  // The plans as they will be once saved (JJ-117): their billed periods are in `normalSigned`.
  const known = new Set(cards.map((c) => c.id))
  const newInst: NewInstallment[] = (input.installments?.add ?? []).filter((i) => known.has(i.card_id)).map((i) => ({ id: newId(), ...i }))
  const instIds = new Set(newInst.map((i) => i.id))
  const instPatches = new Map((input.installments?.update ?? []).map((u) => [u.id, u.patch]))
  const oldInst = useData.getState().installments.filter((i) => instPatches.has(i.id))
  for (const id of instPatches.keys()) if (!oldInst.some((i) => i.id === id)) instPatches.delete(id)
  const savedPlans = [...useData.getState().installments.map((i) => ({ ...i, ...instPatches.get(i.id) })), ...newInst.map((i) => ({ ...i, ...serverFields() }))]
  const statementDay = new Date(`${input.statementDate}T00:00:00`)
  for (const [id, normal] of input.normals) {
    const card = find(cards, id)
    if (!card) continue
    const { today } = useUi.getState()
    const view = cardView(card, savedPlans, [], useData.getState().transactions, today)
    // Periods billed in the app after the statement date are on later bills, not in its balance.
    const later = round2(view.installments.reduce((n, i) => n + i.monthly_amount * (i.billed - billedAt(i, card.statement_day, statementDay)), 0))
    const after = round2(view.normalSigned + (added.get(id) ?? 0))
    const target = round2(normal + later)
    if (after !== target) patches.set(id, { initial_balance: round2(card.initial_balance + target - after) })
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
  // A file older than the bill stored on the card: what it adds is in that bill already, so the bill stays (JJ-141).
  for (const id of input.normals.keys()) {
    const card = find(cards, id)
    if (!card?.bill_date || card.bill_date <= input.statementDate || sameCut(card.bill_date, input.statementDate)) continue
    const { installments, transactions } = useData.getState()
    const { today } = useUi.getState()
    const bill = signedBill(cycleView(cardView(card, installments, [], transactions, today), transactions, today))
    const initial = initialForBill(card, bill, savedPlans, [...transactions, ...rows], today, true)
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

  // Bill payments carry no installment split (JJ-117).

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

