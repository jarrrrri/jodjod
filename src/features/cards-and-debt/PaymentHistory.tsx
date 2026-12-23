import { ChevronDown } from 'lucide-react'
import { baht, dayMonth, timeOf } from '../../lib/format'
import { sortPayments } from '../../lib/paymentHistory'
import { PAY_LABEL } from '../../store/data'
import { togglePayHistory, usePayHistoryOpen } from '../../store/paymentHistory'
import { openSheet } from '../../store/ui'
import type { Transaction } from '../../types/database'

const SHOWN = 2

/** JJ-49: this month's card payments, newest first; only the latest 2 until expanded. Expanded state is per card, session only. */
export function PaymentHistory({ cardId, payments }: { cardId: string; payments: Transaction[] }) {
  const expanded = usePayHistoryOpen((s) => s.open.has(cardId))
  const sorted = sortPayments(payments)
  const more = sorted.length - SHOWN
  const rows = expanded ? sorted : sorted.slice(0, SHOWN)
  return (
    <>
      {rows.map((t) => (
        <button key={t.id} aria-label={`แก้ไขหรือยกเลิก ${t.item_title}`} onClick={() => openSheet({ kind: 'tx', tx: t, date: new Date(t.tx_date) })} className="flex min-h-9 items-center gap-2 border-t border-dashed border-emerald-200 pt-1.5 text-left">
          <span className="min-w-0 flex-1">
            {t.metadata.payment ? PAY_LABEL[t.metadata.payment.pay_type] : t.item_title} · {dayMonth(new Date(t.tx_date))} {timeOf(new Date(t.tx_date))} น.
          </span>
          <span className="font-bold">{baht(t.amount)}</span>
          <span className="font-semibold underline">แก้ไข/ยกเลิก</span>
        </button>
      ))}
      {more > 0 && (
        <button aria-expanded={expanded} onClick={() => togglePayHistory(cardId)} className="flex min-h-9 items-center justify-center gap-1 border-t border-dashed border-emerald-200 pt-1.5 text-center font-bold text-emerald-800">
          {expanded ? 'ซ่อนรายการเก่า' : `ดูประวัติการชำระทั้งหมด (อีก ${more} รายการ)`}
          <ChevronDown size={14} className={expanded ? 'rotate-180' : ''} />
        </button>
      )}
    </>
  )
}
