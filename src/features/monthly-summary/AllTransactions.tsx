import { ChevronLeft } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { allTransactions, filterRows, TX_FILTERS, type TxFilter } from '../../lib/allTransactions'
import { baht, monthYear } from '../../lib/format'
import { allPicked, pickedRows, toggleAll, toggleId } from '../../lib/txSelection'
import { useData } from '../../store/data'
import { useUi } from '../../store/ui'
import { confirmBulkDelete } from './allTxDelete'
import { MonthPicker } from './MonthPicker'
import { DayList } from './TxDayList'
import { useFocusReturn } from './useFocusReturn'

export { Row } from './TxDayList'

/** "รายการทั้งหมด" (JJ-79): every row of the selected month, newest first, opened from the monthly summary. */
export function AllTransactions({ onBack }: { onBack: () => void }) {
  // The filter lives here so it survives a month change (Page is keyed by the month) and resets on leaving the page.
  const [filter, setFilter] = useState<TxFilter>('all')
  // Keyed by the month, so another month starts again at the first page.
  return <Page key={useUi((s) => s.summaryBack)} onBack={onBack} filter={filter} setFilter={setFilter} />
}

function Page({ onBack, filter, setFilter: setFilterOnly }: { onBack: () => void; filter: TxFilter; setFilter: (f: TxFilter) => void }) {
  const transactions = useData((s) => s.transactions)
  const today = useUi((s) => s.today)
  const back = useUi((s) => s.summaryBack)
  const month = new Date(today.getFullYear(), today.getMonth() - back, 1)
  const year = month.getFullYear()
  const index = month.getMonth()
  const data = allTransactions(transactions, year, index, today, filter)
  // JJ-171 select mode. Ticks live here, so a month change (Page is keyed by it) drops them; a filter change clears them below.
  // The ticked set is never pruned when the optimistic delete hides rows: a failed save brings them back still ticked.
  const [selecting, setSelecting] = useState(false)
  const [ticked, setTicked] = useState<ReadonlySet<string>>(() => new Set())
  const listed = filterRows(data.rows, filter)
  const picked = selecting ? pickedRows(ticked, listed) : []
  const setFilter = (f: TxFilter) => {
    setFilterOnly(f)
    setTicked(new Set())
  }
  const backRef = useRef<HTMLButtonElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const deleteRef = useRef<HTMLButtonElement>(null)
  const wasSelecting = useRef(selecting)
  useEffect(() => {
    if (wasSelecting.current === selecting) return
    wasSelecting.current = selecting
    // Entering: focus "ยกเลิก". Leaving (also after a delete): the delete button, or the back button when no rows are left.
    ;(selecting ? cancelRef.current : (deleteRef.current ?? backRef.current))?.focus()
  }, [selecting])
  const stopSelect = () => {
    setSelecting(false)
    setTicked(new Set())
  }
  // Focus goes back to the tapped row when its sheet closes (or to its neighbour if the row is gone).
  const onOpen = useFocusReturn(data.days)

  const monthName = monthYear(month)
  const onChipKey = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    const at = TX_FILTERS.findIndex((f) => f.id === filter)
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? TX_FILTERS.length - 1 : step ? (at + step + TX_FILTERS.length) % TX_FILTERS.length : -1
    if (next < 0) return
    e.preventDefault()
    setFilter(TX_FILTERS[next].id)
    document.getElementById(`tx-chip-${TX_FILTERS[next].id}`)?.focus()
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 border-b border-slate-200 bg-white">
      <div className="relative flex items-center gap-1 px-4 pt-[18px] pb-2">
        <button ref={backRef} aria-label="กลับไปสรุปรายเดือน" onClick={onBack} className="-ml-2.5 grid size-11 shrink-0 place-items-center rounded-xl">
          <ChevronLeft size={22} />
        </button>
        <h1 className="min-w-0 flex-1 text-[22px] font-bold">รายการทั้งหมด</h1>
        <MonthPicker back={back} today={today} onChange={(n) => useUi.setState({ summaryBack: n })} />
      </div>
      <div
        role="group"
        aria-label={`สรุป ${monthName}: รับ ${baht(data.income)} จ่าย ${baht(data.expense)} ${data.count} รายการ`}
        className="mx-4 mb-3 grid grid-cols-3 gap-1 text-center"
      >
        <div aria-hidden="true" className="min-w-0">
          <div className="text-xs text-muted">รับ</div>
          <div className="break-words text-sm font-bold text-emerald-700">{baht(data.income)}</div>
        </div>
        <div aria-hidden="true" className="min-w-0">
          <div className="text-xs text-muted">จ่าย</div>
          <div className="break-words text-sm font-bold text-rose-700">{baht(data.expense)}</div>
        </div>
        <div aria-hidden="true" className="min-w-0">
          <div className="text-xs text-muted">ทั้งหมด</div>
          <div className="break-words text-sm font-bold">{data.count} รายการ</div>
        </div>
      </div>
      <div role="tablist" aria-label="กรองรายการ" className="mx-4 mb-3 flex gap-2 overflow-x-auto" onKeyDown={onChipKey}>
        {TX_FILTERS.map((f) => (
          <button
            key={f.id}
            id={`tx-chip-${f.id}`}
            role="tab"
            aria-selected={filter === f.id}
            aria-controls="tx-panel"
            tabIndex={filter === f.id ? 0 : -1}
            onClick={() => setFilter(f.id)}
            className={`min-h-9 shrink-0 first:ml-auto last:mr-auto rounded-full border px-3 text-[13px] font-semibold ${filter === f.id ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}
          >
            {f.label}
          </button>
        ))}
      </div>
      </div>
      {listed.length > 0 && (
        <ActionRow
          selecting={selecting}
          n={picked.length}
          all={allPicked(ticked, listed)}
          onStart={() => setSelecting(true)}
          onCancel={stopSelect}
          onToggleAll={() => setTicked(toggleAll(ticked, listed))}
          onDelete={() => confirmBulkDelete(picked, stopSelect)}
          cancelRef={cancelRef}
          deleteRef={deleteRef}
        />
      )}
      <span role="status" aria-live="polite" className="sr-only">
        {selecting ? `เลือกแล้ว ${picked.length} รายการ` : ''}
      </span>
      <div id="tx-panel" role="tabpanel" aria-labelledby={`tx-chip-${filter}`} className="min-h-0 flex-1 overflow-y-auto bg-slate-100 pb-6">
        {data.days.length === 0 ? (
          <div className="flex flex-col items-center gap-1 px-4 py-12 text-center">
            <span className="text-[15px] font-semibold">ยังไม่มีรายการในเดือนนี้</span>
            <span className="text-[13px] text-muted">ลองเลือกเดือนอื่น หรือพิมพ์จดในแชท</span>
          </div>
        ) : (
          <DayList
            days={data.days}
            onOpen={onOpen}
            tickOf={(t) => (selecting ? { on: ticked.has(t.id), toggle: () => setTicked(toggleId(ticked, t.id)) } : undefined)}
          />
        )}
      </div>
    </div>
  )
}

interface ActionRowProps {
  selecting: boolean
  /** Ticked rows still listed. */
  n: number
  /** Every listed row is ticked. */
  all: boolean
  onStart: () => void
  onCancel: () => void
  onToggleAll: () => void
  onDelete: () => void
  cancelRef?: React.Ref<HTMLButtonElement>
  deleteRef?: React.Ref<HTMLButtonElement>
}

/** JJ-171: row between the chips and the list. Right: one delete button with three states; left, in select mode: "ยกเลิก" and "เลือกทั้งหมด". */
export function ActionRow({ selecting, n, all, onStart, onCancel, onToggleAll, onDelete, cancelRef, deleteRef }: ActionRowProps) {
  const tone = !selecting ? 'bg-indigo-600 text-white' : n > 0 ? 'bg-rose-600 text-white' : 'bg-slate-200 text-slate-500'
  return (
    <div className="flex shrink-0 items-center gap-1 bg-slate-100 px-4 py-2">
      {selecting && (
        <>
          <button ref={cancelRef} onClick={onCancel} className="-ml-2 min-h-9 rounded-lg px-2 text-[13px] font-semibold text-slate-700">
            ยกเลิก
          </button>
          <button onClick={onToggleAll} className="min-h-9 rounded-lg px-2 text-[13px] font-semibold text-indigo-700">
            {all ? 'ไม่เลือกเลย' : 'เลือกทั้งหมด'}
          </button>
        </>
      )}
      <button
        ref={deleteRef}
        disabled={selecting && n === 0}
        onClick={selecting ? onDelete : onStart}
        className={`ml-auto min-h-9 shrink-0 rounded-full px-4 text-[13px] font-semibold ${tone}`}
      >
        {selecting && n > 0 ? `ลบ ${n} รายการ` : 'ลบรายการที่เลือก'}
      </button>
    </div>
  )
}
