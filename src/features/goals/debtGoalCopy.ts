import { round2 } from '../../lib/calculators'
import type { debtProgress } from '../../lib/goals'

export type DebtProgress = ReturnType<typeof debtProgress>

/** Copy on G3 never blames; amber for "behind", never red (JJ-85). Tests check the page against this list. */
export const BLAME_WORDS = ['ล้มเหลว', 'แย่', 'ผิดนัด', 'ไม่ผ่าน', 'ทำไม่ได้', 'ช้าเกินไป', 'ขี้เกียจ', 'น่าผิดหวัง']

/** New card spending since the start: what was paid but did not lower the debt. */
export const newSpending = (p: Pick<DebtProgress, 'paidSince' | 'base' | 'current'>) => round2(Math.max(0, p.paidSince - (p.base - p.current)))
