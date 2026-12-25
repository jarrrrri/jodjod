import { initialForBill, latestStatementDate } from '../../lib/billingCycle'
import { dateInput } from '../../lib/format'
import * as accountService from '../../services/accountService'
import * as cardService from '../../services/cardService'
import { type CreditCard, type NewCard } from '../../types/database'
import { useUi } from '../ui'
import { type Data, useData, refresh, commit, without, patched, find, serverFields, newId } from './core'

// Cards ---------------------------------------------------------------------

/** The card's old value of every field of `patch`, also of ones it did not have yet (undefined). */
export const undo = (before: CreditCard, patch: Partial<CreditCard>): Partial<CreditCard> =>
  Object.fromEntries((Object.keys(patch) as (keyof CreditCard)[]).map((k) => [k, before[k]]))

export function updateCard(id: string, patch: Partial<CreditCard>) {
  const before = find(useData.getState().cards, id)
  if (!before) return Promise.resolve(false)
  return commit(
    (d) => ({ cards: patched(d.cards, id, patch) }),
    // Every field of the patch goes back, also ones the card did not have yet (JJ-141).
    (d) => ({ cards: patched(d.cards, id, undo(before, patch)) }),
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

/**
 * JJ-152: saves the "อัปเดตยอดจากแอปธนาคาร" sheet in one action. `limit` goes on every card of the
 * pool (JJ-150); `usedAnchor` (dated now) and `bill` only on this card. null: keep the stored value.
 */
export async function saveBankUpdate(id: string, change: { limit: number | null; usedAnchor: number | null; bill: { total: number; minimum: number | null } | null }, isNew = false) {
  const { cards, installments, transactions } = useData.getState()
  const { today } = useUi.getState()
  const card = find(cards, id)
  if (!card) return false
  const patch: Partial<CreditCard> = {}
  if (change.bill) {
    const initial = initialForBill(card, change.bill.total, installments, transactions, today)
    if (initial == null) return false
    if (initial !== card.initial_balance) patch.initial_balance = initial
    Object.assign(patch, { bill_date: dateInput(latestStatementDate(card, today)), bill_total: change.bill.total, bill_minimum: change.bill.minimum, bill_source: 'user' })
  }
  if (change.usedAnchor !== null) Object.assign(patch, { used_anchor: change.usedAnchor, used_anchor_at: new Date().toISOString() })
  // A card just added has nothing logged yet: with no bill typed its debt is the typed "used", as the
  // old card form did, so the debt tab and the payoff plan count it.
  if (isNew && !change.bill && change.usedAnchor !== null) patch.initial_balance = change.usedAnchor
  const pool = cards.filter((c) => c.id === id || (!!card.limit_group && c.limit_group === card.limit_group))
  const patches = new Map<string, Partial<CreditCard>>()
  for (const c of pool) {
    const p: Partial<CreditCard> = c.id === id ? { ...patch } : {}
    if (change.limit !== null && c.credit_limit !== change.limit) p.credit_limit = change.limit
    if (Object.keys(p).length) patches.set(c.id, p)
  }
  if (!patches.size) return true
  const befores = pool.filter((c) => patches.has(c.id))
  return commit(
    (d) => ({ cards: d.cards.map((c) => (patches.has(c.id) ? { ...c, ...patches.get(c.id) } : c)) }),
    (d) => ({ cards: befores.reduce((list, c) => patched(list, c.id, undo(c, patches.get(c.id)!)), d.cards) }),
    async () => {
      await Promise.all([...patches].map(([cardId, p]) => cardService.updateCard(cardId, p)))
    },
  )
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
    // Every field of the patch goes back, also ones the card did not have yet (JJ-151).
    (d) => ({ cards: oldOthers.reduce((list, c) => patched(list, c.id, c), before ? patched(d.cards, cardId, { ...before, ...undo(before, patch) }) : without(d.cards, cardId)) }),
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

