import { DEFAULT_RATE, interestTypeOf, rateAt } from '../../lib/calculators'
import type { Installment, InterestType, RateTier } from '../../types/database'

export const INTEREST_TYPES: { id: InterestType; label: string }[] = [
  { id: 'zero', label: '0%' },
  { id: 'flat', label: 'ดอกคงที่' },
  { id: 'reducing', label: 'ลดต้นลดดอก' },
  { id: 'manual', label: 'ระบุงวดเอง' },
]

/** A rate range being typed: from period `from`; an empty `rate` means the default rate. */
export interface TierDraft {
  from: number
  rate: string
}

export const rateOnly = (text: string) => text.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1').slice(0, 6)

/** The rate typed, or the default when empty; NaN when not a number. */
export const tierRate = (rate: string, type: 'flat' | 'reducing') => (rate.trim() === '' ? DEFAULT_RATE[type] : Number(rate))

/** "0.74% ต่อเดือน" / "เดือน 1–3 12% · เดือน 4–10 16% ต่อปี" for the detail sheet. */
export function interestLabel(inst: Pick<Installment, 'interest_type' | 'interest_rates' | 'total_months'>) {
  const type = interestTypeOf(inst)
  if (type === 'zero') return 'ผ่อน 0%'
  if (type === 'manual') return 'ระบุยอดต่องวดเอง'
  if (type === 'flat') return `ดอกคงที่ ${rateAt(inst.interest_rates, 1, DEFAULT_RATE.flat)}% ต่อเดือน`
  const tiers = [...(inst.interest_rates ?? [])].sort((a, b) => a.from - b.from)
  if (tiers.length <= 1) return `ลดต้นลดดอก ${rateAt(tiers, 1, DEFAULT_RATE.reducing)}% ต่อปี`
  return `ลดต้นลดดอก ${tiers.map((t, i) => `เดือน ${t.from}–${(tiers[i + 1]?.from ?? inst.total_months + 1) - 1} ${t.rate}%`).join(' · ')} ต่อปี`
}

/** Drafts to stored tiers; empty rates become the default. */
export const tiersToSave = (tiers: TierDraft[]): RateTier[] => tiers.map((t) => ({ from: t.from, rate: tierRate(t.rate, 'reducing') }))
