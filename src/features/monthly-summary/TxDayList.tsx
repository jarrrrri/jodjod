import { ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { CategoryBadge } from '../../components/ui/CategoryBadge'
import { TickBox } from '../../components/ui/TickBox'
import { cardLabel } from '../../lib/deletedLabel'
import { dayTitle, dayTotalsText, daysForLimit, howPaid, kindSign, kindWord, txKind, type DayGroup } from '../../lib/allTransactions'
import { categoryStyle } from '../../lib/categories'
import { baht, timeOf } from '../../lib/format'
import { useData } from '../../store/data'
import { openSheet, useUi } from '../../store/ui'
import type { Transaction } from '../../types/database'

/** Shared by "รายการทั้งหมด" (JJ-79) and one category's page (JJ-172): rows grouped by day, paging and focus return. */

/** Rows rendered first; more whole days are added each time the bottom sentinel scrolls into view. */
const PAGE = 100

type Tick = { on: boolean; toggle: () => void }

interface DayListProps {
  days: DayGroup[]
  /** Called when a row is tapped to open its sheet (see `useFocusReturn`, `./useFocusReturn.ts`). */
  onOpen: (id: string) => void
  /** Category page: the rows are all one category, so no badge. */
  hideCategory?: boolean
  /** Select mode (JJ-171): a checkbox per row. */
  tickOf?: (t: Transaction) => Tick | undefined
}

/**
 * Days, newest first, each with its rows. Renders about `PAGE` rows, then more whole days as the end
 * scrolls into view. Mount it inside a parent keyed by the month so another month starts at the first page.
 */
export function DayList({ days, onOpen, hideCategory, tickOf }: DayListProps) {
  const custom = useData((s) => s.categories)
  const today = useUi((s) => s.today)
  const [limit, setLimit] = useState(PAGE)
  const sentinel = useRef<HTMLDivElement>(null)
  const shown = daysForLimit(days, limit)
  const more = shown < days.length

  useEffect(() => {
    const el = sentinel.current
    if (!more || !el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver((e) => e[0]?.isIntersecting && setLimit((n) => n + PAGE), { rootMargin: '400px' })
    io.observe(el)
    return () => io.disconnect()
  }, [more, shown])

  return (
    <>
      {days.slice(0, shown).map((g) => {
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
              {g.rows.map((t) => {
                const tick = tickOf?.(t)
                return (
                  <li key={t.id} className={`px-4 ${tick?.on ? 'bg-rose-50' : ''}`}>
                    <Row t={t} custom={custom} hideCategory={hideCategory} tick={tick} onOpen={() => onOpen(t.id)} />
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
      {more && <div ref={sentinel} aria-hidden="true" className="h-8" />}
    </>
  )
}

interface RowProps {
  t: Transaction
  custom: ReturnType<typeof useData.getState>['categories']
  onOpen: () => void
  /** Leave out the category badge and its name in the accessible name (category page). */
  hideCategory?: boolean
  /** Select mode: the row is a checkbox and a tap ticks it instead of opening the sheet. */
  tick?: Tick
}

export function Row({ t, custom, onOpen, hideCategory, tick }: RowProps) {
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
      aria-label={`${t.item_title}, ${hideCategory ? '' : `${label}, `}${kindWord(kind)} ${baht(t.amount)}, ${time}, ${how}`}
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
          {!hideCategory && <CategoryBadge of={t} />}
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
