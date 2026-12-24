import { Plus, X } from 'lucide-react'
import { DEFAULT_RATE, installmentSchedule } from '../../lib/calculators'
import { baht } from '../../lib/format'
import type { Installment } from '../../types/database'
import { rateOnly, tierFrom, type TierDraft } from './installmentRates'

/** Rate field for a flat plan (% per month). */
export function FlatRate({ rate, onRate }: { rate: string; onRate: (rate: string) => void }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[13px] font-semibold text-slate-700">อัตราดอกเบี้ย (% ต่อเดือน)</span>
      <input
        inputMode="decimal"
        autoComplete="off"
        placeholder={String(DEFAULT_RATE.flat)}
        value={rate}
        onChange={(e) => onRate(rateOnly(e.target.value))}
        className="h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base placeholder:text-slate-400"
      />
      {rate.trim() === '' && <span className="text-xs text-muted">ไม่กรอก ใช้ค่าเริ่มต้น {DEFAULT_RATE.flat}% ต่อเดือน</span>}
    </label>
  )
}

/** Rate ranges of a reducing plan (% per year): each runs from its month to the month before the next one. */
export function ReducingRates({ tiers, months, onTiers }: { tiers: TierDraft[]; months: number; onTiers: (tiers: TierDraft[]) => void }) {
  const last = Math.max(1, months)
  const set = (i: number, patch: Partial<TierDraft>) => onTiers(tiers.map((t, j) => (j === i ? { ...t, ...patch } : t)))
  const lastFrom = tierFrom(tiers[tiers.length - 1], tiers.length - 1)
  const canAdd = lastFrom > 0 && lastFrom < last
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[13px] font-semibold text-slate-700">อัตราดอกเบี้ย (% ต่อปี)</span>
      {tiers.map((t, i) => {
        const from = tierFrom(t, i)
        const next = i + 1 < tiers.length ? tierFrom(tiers[i + 1], i + 1) : last + 1
        const to = next > from ? next - 1 : from
        return (
          <div key={i} className="flex items-center gap-2">
            <span className="flex shrink-0 items-center gap-1 text-sm text-slate-700">
              เดือน
              {i === 0 ? (
                <span className="w-9 text-center font-semibold">1</span>
              ) : (
                <input
                  aria-label={`ช่วงที่ ${i + 1} เริ่มเดือนที่`}
                  inputMode="numeric"
                  value={t.from}
                  onChange={(e) => set(i, { from: e.target.value.replace(/\D/g, '').slice(0, 3) })}
                  className="h-10 w-11 rounded-lg border border-slate-300 bg-white text-center text-base"
                />
              )}
              –<span className="w-7 text-center font-semibold">{from ? to : '–'}</span>
            </span>
            <input
              aria-label={`อัตราช่วงที่ ${i + 1} (% ต่อปี)`}
              inputMode="decimal"
              autoComplete="off"
              placeholder={String(DEFAULT_RATE.reducing)}
              value={t.rate}
              onChange={(e) => set(i, { rate: rateOnly(e.target.value) })}
              className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-base placeholder:text-slate-400"
            />
            <span className="text-sm text-slate-600">%</span>
            {i > 0 ? (
              <button type="button" aria-label={`ลบช่วงที่ ${i + 1}`} onClick={() => onTiers(tiers.filter((_, j) => j !== i))} className="flex size-9 items-center justify-center rounded-lg text-slate-500">
                <X size={16} />
              </button>
            ) : (
              <span className="size-9" />
            )}
          </div>
        )
      })}
      {canAdd && (
        <button
          type="button"
          onClick={() => onTiers([...tiers, { from: String(Math.min(last, lastFrom + 3)), rate: '' }])}
          className="flex h-9 items-center gap-1 self-start rounded-lg px-1 text-[13px] font-semibold text-indigo-700"
        >
          <Plus size={15} /> เพิ่มช่วงอัตรา
        </button>
      )}
      {tiers.some((t) => t.rate.trim() === '') && <span className="text-xs text-muted">ช่องที่ไม่กรอก ใช้ค่าเริ่มต้น {DEFAULT_RATE.reducing}% ต่อปี</span>}
    </div>
  )
}

/** The plan's periods: งวดที่, เงินต้น, ดอกเบี้ย, ยอดงวด, คงเหลือ. Paid periods are greyed. */
export function ScheduleTable({ inst, paid }: { inst: Installment; paid: number }) {
  const rows = installmentSchedule(inst)
  if (!rows.length) return null
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold">ตารางผ่อน</span>
      <div className="overflow-x-auto rounded-[14px] border border-slate-200">
        <table className="w-full text-right text-xs tabular-nums">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-2 py-2 text-center font-semibold">งวดที่</th>
              <th className="px-2 py-2 font-semibold">เงินต้น</th>
              <th className="px-2 py-2 font-semibold">ดอกเบี้ย</th>
              <th className="px-2 py-2 font-semibold">ยอดงวด</th>
              <th className="px-2 py-2 font-semibold">คงเหลือ</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.period} className={`border-t border-slate-100 ${r.period <= paid ? 'text-slate-400' : r.period === paid + 1 ? 'bg-violet-50 font-semibold' : ''}`}>
                <td className="px-2 py-1.5 text-center">{r.period}</td>
                <td className="px-2 py-1.5">{baht(r.principal)}</td>
                <td className="px-2 py-1.5">{baht(r.interest)}</td>
                <td className="px-2 py-1.5">{baht(r.payment)}</td>
                <td className="px-2 py-1.5">{baht(r.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
