import type { CycleView } from '../../lib/billingCycle'
import { round2 } from '../../lib/calculators'
import { baht } from '../../lib/format'

/**
 * JJ-63: the most a card bill payment may be, what is left of the latest bill plus "ยอดรูดรอบนี้".
 * The part above `due` is an overpayment that comes off the next bill.
 */
export const payMax = (v: Pick<CycleView, 'due' | 'cycleSpend'>) => round2(v.due + v.cycleSpend)

export interface PayNote {
  text: string
  tone: 'rose' | 'amber' | 'neutral'
}

/** The note under the PaySheet amounts for `amount`, or null when there is nothing to say. */
export function payNote(amount: number, o: { due: number; max: number; minimum: number; custom: boolean; interestRate: number }): PayNote | null {
  const { due, max, minimum } = o
  const a = round2(amount)
  if (a > max) return { text: `ยอดที่ระบุเกินยอดที่จ่ายได้ (${baht(max)})`, tone: 'rose' }
  // No bill to pay: a payment ahead has no minimum, interest or late fee (AC-5).
  if (due <= 0 || a <= 0) return null
  if (a > due) return { text: `จ่ายล่วงหน้า ${baht(round2(a - due))} จะหักจากบิลรอบหน้า`, tone: 'neutral' }
  if (o.custom && a < minimum) return { text: `ต่ำกว่ายอดขั้นต่ำ ${baht(minimum)} อาจมีค่าปรับและดอกเบี้ยผิดนัดชำระ`, tone: 'amber' }
  if (a < due) return { text: `ส่วนที่เหลือ ${baht(round2(due - a))} อาจถูกคิดดอกเบี้ย ${o.interestRate}% ต่อปี`, tone: 'amber' }
  return null
}
