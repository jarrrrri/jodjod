import { Check, PartyPopper } from 'lucide-react'
import { baht, monthShort } from '../../lib/format'
import { parseDay } from '../../lib/goals'
import { loanLabel, type LoanView } from '../../lib/loans'
import { completeGoal, endGoal } from '../../store/data'
import { openSheet } from '../../store/ui'
import type { Goal } from '../../types/database'
import type { DebtProgress } from './debtGoalCopy'
import { GoalRing } from './GoalRing'
import { Milestones } from './Milestones'

interface Props {
  goal: Goal
  progress: DebtProgress
  /** New card spending since the start (`newCardSpending`); 0 hides the line. */
  spent: number
  /** "แก้เป้า" and "ตั้งเดือนเป้าใหม่": G2 in edit mode. */
  onEdit: () => void
  /** Reached state only: "ตั้งเป้าเก็บเงินต่อ" opens the savings setup. Omit to hide the button. */
  onSaveNext?: () => void
}

/** G3: the ring, this month against the plan, milestones. The payoff list is `DebtGoalOrder`. */
export function DebtGoalProgress({ goal, progress: p, spent, onEdit, onSaveNext }: Props) {
  const reached = p.state === 'reached'
  const onPlan = p.gap <= 0
  const bar = p.needThisMonth > 0 ? Math.min(100, (p.paidThisMonth / p.needThisMonth) * 100) : 100

  return (
    <>
      <section aria-label="เป้าปลดหนี้" className="mx-4 mt-3 flex shrink-0 flex-col gap-3 rounded-[20px] border border-indigo-100 bg-indigo-50 p-4">
        <span className="text-[13px] font-semibold text-indigo-800">เป้าปลดหนี้ · ปลดหมดภายใน {monthShort(parseDay(goal.target_month))}</span>
        <div className="flex items-center gap-4">
          <GoalRing percent={p.paidPercent} label="ปลดแล้ว" tone={reached ? 'emerald' : 'indigo'} />
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="text-sm text-slate-700">
              จ่ายไปแล้ว <b className="font-bold text-slate-900">{baht(p.paidSince)}</b>
            </span>
            <span className="text-sm text-slate-700">
              ปิดได้แล้ว <b className="font-bold text-slate-900">{p.closedCount}</b> จาก {p.itemCount} ก้อน
            </span>
            <span className="text-sm text-slate-700">
              เหลืออีก <b className="font-bold text-slate-900">{baht(Math.max(0, p.current))}</b>
            </span>
          </div>
        </div>
        {p.hasAdded && <p className="text-xs leading-relaxed text-slate-600">มีหนี้ก้อนใหม่เข้ามาในเป้า</p>}
        {spent > 0 && <p className="text-xs leading-relaxed text-slate-600">มียอดรูดใหม่ {baht(spent)} ตั้งแต่เริ่มเป้า</p>}

        {reached ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl bg-white p-4 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-emerald-50 text-emerald-700">
              <PartyPopper size={24} />
            </span>
            <span className="text-[17px] font-bold text-slate-900">ปลดหนี้หมดแล้ว!</span>
            <span className="text-[13px] leading-relaxed text-slate-600">ปิดครบทุกก้อนตามที่ตั้งใจไว้ เก่งมาก</span>
            <button onClick={() => void completeGoal(goal.id)} className="mt-1 flex h-11 w-full items-center justify-center rounded-xl bg-indigo-600 text-sm font-semibold text-white">
              เสร็จ
            </button>
            {onSaveNext && (
              <button onClick={onSaveNext} className="flex h-11 w-full items-center justify-center rounded-xl border border-indigo-200 bg-white text-sm font-semibold text-indigo-700">
                ตั้งเป้าเก็บเงินต่อ
              </button>
            )}
          </div>
        ) : (
          <>
            {p.state === 'overdue' && (
              <div role="status" className="flex flex-col gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3">
                <span className="text-sm font-semibold text-amber-900">เลยเดือนเป้ามาแล้ว · ยังเหลือ {baht(p.current)}</span>
                <button onClick={onEdit} className="flex h-10 items-center justify-center rounded-xl border border-amber-300 bg-white text-sm font-semibold text-amber-900">
                  ตั้งเดือนเป้าใหม่
                </button>
              </div>
            )}
            <div className="flex flex-col gap-2 rounded-2xl bg-white p-3.5">
              <span className="text-sm text-slate-700">
                ต้องจ่ายเดือนละ <b className="font-bold text-slate-900">{baht(p.needThisMonth)}</b>
              </span>
              <span className="text-xs text-muted">ยังไม่รวมดอกเบี้ยที่จะเกิด</span>
              <span className="mt-1 text-sm text-slate-700">
                เดือนนี้จ่ายแล้ว <b className="font-bold text-slate-900">{baht(p.paidThisMonth)}</b>
              </span>
              <div
                role="progressbar"
                aria-label="เดือนนี้จ่ายแล้ว"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(bar)}
                className="h-2.5 overflow-hidden rounded-full bg-slate-100"
              >
                <div style={{ width: `${bar}%` }} className={`h-full rounded-full ${onPlan ? 'bg-emerald-500' : 'bg-amber-400'}`} />
              </div>
              {onPlan ? (
                <span className="text-xs font-semibold text-emerald-700">ตามเป้าแล้ว</span>
              ) : (
                <span className="text-xs font-semibold text-amber-800">ยังขาดอีก {baht(p.gap)} เดือนนี้</span>
              )}
            </div>
            <button onClick={onEdit} className="flex h-11 items-center justify-center rounded-xl border border-indigo-200 bg-white text-sm font-semibold text-indigo-700">
              แก้เป้า
            </button>
          </>
        )}
      </section>
      <Milestones list={p.milestones} />
    </>
  )
}

