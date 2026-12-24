import { Check, ChevronLeft } from 'lucide-react'
import { useState } from 'react'
import { baht, monthShort } from '../../lib/format'
import { debtOptions, newDebtGoal, parseDay, type DebtOption, type DebtOptionKey } from '../../lib/goals'
import { createGoal, updateGoal } from '../../store/data'
import type { Goal, GoalStartItem } from '../../types/database'

type Choice = Extract<DebtOption, { tooLong?: false }>

const LABELS: Record<DebtOptionKey, string> = {
  current: 'ตามที่จ่ายอยู่ตอนนี้',
  '6': 'ภายใน 6 เดือน',
  '9': 'ภายใน 9 เดือน',
  '18': 'ภายใน 18 เดือน',
}

const compareText = (o: Choice) =>
  o.diff == null || o.compare == null
    ? null
    : o.compare === 'same'
      ? 'เท่าที่จ่ายอยู่'
      : `${o.compare === 'more' ? 'มากกว่า' : 'น้อยกว่า'}ที่จ่ายอยู่ ${baht(Math.abs(o.diff))}`

interface Props {
  total: number
  items: GoalStartItem[]
  average3: number | null
  today: Date
  /** The active goal, when opened from "แก้เป้า". */
  goal?: Goal
  onClose: () => void
}

/** G2: "อยากปลดหนี้ให้หมดภายในเมื่อไร?". Saving a new goal keeps today's debt as its start. */
export function DebtGoalSetup({ total, items, average3, today, goal, onClose }: Props) {
  const options = debtOptions(total, average3, today)
  const choices = options.filter((o): o is Choice => !o.tooLong)
  const current = options.find((o) => o.key === 'current')
  const [picked, setPicked] = useState<DebtOptionKey | null>(
    // Editing an overdue goal matches no choice: the first one is picked then.
    () => ((goal && choices.find((o) => o.targetMonth === goal.target_month)) || choices[0])?.key ?? null,
  )
  const [saving, setSaving] = useState(false)
  const chosen = choices.find((o) => o.key === picked)

  const save = async () => {
    if (!chosen || saving) return
    setSaving(true)
    const ok = goal
      ? // Progress keeps counting from the real start: only the target and its monthly amount change.
        await updateGoal(goal.id, { target_month: chosen.targetMonth, monthly_amount: chosen.monthly })
      : await createGoal(newDebtGoal(today, total, items, chosen))
    setSaving(false)
    if (ok) onClose()
  }

  return (
    <section aria-label="ตั้งเป้าปลดหนี้" className="flex flex-col gap-3 px-4 pt-2">
      <button onClick={onClose} className="-ml-2 flex h-11 w-fit items-center gap-1 px-2 text-sm font-semibold text-slate-700">
        <ChevronLeft size={18} /> กลับ
      </button>
      <div className="flex flex-col gap-1 px-1">
        <h2 className="text-[20px] leading-snug font-bold">อยากปลดหนี้ให้หมดภายในเมื่อไร?</h2>
        <span className="text-[13px] text-muted">หนี้ที่เหลือตอนนี้ {baht(total)}</span>
      </div>
      <div role="radiogroup" aria-label="ปลดหนี้ให้หมดภายใน" className="flex flex-col gap-2">
        {!current && <Disabled label={LABELS.current} reason="ยังไม่มีข้อมูลการจ่าย 3 เดือนล่าสุด" />}
        {current?.tooLong && <Disabled label={LABELS.current} reason="มากกว่า 10 ปี" />}
        {choices.map((o) => {
          const on = o.key === picked
          const compare = compareText(o)
          return (
            <button
              key={o.key}
              role="radio"
              aria-checked={on}
              onClick={() => setPicked(o.key)}
              className={`flex items-center gap-3 rounded-[16px] border p-3.5 text-left ${on ? 'border-indigo-500 bg-indigo-50 ring-1 ring-indigo-500' : 'border-slate-200 bg-white'}`}
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <span className="text-[15px] font-bold">{LABELS[o.key]}</span>
                  <span className="text-xs text-muted">
                    {o.key === 'current' && `${o.months} เดือน · `}หมด {monthShort(parseDay(o.targetMonth))}
                  </span>
                </span>
                <span className="text-sm text-slate-700">
                  ต้องจ่ายเดือนละ <b className="font-bold text-slate-900">{baht(o.monthly)}</b>
                </span>
                {compare && <span className={`text-xs font-semibold ${o.compare === 'more' ? 'text-orange-700' : o.compare === 'less' ? 'text-emerald-700' : 'text-slate-600'}`}>{compare}</span>}
              </span>
              <span aria-hidden="true" className={`grid size-6 shrink-0 place-items-center rounded-full border-2 ${on ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300'}`}>
                {on && <Check size={14} strokeWidth={3} />}
              </span>
            </button>
          )
        })}
      </div>
      <p className="px-1 text-xs leading-relaxed text-muted">ต้องจ่ายเดือนละ = หนี้ที่เหลือ ÷ จำนวนเดือน · ยังไม่รวมดอกเบี้ยที่จะเกิด · รวมค่างวดผ่อนและค่างวดสินเชื่อแล้ว</p>
      <button
        onClick={() => void save()}
        disabled={!chosen || saving}
        className="flex h-12 items-center justify-center rounded-xl bg-indigo-600 text-[15px] font-semibold text-white disabled:opacity-50"
      >
        {goal ? 'บันทึกเป้าใหม่' : 'เริ่มเป้าปลดหนี้'}
      </button>
    </section>
  )
}

function Disabled({ label, reason }: { label: string; reason: string }) {
  return (
    <button role="radio" aria-checked={false} disabled className="flex flex-col gap-0.5 rounded-[16px] border border-slate-200 bg-slate-50 p-3.5 text-left">
      <span className="text-[15px] font-bold text-slate-500">{label}</span>
      <span className="text-xs text-muted">{reason}</span>
    </button>
  )
}
