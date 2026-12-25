import { sameCut, type CycleView } from './billingCycle'
import { round2, usedHoldsFuture, type CardView, type LimitPool } from './calculators'
import { dateInput, toNumber } from './format'

/** JJ-152: what the "อัปเดตยอดจากแอปธนาคาร" sheet holds, as typed. */
export interface BankForm {
  limit: string
  used: string
  /** The bank's "used" figure holds every installment period left (most banks; not TTB, JJ-141). */
  holdsFuture: boolean
  bill: string
  minimum: string
}

/** The sheet's first values: the pool's limit (JJ-150), this card's own used, the latest bill. */
export function bankFormStart(card: CardView, cycle: CycleView, pool: LimitPool | undefined): BankForm {
  const holdsFuture = usedHoldsFuture(card.bank_name)
  const storedMinimum = card.bill_minimum != null && !!card.bill_date && sameCut(card.bill_date, dateInput(cycle.statementDate))
  return {
    limit: String(pool?.limit ?? card.credit_limit),
    used: String(round2(Math.max(0, card.usedNormal) + (holdsFuture ? card.instRemain : 0))),
    holdsFuture,
    bill: cycle.state === 'noBill' ? '' : String(cycle.bill),
    minimum: storedMinimum ? String(card.bill_minimum) : '',
  }
}

export interface BankUpdate {
  /** Missing or wrong fields, '' when the form can be saved. */
  error: string
  /** Limit to store on every card of the pool; null: keep. */
  limit: number | null
  /** New `used_anchor` (normal part of used); null: keep. */
  usedAnchor: number | null
  /** The bill to store; null: keep. */
  bill: { total: number; minimum: number | null } | null
  /** This card's "used" once saved: what the card box will show. */
  ownUsed: number
  /** Unpaid bill once saved. */
  unpaid: number
  /** What is left of `ownUsed` after the unpaid bill and installments; negative on a conflict. */
  spending: number
  /** JJ-151 `usedConflict` as it will be after saving: a warning only. */
  conflict: boolean
}

/**
 * JJ-152: what saving the sheet writes, and the figures the card will show after it. The sheet's
 * preview and the save both use this, so they cannot disagree (JJ-150 TTB trap). A field left empty
 * or unchanged keeps its stored value.
 */
export function bankUpdate(card: CardView, cycle: CycleView, start: BankForm, form: BankForm): BankUpdate {
  const instInUsed = form.holdsFuture ? card.instRemain : 0
  const typedUsed = toNumber(form.used)
  const normal = round2(typedUsed - instInUsed)
  const usedTyped = form.used.trim() !== '' && (form.used.trim() !== start.used.trim() || form.holdsFuture !== start.holdsFuture)
  const billTyped = form.bill.trim() !== '' && (form.bill.trim() !== start.bill.trim() || form.minimum.trim() !== start.minimum.trim())
  const total = toNumber(form.bill)
  const minimum = form.minimum.trim() ? toNumber(form.minimum) : null
  const limit = form.limit.trim() ? toNumber(form.limit) : null

  const error =
    limit !== null && !(limit > 0) ? 'วงเงินต้องมากกว่า 0'
    : form.used.trim() && !(typedUsed >= 0) ? 'กรุณากรอกยอดใช้ไปเป็นตัวเลข'
    : usedTyped && normal < 0 ? 'ยอดใช้ไปน้อยกว่ายอดผ่อนที่รวมอยู่'
    : form.bill.trim() && !(total >= 0) ? 'กรุณากรอกยอดบิลเป็นตัวเลข'
    : minimum !== null && !form.bill.trim() ? 'กรุณากรอกยอดบิล'
    : minimum !== null && !(minimum >= 0 && minimum <= total) ? 'ยอดขั้นต่ำต้องไม่เกินยอดบิล'
    : ''

  // A card never updated keeps its computed "used" as the anchor when only the bill changes, so a
  // bill edit never moves "ใช้ไป" ("แก้บิลแล้วยอดใช้ไปไม่เปลี่ยนตาม").
  const usedAnchor = usedTyped ? normal : billTyped && !card.usedAnchored ? round2(card.usedNormal) : null
  const usedNormal = usedAnchor ?? card.usedNormal
  const ownUsed = round2(Math.max(0, usedNormal) + card.instRemain)
  const unpaid = billTyped ? Math.max(0, round2(total - cycle.paid)) : cycle.due
  return {
    error,
    limit,
    usedAnchor,
    bill: billTyped ? { total, minimum } : null,
    ownUsed,
    unpaid,
    spending: round2(ownUsed - unpaid - card.instRemain),
    conflict: (usedAnchor !== null || card.usedAnchored) && round2(usedNormal) < unpaid,
  }
}
