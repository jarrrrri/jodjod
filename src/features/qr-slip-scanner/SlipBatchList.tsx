// JJ-118: the list shown in the attach sheet after several slips were read. Nothing is saved until the button is tapped.
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { categoryStyle } from '../../lib/categories'
import { baht, shortDate } from '../../lib/format'
import { useUi } from '../../store/ui'
import type { BatchItem } from './slipBatch'
import { hasPayChoices, slipTarget, slipTitle, type SlipData, type SlipPicked } from './slipCaption'
import { PayRemark } from './PayRemark'
import { SlipPicks } from './SlipPicks'

export interface BatchRowState {
  item: BatchItem
  /** Already in the chat: saved from the list or finished in the form. */
  saved: boolean
  ticked: boolean
  /** Category and payment changed by hand. */
  picked: SlipPicked
}

const NOTE = { duplicate: 'บันทึกไปแล้ว หรือซ้ำกับสลิปก่อนหน้า', failed: 'อ่านรูปนี้ไม่ได้', needsForm: 'ข้อมูลไม่ครบ ต้องตรวจในฟอร์ม' } as const

/** The rows and the save button. Pure: the sheet owns the state. */
export function SlipBatchList({
  rows,
  data,
  onToggle,
  onPick,
  onForm,
  onSave,
}: {
  rows: BatchRowState[]
  data: SlipData
  onToggle: (index: number) => void
  onPick: (index: number, change: SlipPicked) => void
  onForm: (index: number) => void
  onSave: () => void
}) {
  const count = rows.filter((r) => r.ticked && !r.saved).length
  // JJ-165: once, above save, only when some row can still be changed.
  const remark = rows.some((r) => r.item.status === 'ready' && !r.saved) && hasPayChoices(data)
  return (
    <div className="flex flex-col gap-2.5">
      <ul className="flex flex-col gap-2">
        {rows.map(({ item, saved, ticked, picked }, i) => {
          const { slip, status } = item
          const can = status === 'ready' && !saved
          const title = slip ? slipTitle('', slip.payee) : ''
          const target = slip && slipTarget(slip, title, picked, data)
          const cat = target && categoryStyle(target.category, data.custom)
          const pay = target?.pay
          return (
            <li key={i} className="flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-white p-3">
              <input
                type="checkbox"
                aria-label={`เลือกสลิปที่ ${i + 1}`}
                checked={can && ticked}
                disabled={!can}
                onChange={() => onToggle(i)}
                className="mt-1 size-4 shrink-0 accent-indigo-600"
              />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-[13px]">
                {slip && status !== 'failed' ? (
                  <>
                    <span className="flex justify-between gap-2 font-bold">
                      <span className="truncate">{title}</span>
                      {slip.amount !== undefined && <span className="shrink-0">{baht(slip.amount)}</span>}
                    </span>
                    <span className="text-[11px] text-muted">{slip.date ? shortDate(slip.date) : 'ไม่พบวันที่'}</span>
                    {can ? (
                      <div role="group" aria-label={`หมวดและบัญชีของสลิปที่ ${i + 1}`} className="mt-1">
                        <SlipPicks slip={slip} title={title} picked={picked} data={data} onPick={(change) => onPick(i, change)} />
                      </div>
                    ) : (
                      cat && pay && status !== 'duplicate' && (
                        <span className="flex gap-2 text-[11px]">
                          <span style={{ color: cat.fg }}>{cat.label}</span>
                          <span style={{ color: pay.color }}>{pay.label}</span>
                        </span>
                      )
                    )}
                  </>
                ) : (
                  <span className="font-bold">สลิปที่ {i + 1}</span>
                )}
                {saved ? (
                  <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                    <CheckCircle2 size={13} /> บันทึกแล้ว
                  </span>
                ) : (
                  status !== 'ready' && (
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                      <AlertTriangle size={13} /> {NOTE[status]}
                    </span>
                  )
                )}
                {status === 'needsForm' && !saved && (
                  <button type="button" onClick={() => onForm(i)} className="mt-1 self-start rounded-lg bg-indigo-50 px-2.5 py-1 text-[12px] font-bold text-indigo-700">
                    กรอกเพิ่ม
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {remark && <PayRemark many />}
      <button
        type="button"
        disabled={count === 0}
        onClick={onSave}
        className="w-full rounded-2xl bg-indigo-600 py-3 text-sm font-bold text-white disabled:bg-slate-300"
      >
        {count > 0 ? `บันทึก ${count} สลิป` : 'ไม่ได้เลือกสลิป'}
      </button>
    </div>
  )
}

/** The progress line while the batch is read. */
export function BatchProgress() {
  const batch = useUi((s) => s.slipBatch)
  const progress = useUi((s) => s.slipProgress)
  if (!batch) return null
  return (
    <span role="status" className="text-xs font-semibold text-slate-600">
      กำลังอ่านสลิป {batch.index}/{batch.total}
      {progress ? ` ${progress}%` : ''}
    </span>
  )
}
