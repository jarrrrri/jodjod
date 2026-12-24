import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { monthYear, shortMonthYear } from '../../lib/format'

/** Month dropdown (12 months back) shared by the summary and the all-transactions page. Put it in a `relative` parent. */
export function MonthPicker({ back, today, onChange }: { back: number; today: Date; onChange: (back: number) => void }) {
  const [open, setOpen] = useState(false)
  const month = new Date(today.getFullYear(), today.getMonth() - back, 1)
  return (
    <>
      <button aria-haspopup="listbox" aria-expanded={open} aria-label={`เลือกเดือน ตอนนี้ ${monthYear(month)}`} onClick={() => setOpen(!open)} className="flex h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold">
        {shortMonthYear(month)}
        <ChevronDown size={16} />
      </button>
      {open && (
        <>
          <button aria-label="ปิดรายการเดือน" tabIndex={-1} className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div role="listbox" aria-label="เลือกเดือน" className="absolute top-11 right-0 z-20 flex max-h-[360px] w-[230px] flex-col gap-0.5 overflow-y-auto rounded-[14px] border border-slate-200 bg-white p-1.5 shadow-xl">
            {Array.from({ length: 12 }, (_, i) => (
              <button
                key={i}
                role="option"
                aria-selected={i === back}
                onClick={() => {
                  onChange(i)
                  setOpen(false)
                }}
                className={`flex h-11 shrink-0 items-center justify-between rounded-[10px] px-3 text-sm ${i === back ? 'bg-indigo-50 font-bold text-indigo-800' : 'font-medium'}`}
              >
                {monthYear(new Date(today.getFullYear(), today.getMonth() - i, 1))}
                {i === 0 && <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">เดือนนี้</span>}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  )
}
