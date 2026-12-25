import { switchDirection } from '../../lib/direction'
import type { ParsedItem } from '../../lib/multiParser'
import * as transactionService from '../../services/transactionService'
import { INCOME_CATEGORY, type NewTransaction, type Transaction, type TxMetadata } from '../../types/database'
import { useData, refresh, commit, patched, find, serverFields, newId } from './core'

// Transactions --------------------------------------------------------------

export function addTransactions(items: NewTransaction[]) {
  const rows = items.map((i) => ({ ...i, ...serverFields() }))
  const ids = new Set(items.map((i) => i.id))
  return commit(
    (d) => ({ transactions: [...d.transactions, ...rows] }),
    (d) => ({ transactions: d.transactions.filter((t) => !ids.has(t.id)) }),
    () => transactionService.addTransactions(items),
  )
}

export function methodFields(cardId: string | null) {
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
 * Its stored split, if an old row has one, stays as it is: paying never moves installment periods (JJ-117).
 * `walletId`: the wallet a bill payment now comes from; left out, it stays as it was.
 */
export function editPayment(id: string, input: { title: string; amount: number; date: Date; walletId?: string | null }) {
  return updateTx(id, {
    item_title: input.title,
    amount: input.amount,
    tx_date: input.date.toISOString(),
    ...(input.walletId !== undefined && { account_id: input.walletId }),
    is_edited: true,
  })
}

export function deleteTransaction(id: string) {
  const before = find(useData.getState().transactions, id)
  return before ? updateTxs([], [before]) : Promise.resolve(false)
}

/** JJ-100: deletes the rows together, all or none. False if nothing was deleted. */
export function deleteTransactions(ids: string[]) {
  const { transactions } = useData.getState()
  const gone = [...new Set(ids)].flatMap((id) => find(transactions, id) ?? [])
  if (!gone.length) return Promise.resolve(false)
  return updateTxs([], gone)
}

