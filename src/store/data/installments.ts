import { round2, startAnchor } from '../../lib/calculators'
import * as cardService from '../../services/cardService'
import * as installmentService from '../../services/installmentService'
import { type CreditCard, type Installment, type NewInstallment } from '../../types/database'
import { useUi } from '../ui'
import { useData, commit, without, patched, find, serverFields, newId } from './core'
import { undo } from './cards'

// Installments --------------------------------------------------------------

/**
 * `fromBalance` is the part of the card's balance that was this installment all along, as when the
 * balance was copied from a bank app: it moves out of normal spending so it isn't counted twice.
 * `fromUsed`: the same for a typed "used" amount (JJ-151), which is apart from the balance.
 */
export function addInstallment(item: Omit<NewInstallment, 'id'>, fromBalance = 0, fromUsed = fromBalance) {
  // JJ-117: where in-app billing starts; see `startAnchor`.
  const row = { id: newId(), ...item, paid_as_of: item.paid_as_of ?? startAnchor(item.paid_months, useUi.getState().today) }
  const found = fromBalance || fromUsed ? find(useData.getState().cards, item.card_id) : undefined
  const anchored = found?.used_anchor != null && !!found.used_anchor_at && fromUsed > 0
  const patch: Partial<CreditCard> | undefined = found && {
    ...(fromBalance ? { initial_balance: round2(found.initial_balance - fromBalance) } : {}),
    ...(anchored ? { used_anchor: round2(found.used_anchor! - fromUsed) } : {}),
  }
  const card = patch && Object.keys(patch).length ? found : undefined
  return commit(
    (d) => ({
      installments: [...d.installments, { ...row, ...serverFields() }],
      ...(card && patch ? { cards: patched(d.cards, card.id, patch) } : {}),
    }),
    (d) => ({
      installments: without(d.installments, row.id),
      ...(card && patch ? { cards: patched(d.cards, card.id, undo(card, patch)) } : {}),
    }),
    async () => {
      await installmentService.addInstallment(row)
      if (card && patch) await cardService.updateCard(card.id, patch)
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

