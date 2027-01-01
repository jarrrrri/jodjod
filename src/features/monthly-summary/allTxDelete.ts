import { pickedTotals, pickedTotalsText, reopensDebt } from '../../lib/allTransactions'
import { baht } from '../../lib/format'
import { deleteTransactions } from '../../store/data'
import { openSheet, showToast } from '../../store/ui'
import type { Transaction } from '../../types/database'

export const REOPEN_WARNING = 'ยอดบิลหรือค่างวดที่เลือกจะกลับไปเป็นยอดที่ต้องชำระ'
export const RECALC_NOTE = 'ยอดสรุป ยอดบัตร และยอดบัญชีจะคำนวณใหม่ ลบแล้วกู้คืนไม่ได้'

/** Body of the bulk delete dialog (JJ-171): totals, the bill / loan line when needed, then the closing sentence; one per line. */
export function bulkDeleteBody(rows: Transaction[]) {
  const lines = [pickedTotalsText(pickedTotals(rows), baht)]
  if (reopensDebt(rows)) lines.push(REOPEN_WARNING)
  lines.push(RECALC_NOTE)
  return lines.filter(Boolean).join('\n')
}

/**
 * Deletes every id in one call (all or none). `onDone` runs only once the save succeeded; on failure the store
 * puts the rows back and shows its own toast, and the caller's ticks and select mode stay as they are.
 */
export async function bulkDelete(ids: string[], onDone: () => void) {
  if (!(await deleteTransactions(ids))) return false
  onDone()
  showToast(`ลบ ${ids.length} รายการแล้ว`)
  return true
}

/** Opens the confirm dialog for the ticked rows; "ลบเลย" runs `bulkDelete`. */
export function confirmBulkDelete(rows: Transaction[], onDone: () => void) {
  const ids = rows.map((t) => t.id)
  openSheet({ kind: 'confirm', title: `ลบ ${ids.length} รายการ?`, body: bulkDeleteBody(rows), yes: 'ลบเลย', onYes: () => void bulkDelete(ids, onDone) })
}
