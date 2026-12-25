import { baht } from '../../lib/format'
import { dueCharges, editedBilling, startBilling } from '../../lib/subscriptions'
import * as subscriptionService from '../../services/subscriptionService'
import * as transactionService from '../../services/transactionService'
import { type NewSubscription, type Subscription } from '../../types/database'
import { showToast } from '../ui'
import { useData, commit, without, patched, find, serverFields, newId } from './core'

// Subscriptions -------------------------------------------------------------

/**
 * Records every recurring item whose day has arrived, as an expense or as income. Runs on
 * fresh data only, so a charge the user deleted on another device does not come back.
 */
export async function billSubscriptions() {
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

