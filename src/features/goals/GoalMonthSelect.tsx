import { ChevronDown } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type Ref } from 'react'
import { monthYear } from '../../lib/format'
import { parseDay } from '../../lib/goals'

export interface GoalMonth {
  months: number
  targetMonth: string
}

const monthText = (o: GoalMonth) => `${monthYear(parseDay(o.targetMonth))} · ${o.months} เดือน`

interface Props {
  id: string
  labelId: string
  options: GoalMonth[]
  value: string
  onChange: (targetMonth: string) => void
  /** The look of the closed field. */
  className: string
}

/** S2's "อยากได้ภายในเดือนไหน": an in-app dropdown, so the phone does not show its own select menu. */
export function GoalMonthSelect({ id, labelId, options, value, onChange, className }: Props) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const picked = options.find((o) => o.targetMonth === value)

  useEffect(() => {
    const box = list.current
    const row = box?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (!open || !box || !row) return
    // The page moves only as far as needed to show the whole list; then the list moves to the picked row.
    box.scrollIntoView({ block: 'nearest' })
    box.scrollTop = row.offsetTop - (box.clientHeight - row.offsetHeight) / 2
    row.focus({ preventScroll: true })
  }, [open])

  function close() {
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }

  function onKeyDown(e: KeyboardEvent) {
    if (!open) {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
      e.preventDefault()
      setOpen(true)
      return
    }
    // Tab leaves from the field, as with a native select.
    if (e.key === 'Tab') return close()
    const rows = Array.from(list.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])
    const at = rows.indexOf(document.activeElement as HTMLElement)
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: rows.length - 1 }[e.key]
    if (e.key !== 'Escape' && to === undefined) return
    e.preventDefault()
    // Escape closes only the list, not what is under it.
    e.stopPropagation()
    if (to === undefined) return close()
    rows[Math.max(0, Math.min(to, rows.length - 1))]?.focus()
  }

  return (
    <div className="relative" onKeyDown={onKeyDown}>
      <button
        ref={trigger}
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={`${labelId} ${id}`}
        onClick={() => setOpen(!open)}
        className={`${className} flex items-center justify-between gap-2 text-left`}
      >
        <span className="truncate">{picked && monthText(picked)}</span>
        <ChevronDown size={18} aria-hidden="true" className="shrink-0 text-slate-500" />
      </button>
      {open && (
        <>
          <button type="button" aria-label="ปิดรายการเดือน" tabIndex={-1} className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <GoalMonthList
            ref={list}
            labelId={labelId}
            options={options}
            value={value}
            onPick={(targetMonth) => {
              onChange(targetMonth)
              close()
            }}
          />
        </>
      )}
    </div>
  )
}

export function GoalMonthList({ ref, labelId, options, value, onPick }: { ref?: Ref<HTMLDivElement>; labelId: string; options: GoalMonth[]; value: string; onPick: (targetMonth: string) => void }) {
  return (
    <div ref={ref} role="listbox" aria-labelledby={labelId} className="absolute inset-x-0 top-full z-20 mt-1 flex max-h-[288px] scroll-mb-3 flex-col gap-0.5 overflow-y-auto overscroll-contain rounded-[14px] border border-slate-200 bg-white p-1.5 shadow-xl">
      {options.map((o) => {
        const on = o.targetMonth === value
        return (
          <button
            key={o.targetMonth}
            type="button"
            role="option"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onPick(o.targetMonth)}
            className={`flex h-11 shrink-0 items-center rounded-[10px] px-3 text-left text-sm whitespace-nowrap ${on ? 'bg-indigo-50 font-bold text-indigo-800' : 'font-medium'}`}
          >
            {monthText(o)}
          </button>
        )
      })}
    </div>
  )
}