/** "ลำดับการปิดหนี้ที่แนะนำ · ยอดน้อยก่อน": closed items first with ✓, then open ones by balance. */
export function DebtGoalOrder({ goal, progress: p, loans }: { goal: Goal; progress: DebtProgress; loans: Pick<LoanView, 'id' | 'type'>[] }) {
  const kindOf = (kind: 'card' | 'loan', id: string) => {
    const loan = kind === 'loan' ? loans.find((l) => l.id === id) : undefined
    return loan ? loanLabel(loan.type) : kind === 'card' ? 'บัตร' : 'สินเชื่อ'
  }
  const stop = () =>
    openSheet({
      kind: 'confirm',
      title: 'เลิกเป้านี้?',
      body: 'ความคืบหน้าของเป้านี้จะไม่แสดงอีก ตั้งเป้าใหม่ได้ทุกเมื่อ',
      yes: 'เลิกเป้า',
      danger: false,
      onYes: () => void endGoal(goal.id),
    })
  return (
    <>
      <section aria-label="ลำดับการปิดหนี้ที่แนะนำ" className="mx-4 mt-3 flex shrink-0 flex-col rounded-[20px] border border-slate-200 bg-white px-4 py-2">
        <h3 className="py-1.5 text-[15px] font-bold">ลำดับการปิดหนี้ที่แนะนำ · ยอดน้อยก่อน</h3>
        {p.items.map((item) => (
          <div key={`${item.kind}-${item.id}`} data-closed={item.closed} className="flex items-center gap-3 border-b border-slate-100 py-2.5 last:border-0">
            <span
              aria-hidden="true"
              className={`grid size-6 shrink-0 place-items-center rounded-full ${item.closed ? 'bg-emerald-600 text-white' : 'border-2 border-slate-200'}`}
            >
              {item.closed && <Check size={14} strokeWidth={3} />}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className={`text-sm font-semibold break-words ${item.closed ? 'text-slate-500' : 'text-slate-900'}`}>{item.name}</span>
              <span className="text-[11px] font-medium text-slate-500">{kindOf(item.kind, item.id)}</span>
            </span>
            <span className={`text-sm ${item.closed ? 'font-semibold text-emerald-700' : 'font-bold text-slate-900'}`}>
              {item.closed ? 'ปิดแล้ว' : `คงเหลือ ${baht(item.balance)}`}
            </span>
          </div>
        ))}
      </section>
      <button onClick={stop} className="mx-auto mt-3 h-10 px-3 text-xs font-medium text-slate-500 underline">
        เลิกเป้านี้
      </button>
    </>
  )
}
