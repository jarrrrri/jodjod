import { Check, ChevronLeft } from 'lucide-react'
import { useId, useState } from 'react'
import { baht, monthShort } from '../../lib/format'
import { debtChoice, debtOptions, MAX_MONTHS, parseDay, parseGoalMonths, type DebtChoice, type DebtOptionKey } from '../../lib/goals'
import type { Goal, GoalStartItem } from '../../types/database'
import { initialDebtPick, saveDebtGoal } from './DebtGoalModel'

const LABELS: Record<DebtOptionKey, string> = {
  current: 'ตามที่จ่ายอยู่ตอนนี้',
  '12': 'ภายใน 12 เดือน',
  '24': 'ภายใน 24 เดือน',
  '36': 'ภายใน 36 เดือน',
  custom: 'กำหนดเอง',
}

const compareText = (o: DebtChoice) =>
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
  const choices = options.filter((o): o is DebtChoice => !o.tooLong)
  const current = options.find((o) => o.key === 'current')
  const [initial] = useState(() => initialDebtPick(choices, goal, today))
  const [picked, setPicked] = useState<DebtOptionKey>(initial.key)
  const [monthsText, setMonthsText] = useState(initial.monthsText)
  const [saving, setSaving] = useState(false)
  const customMonths = parseGoalMonths(monthsText)
  const custom = customMonths == null ? undefined : debtChoice('custom', customMonths, total, average3, today)
  const customOn = picked === 'custom'
  const chosen = customOn ? custom : choices.find((o) => o.key === picked)
  const hintId = useId()

  const save = async () => {
    if (!chosen || saving) return
    setSaving(true)
    const ok = await saveDebtGoal(goal, chosen, today, total, items)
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
          return (
            <button key={o.key} role="radio" aria-checked={on} onClick={() => setPicked(o.key)} className={`flex items-center gap-3 p-3.5 text-left ${box(on)}`}>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <Heading label={LABELS[o.key]} choice={o} />
                <Cost choice={o} />
              </span>
              <Mark on={on} />
            </button>
          )
        })}
        {/* The input sits beside the radio button, not inside it. */}
        <div className={box(customOn)}>
          <button role="radio" aria-checked={customOn} onClick={() => setPicked('custom')} className="flex w-full items-center gap-3 rounded-[16px] p-3.5 text-left">
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <Heading label={LABELS.custom} choice={customOn ? custom : undefined} />
              {!customOn && <span className="text-xs text-muted">ใส่จำนวนเดือนที่อยากได้</span>}
            </span>
            <Mark on={customOn} />
          </button>
          {customOn && (
            <div className="flex flex-col gap-2 px-3.5 pb-3.5">
              <label className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
                อยากปลดให้หมดภายใน
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={monthsText}
                  onChange={(e) => setMonthsText(e.target.value)}
                  aria-invalid={monthsText !== '' && !custom}
                  aria-describedby={hintId}
                  className="h-11 w-20 rounded-xl border border-slate-300 bg-white px-3 text-center text-base font-bold text-slate-900"
                />
                เดือน
              </label>
              <div id={hintId} aria-live="polite" className="flex flex-col gap-0.5">
                {custom ? <Cost choice={custom} /> : <span className="text-xs text-muted">ใส่ได้ 1–{MAX_MONTHS} เดือน</span>}
              </div>
            </div>
          )}
        </div>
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

const box = (on: boolean) => `rounded-[16px] border ${on ? 'border-indigo-500 bg-indigo-50 ring-1 ring-indigo-500' : 'border-slate-200 bg-white'}`

function Heading({ label, choice }: { label: string; choice?: DebtChoice }) {
  return (
    <span className="flex flex-wrap items-baseline justify-between gap-x-2">
      <span className="text-[15px] font-bold">{label}</span>
      {choice && (
        <span className="text-xs text-muted">
          {choice.key === 'current' && `${choice.months} เดือน · `}หมด {monthShort(parseDay(choice.targetMonth))}
        </span>
      )}
    </span>
  )
}

function Cost({ choice }: { choice: DebtChoice }) {
  const compare = compareText(choice)
  return (
    <>
      <span className="text-sm text-slate-700">
        ต้องจ่ายเดือนละ <b className="font-bold text-slate-900">{baht(choice.monthly)}</b>
      </span>
      {compare && <span className={`text-xs font-semibold ${choice.compare === 'more' ? 'text-orange-700' : choice.compare === 'less' ? 'text-emerald-700' : 'text-slate-600'}`}>{compare}</span>}
    </>
  )
}

function Mark({ on }: { on: boolean }) {
  return (
    <span aria-hidden="true" className={`grid size-6 shrink-0 place-items-center rounded-full border-2 ${on ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300'}`}>
      {on && <Check size={14} strokeWidth={3} />}
    </span>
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
