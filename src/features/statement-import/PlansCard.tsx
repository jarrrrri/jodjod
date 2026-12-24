import { ChevronRight, CircleAlert } from 'lucide-react'
import { baht } from '../../lib/format'
import { balanceAfter } from '../../lib/calculators'
import type { PlanRow } from '../../lib/statement/installments'

const BADGE = {
  new: ['ผ่อนใหม่', 'bg-indigo-50 text-indigo-700'],
  update: ['มีในแอป · อัปเดตงวด', 'bg-amber-50 text-amber-800'],
  over: ['แอปนับเกิน', 'bg-slate-100 text-slate-600'],
  ok: ['ตรงกับในแอปแล้ว', 'bg-slate-100 text-slate-600'],
  closed: ['ผ่อนครบในแอปแล้ว', 'bg-slate-100 text-slate-600'],
} as const

/** The name shown: the app's for a paired plan, the one to save for a new plan. */
const planTitle = (p: PlanRow) => p.inst?.item_name ?? p.name

/** "รายการผ่อนที่พบ": the installment plans of one statement card, each to add, move or leave. */
export function PlansCard({ plans, onToggle, onEdit }: { plans: PlanRow[]; onToggle: (id: string) => void; onEdit: (id: string) => void }) {
  const added = plans.filter((p) => p.status === 'new').length
  const moved = plans.filter((p) => p.status === 'update').length
  return (
    <section aria-labelledby="plans-title" className="overflow-hidden rounded-[18px] border border-slate-200 bg-white">
      <div className="flex items-baseline justify-between gap-2 px-3.5 pt-3 pb-2">
        <h3 id="plans-title" className="text-[15px] font-bold">
          รายการผ่อนที่พบ
        </h3>
        <span className="text-xs font-semibold text-muted">
          {added} ผ่อนใหม่ · {moved} อัปเดต
        </span>
      </div>
      {plans.map((p) => (
        <PlanLine key={p.id} p={p} onToggle={() => onToggle(p.id)} onEdit={() => onEdit(p.id)} />
      ))}
    </section>
  )
}

function PlanLine({ p, onToggle, onEdit }: { p: PlanRow; onToggle: () => void; onEdit: () => void }) {
  const [label, tone] = BADGE[p.status]
  const name = planTitle(p)
  const canToggle = p.status === 'new' || p.status === 'update' || p.status === 'over'
  const inst = p.inst
  return (
    <div className={`flex items-start gap-2 border-t border-slate-100 py-2.5 pr-3 pl-3.5 ${canToggle && !p.on ? 'opacity-60' : ''}`}>
      <button aria-label={`แก้ไขรายการผ่อน ${name}`} onClick={onEdit} className="flex min-h-12 min-w-0 flex-1 items-start gap-1.5 text-left">
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="min-w-0 truncate text-sm font-semibold">{name}</span>
            <span className={`shrink-0 rounded-full px-2 py-px text-[11px] font-bold ${tone}`}>{label}</span>
          </span>
          <span className="text-xs text-muted">
            {baht(p.plan.monthly)}/งวด · บิลนี้งวดที่ {p.plan.period}/{p.plan.of}
            {p.status === 'new' && ` · เพิ่มเป็นรายการผ่อน ${p.plan.of} งวด`}
          </span>
          {inst && p.status === 'update' && (
            <span className="flex flex-col gap-0.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">
              <span>
                จ่ายแล้ว {inst.paid} → {p.target} จาก {inst.total_months} งวด
              </span>
              <span>
                ยอดคงเหลือ {baht(inst.remaining)} → {baht(balanceAfter(inst, p.target))}
              </span>
            </span>
          )}
          {inst && p.status === 'over' && (
            <span className="text-xs text-slate-600">
              ในแอปนับไว้ {inst.paid} งวด Statement บอก {p.target}
            </span>
          )}
          {p.mismatch && inst && (
            <span className="flex items-center gap-1 text-xs font-semibold text-amber-700">
              <CircleAlert size={12} className="shrink-0" /> จำนวนงวดไม่ตรงกับในแอป ({p.plan.of} กับ {inst.total_months})
            </span>
          )}
        </span>
        <ChevronRight size={16} strokeWidth={2.4} className="mt-0.5 shrink-0 text-slate-400" />
      </button>
      {canToggle && (
        <span className="flex w-12 shrink-0 flex-col items-center gap-1 pt-1">
          <button
            type="button"
            aria-pressed={p.on}
            aria-label={p.status === 'new' ? `เพิ่มรายการผ่อน ${name}` : `อัปเดต ${name}`}
            onClick={onToggle}
            className={`flex h-7 w-[46px] shrink-0 rounded-full p-[3px] transition-colors ${p.on ? 'justify-end bg-indigo-600' : 'justify-start bg-slate-300'}`}
          >
            <span className="size-[22px] rounded-full bg-white shadow" />
          </button>
          <span aria-hidden="true" className="text-[11px] font-semibold text-slate-600">
            {p.on ? (p.status === 'new' ? 'เพิ่ม' : 'อัปเดต') : 'ข้าม'}
          </span>
        </span>
      )}
    </div>
  )
}
