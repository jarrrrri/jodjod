import { X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { ErrorNote, Field } from '../../components/ui/controls'
import type { InstallmentView } from '../../lib/calculators'
import { baht } from '../../lib/format'
import { matchFor, type PlanRow } from '../../lib/statement/installments'

/**
 * Changes what happens to one plan before saving: add it as a new installment under a name the
 * user picks (ttb and UOB print codes), or pair it with an open installment of the card.
 */
export function PlanEditor({ row, choices, paidAfter, onClose, onSave }: {
  row: PlanRow
  choices: InstallmentView[]
  /** From `paidAfterStatement`: installments whose billed period was paid in the app from the statement day on (JJ-58). */
  paidAfter: ReadonlySet<string>
  onClose: () => void
  onSave: (row: PlanRow) => void
}) {
  const [pair, setPair] = useState<string | null>(row.inst?.id ?? null)
  const [mode, setMode] = useState<'new' | 'pair'>(row.inst ? 'pair' : 'new')
  const [name, setName] = useState(row.name)
  const [tried, setTried] = useState(false)
  // The paired one stays a choice even when closed, so the sheet shows what is chosen now.
  const list = row.inst && !choices.some((c) => c.id === row.inst!.id) ? [row.inst, ...choices] : choices
  const valid = mode === 'new' ? name.trim() !== '' : list.some((c) => c.id === pair)

  function save(e: FormEvent) {
    e.preventDefault()
    if (!valid) return setTried(true)
    const inst = mode === 'pair' ? (list.find((c) => c.id === pair) ?? null) : null
    onSave({ ...row, ...matchFor(row.plan, inst, paidAfter), name: mode === 'new' ? name.trim() : row.name })
  }

  const radio = (on: boolean) => (
    <span className={`grid size-[18px] shrink-0 place-items-center rounded-full border-2 ${on ? 'border-indigo-600' : 'border-slate-400'}`}>{on && <span className="size-2 rounded-full bg-indigo-600" />}</span>
  )

  return (
    <div className="absolute inset-0 z-40">
      <button aria-label="ปิดหน้าต่าง" tabIndex={-1} onClick={onClose} className="absolute inset-0 size-full bg-slate-900/45" />
      <form
        noValidate
        onSubmit={save}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pe-title"
        className="absolute inset-x-0 bottom-0 flex max-h-[92%] flex-col gap-3.5 overflow-y-auto rounded-t-3xl bg-white px-4 pt-2.5 pb-[max(18px,env(safe-area-inset-bottom))]"
      >
        <span className="h-1 w-10 shrink-0 self-center rounded-full bg-slate-300" />
        <div className="flex items-center justify-between gap-3">
          <h2 id="pe-title" className="text-lg font-bold">
            รายการผ่อนจาก Statement
          </h2>
          <button type="button" aria-label="ปิด" onClick={onClose} className="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-700">
            <X size={18} />
          </button>
        </div>
        <div className="flex flex-col gap-0.5 rounded-xl bg-slate-50 px-3 py-2.5">
          <span className="text-sm font-semibold break-words">{row.plan.name}</span>
          <span className="text-xs text-muted">
            {baht(row.plan.monthly)}/งวด · บิลนี้งวดที่ {row.plan.period}/{row.plan.of}
          </span>
        </div>
        <div role="radiogroup" aria-label="จะทำอะไรกับรายการผ่อนนี้" className="flex flex-col gap-2">
          <button type="button" role="radio" aria-checked={mode === 'new'} onClick={() => setMode('new')} className={`flex min-h-12 items-center gap-2.5 rounded-xl border px-3 py-2 text-left ${mode === 'new' ? 'border-indigo-500' : 'border-slate-200'}`}>
            {radio(mode === 'new')}
            <span className="text-sm font-semibold">เพิ่มเป็นรายการผ่อนใหม่</span>
          </button>
          {mode === 'new' && <Field label="ชื่อรายการผ่อน" placeholder="เช่น ทีวี, มือถือ" value={name} onValue={setName} />}
          <button type="button" role="radio" aria-checked={mode === 'pair'} onClick={() => setMode('pair')} className={`flex min-h-12 items-center gap-2.5 rounded-xl border px-3 py-2 text-left ${mode === 'pair' ? 'border-indigo-500' : 'border-slate-200'}`}>
            {radio(mode === 'pair')}
            <span className="text-sm font-semibold">จับคู่กับรายการที่มี</span>
          </button>
          {mode === 'pair' &&
            (list.length ? (
              <div role="radiogroup" aria-label="รายการผ่อนในบัตรนี้" className="flex flex-col gap-1.5 pl-2">
                {list.map((c) => (
                  <button key={c.id} type="button" role="radio" aria-checked={pair === c.id} onClick={() => setPair(c.id)} className={`flex min-h-12 items-center gap-2.5 rounded-xl border px-3 py-2 text-left ${pair === c.id ? 'border-indigo-500 bg-indigo-50/40' : 'border-slate-200'}`}>
                    {radio(pair === c.id)}
                    <span className="flex min-w-0 flex-col">
                      <span className="text-sm font-semibold break-words">{c.item_name}</span>
                      <span className="text-xs text-muted">
                        {baht(c.monthly_amount)}/งวด · จ่ายแล้ว {c.paid} จาก {c.total_months} งวด
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <span className="pl-2 text-xs text-muted">บัตรนี้ไม่มีรายการผ่อนที่ยังผ่อนอยู่ให้จับคู่</span>
            ))}
        </div>
        {tried && !valid && <ErrorNote>{mode === 'new' ? 'กรุณาตั้งชื่อรายการผ่อน' : 'เลือกรายการผ่อนที่จะจับคู่'}</ErrorNote>}
        <button className="h-[50px] shrink-0 rounded-[14px] bg-indigo-600 text-[15px] font-bold text-white">บันทึกการแก้ไข</button>
      </form>
    </div>
  )
}
