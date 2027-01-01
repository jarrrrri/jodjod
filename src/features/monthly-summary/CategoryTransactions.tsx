import { ChevronLeft } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { categoryTransactions } from '../../lib/categoryTransactions'
import { categoryStyle, type CategoryRef } from '../../lib/categories'
import { baht, monthYear } from '../../lib/format'
import { useData } from '../../store/data'
import { useUi } from '../../store/ui'
import { MonthPicker } from './MonthPicker'
import { DayList } from './TxDayList'
import { useFocusReturn } from './useFocusReturn'

/**
 * One category's spending in the selected month (JJ-172), opened from "ใช้จ่ายตามหมวด".
 * The page keeps the opened `category` / `category_id` itself: a month with none has no summary entry to draw from.
 */
export function CategoryTransactions({ cat, onBack }: { cat: CategoryRef; onBack: () => void }) {
  // Keyed by the month, so another month starts again at the first page.
  return <Page key={useUi((s) => s.summaryBack)} cat={cat} onBack={onBack} />
}

function Page({ cat, onBack }: { cat: CategoryRef; onBack: () => void }) {
  const transactions = useData((s) => s.transactions)
  const custom = useData((s) => s.categories)
  const today = useUi((s) => s.today)
  const back = useUi((s) => s.summaryBack)
  const month = new Date(today.getFullYear(), today.getMonth() - back, 1)
  const data = categoryTransactions(transactions, month.getFullYear(), month.getMonth(), today, cat)
  const style = categoryStyle(cat, custom)
  const backRef = useRef<HTMLButtonElement>(null)
  const onOpen = useFocusReturn(data.days, backRef)
  // The user's category was deleted (its rows fall back to "อื่นๆ"): nothing left to show here.
  const gone = !!cat.category_id && !custom.some((c) => c.id === cat.category_id)
  useEffect(() => {
    if (gone) onBack()
  }, [gone, onBack])
  if (gone) return null

  const percent = `${data.percent.toFixed(1)}%`
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 border-b border-slate-200 bg-white">
        <div className="relative flex items-center gap-1 px-4 pt-[18px] pb-2">
          <button ref={backRef} aria-label="กลับไปสรุปรายเดือน" onClick={onBack} className="-ml-2.5 grid size-11 shrink-0 place-items-center rounded-xl">
            <ChevronLeft size={22} />
          </button>
          <span aria-hidden="true" className="size-3 shrink-0 rounded-[3px]" style={{ background: style.pie }} />
          <h1 className="ml-1.5 min-w-0 flex-1 truncate text-xl font-bold">{style.label}</h1>
          <MonthPicker back={back} today={today} onChange={(n) => useUi.setState({ summaryBack: n })} />
        </div>
        <div
          role="group"
          aria-label={`สรุป ${monthYear(month)}: ใช้ไป ${baht(data.amount)} ${data.count} รายการ ${percent} ของรายจ่าย`}
          className="mx-4 mb-3 grid grid-cols-3 gap-1 text-center"
        >
          <div aria-hidden="true" className="min-w-0">
            <div className="text-xs text-muted">ใช้ไป</div>
            <div className="break-words text-sm font-bold text-rose-700">{baht(data.amount)}</div>
          </div>
          <div aria-hidden="true" className="min-w-0">
            <div className="text-xs text-muted">จำนวน</div>
            <div className="break-words text-sm font-bold">{data.count} รายการ</div>
          </div>
          <div aria-hidden="true" className="min-w-0">
            <div className="text-xs text-muted">% ของรายจ่าย</div>
            <div className="break-words text-sm font-bold">{percent}</div>
          </div>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto bg-slate-100 pt-1 pb-6">
        {data.days.length === 0 ? (
          <div className="flex flex-col items-center gap-1 px-4 py-12 text-center">
            <span className="text-[15px] font-semibold break-words">ยังไม่มีรายจ่ายหมวด{style.label}ในเดือนนี้</span>
            <span className="text-[13px] text-muted">ลองเลือกเดือนอื่น</span>
          </div>
        ) : (
          <DayList days={data.days} onOpen={onOpen} hideCategory />
        )}
      </div>
    </div>
  )
}
