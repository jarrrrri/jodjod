import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { CategoryBadge } from '../../components/ui/CategoryBadge'
import { TickBox } from '../../components/ui/TickBox'
import { cardLabel } from '../../lib/deletedLabel'
import { allTransactions, dayTitle, dayTotalsText, daysForLimit, filterRows, howPaid, kindSign, kindWord, neighborId, TX_FILTERS, txKind, type TxFilter } from '../../lib/allTransactions'
import { categoryStyle } from '../../lib/categories'
import { baht, monthYear, timeOf } from '../../lib/format'
import { allPicked, pickedRows, toggleAll, toggleId } from '../../lib/txSelection'
import { useData } from '../../store/data'
import { openSheet, useUi } from '../../store/ui'
import type { Transaction } from '../../types/database'
import { confirmBulkDelete } from './allTxDelete'
import { MonthPicker } from './MonthPicker'

/** Rows rendered first; more whole days are added each time the bottom sentinel scrolls into view. */
const PAGE = 100

/** "รายการทั้งหมด" (JJ-79): every row of the selected month, newest first, opened from the monthly summary. */
export function AllTransactions({ onBack }: { onBack: () => void }) {
  // The filter lives here so it survives a month change (Page is keyed by the month) and resets on leaving the page.
  const [filter, setFilter] = useState<TxFilter>('all')
  // Keyed by the month, so another month starts again at the first page.
  return <Page key={useUi((s) => s.summaryBack)} onBack={onBack} filter={filter} setFilter={setFilter} />
}

function Page({ onBack, filter, setFilter: setFilterOnly }: { onBack: () => void; filter: TxFilter; setFilter: (f: TxFilter) => void }) {
  const transactions = useData((s) => s.transactions)
  const custom = useData((s) => s.categories)
  const today = useUi((s) => s.today)
  const back = useUi((s) => s.summaryBack)
  const month = new Date(today.getFullYear(), today.getMonth() - back, 1)
  const year = month.getFullYear()
  const index = month.getMonth()
  const data = allTransactions(transactions, year, index, today, filter)
  const [limit, setLimit] = useState(PAGE)
  const sentinel = useRef<HTMLDivElement>(null)
  const shown = daysForLimit(data.days, limit)
  const more = shown < data.days.length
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
  const tapped = useRef<{ id: string; next: string | null } | null>(null)
  const sheetsOpen = useUi((s) => s.sheets.length)
  useEffect(() => {
    const t = tapped.current
    if (sheetsOpen > 0 || !t) return
    tapped.current = null
    const q = (id: string) => document.querySelector<HTMLElement>(`[data-tx-id="${CSS.escape(id)}"]`)
    ;(q(t.id) ?? (t.next ? q(t.next) : null))?.focus()
  }, [sheetsOpen])

  useEffect(() => {
    const el = sentinel.current
    if (!more || !el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver((e) => e[0]?.isIntersecting && setLimit((n) => n + PAGE), { rootMargin: '400px' })
    io.observe(el)
    return () => io.disconnect()
  }, [more, shown])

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
          data.days.slice(0, shown).map((g) => {
            const totals = dayTotalsText(g, baht)
            const isToday = g.date.toDateString() === today.toDateString()
            return (
              <section key={g.key} aria-labelledby={`day-${g.key}`} className="pb-3">
                <div className="sticky top-0 z-[1] flex items-baseline justify-between gap-2 bg-slate-100 px-4 py-1.5 text-xs font-semibold text-slate-700">
                  <h2 id={`day-${g.key}`}>
                    {dayTitle(g.date)}
                    {isToday && ' · วันนี้'}
                  </h2>
                  {totals && <span className="shrink-0 font-medium text-slate-500">{totals}</span>}
                </div>
                <ul className="mx-4 flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  {g.rows.map((t) => (
                    <li key={t.id} className={`px-4 ${selecting && ticked.has(t.id) ? 'bg-rose-50' : ''}`}>
                      <Row
                        t={t}
                        custom={custom}
                        tick={selecting ? { on: ticked.has(t.id), toggle: () => setTicked(toggleId(ticked, t.id)) } : undefined}
                        onOpen={() => (tapped.current = { id: t.id, next: neighborId(data.days, t.id) })}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            )
          })
        )}
        {more && <div ref={sentinel} aria-hidden="true" className="h-8" />}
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

interface RowProps {
  t: Transaction
  custom: ReturnType<typeof useData.getState>['categories']
  onOpen: () => void
  /** Select mode: the row is a checkbox and a tap ticks it instead of opening the sheet. */
  tick?: { on: boolean; toggle: () => void }
}

export function Row({ t, custom, onOpen, tick }: RowProps) {
  const kind = txKind(t)
  const sign = kindSign(kind)
  const cards = useData((s) => s.cards)
  const deletedCards = useData((s) => s.deletedCards)
  // JJ-82: a deleted card reads "<name> (ลบแล้ว)".
  const how = howPaid(t, t.payment_method === 'CREDIT_CARD' ? cardLabel(t, cards, deletedCards) : undefined)
  const time = timeOf(new Date(t.tx_date))
  const label = categoryStyle(t, custom).label
  return (
    <button
      aria-label={`${t.item_title}, ${label}, ${kindWord(kind)} ${baht(t.amount)}, ${time}, ${how}`}
      data-tx-id={t.id}
      {...(tick && { role: 'checkbox', 'aria-checked': tick.on })}
      onClick={() => {
        if (tick) return tick.toggle()
        onOpen()
        openSheet({ kind: 'tx', tx: t, date: new Date(t.tx_date) })
      }}
      className="flex w-full items-center gap-3 border-b border-slate-100 py-2.5 text-left [li:last-child_&]:border-b-0"
    >
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <span className="max-w-full text-[15px] font-semibold break-words">{t.item_title}</span>
        <div className="flex flex-wrap items-center gap-1.5">
          <CategoryBadge of={t} />
          <span className="text-[11px] text-muted">
            {time} · {how}
            {t.metadata.subscription_id && ' · บันทึกอัตโนมัติ'}
            {t.is_edited && ' · แก้ไขแล้ว'}
          </span>
        </div>
      </div>
      <span className={`shrink-0 text-[15px] font-bold ${kind === 'income' ? 'text-emerald-700' : kind === 'deposit' || kind === 'withdraw' || kind === 'wallet' ? 'text-teal-700' : ''}`}>
        {sign}
        {baht(t.amount)}
      </span>
      {tick ? <TickBox on={tick.on} /> : <ChevronRight size={16} className="shrink-0 text-slate-400" />}
    </button>
  )
}
