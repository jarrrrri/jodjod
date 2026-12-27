import { CircleCheck } from 'lucide-react'
import type { FormEvent, ReactNode } from 'react'
import { baht, shortDate, timeOf } from '../../lib/format'

interface Props {
  amount: number
  date: Date
  payee?: string
  caption: string
  onCaption: (caption: string) => void
  /** The category and payment rows (`SlipPicks`). */
  picks: ReactNode
  /** JJ-165: the note to check the paying account, right under the picks. */
  remark?: ReactNode
  onSave: () => void
}

/** What was read from a clean slip, a caption to say what it was for, the category and what it was paid with (both can be changed), and the button that saves it into the chat. */
export function SlipResult({ amount, date, payee, caption, onCaption, picks, remark, onSave }: Props) {
  function submit(e: FormEvent) {
    e.preventDefault()
    onSave()
  }
  const rows: [string, string][] = [
    ['ยอดเงิน', baht(amount)],
    ['วันที่', shortDate(date)],
    ['เวลา', timeOf(date)],
    ...(payee ? [['ผู้รับ', payee] as [string, string]] : []),
  ]
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-3">
        <div className="flex flex-col gap-0.5">
          <span className="text-xs font-semibold text-emerald-700">โอนเงินสำเร็จ</span>
          <span className="text-xl font-bold tabular-nums">{baht(amount)}</span>
          <span className="text-xs text-muted">
            {shortDate(date)} · {timeOf(date)}
          </span>
        </div>
        <div className="flex flex-col gap-1.5 rounded-xl bg-emerald-50 p-2.5">
          <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
            <CircleCheck size={14} aria-hidden="true" />
            อ่านสลิปสำเร็จ
          </span>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]">
            {rows.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-muted">{label}</dt>
                <dd className="min-w-0 text-right font-semibold break-words">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="slip-caption" className="text-xs font-semibold text-muted">
          คำอธิบายรายการ
        </label>
        <input
          id="slip-caption"
          value={caption}
          onChange={(e) => onCaption(e.target.value)}
          placeholder="เช่น อันนี้ค่าช็อป"
          autoComplete="off"
          className="h-11 rounded-xl border border-slate-200 px-3 text-[15px]"
        />
      </div>
      {picks}
      {remark}
      <button type="submit" className="h-12 w-full rounded-2xl bg-emerald-700 text-[15px] font-bold text-white">
        บันทึกสลิปเข้าแชท
      </button>
    </form>
  )
}
