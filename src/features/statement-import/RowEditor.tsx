import { Trash2, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Chip, ErrorNote, Field } from '../../components/ui/controls'
import { MoneyField } from '../../components/ui/MoneyField'
import { categoryStyle, customRef, type CategoryRef } from '../../lib/categories'
import { toNumber } from '../../lib/format'
import { FLAG_LABEL, type ImportRow } from '../../lib/statement/match'
import type { Statement } from '../../lib/statement/types'
import { useData } from '../../store/data'
import { EXPENSE_CATEGORIES } from '../../types/database'

const PAYMENT = 'payment'

/** Changes one row before it is saved. Lives inside the statement page, so nothing is saved yet. */
export function RowEditor({ row, statement, onClose, onSave, onRemove }: { row: ImportRow; statement: Statement | null; onClose: () => void; onSave: (row: ImportRow) => void; onRemove: () => void }) {
  const custom = useData((s) => s.categories)
  const [title, setTitle] = useState(row.title)
  const [amount, setAmount] = useState(String(row.amount))
  const [date, setDate] = useState(row.date)
  const [pick, setPick] = useState<CategoryRef | typeof PAYMENT>(row.payment ? PAYMENT : row.category)
  const [tried, setTried] = useState(false)
  const choices: CategoryRef[] = [...EXPENSE_CATEGORIES.map((category) => ({ category, category_id: null })), ...custom.filter((c) => c.kind === 'out').map(customRef)]
  const value = toNumber(amount)
  const valid = title.trim() !== '' && value > 0 && /^\d{4}-\d{2}-\d{2}$/.test(date)
  const same = (a: CategoryRef, b: CategoryRef | typeof PAYMENT) => b !== PAYMENT && a.category === b.category && (a.category_id ?? null) === (b.category_id ?? null)

  function save(e: FormEvent) {
    e.preventDefault()
    if (!valid) return setTried(true)
    const payment = pick === PAYMENT
    onSave({ ...row, title: title.trim(), amount: value, date, payment, category: payment ? row.category : pick, on: true })
  }

  return (
    <div className="absolute inset-0 z-40">
      <button aria-label="ปิดหน้าต่าง" tabIndex={-1} onClick={onClose} className="absolute inset-0 size-full bg-slate-900/45" />
      <form
        noValidate
        onSubmit={save}
        role="dialog"
        aria-modal="true"
        aria-labelledby="se-title"
        className="absolute inset-x-0 bottom-0 flex max-h-[92%] flex-col gap-3.5 overflow-y-auto rounded-t-3xl bg-white px-4 pt-2.5 pb-[max(18px,env(safe-area-inset-bottom))]"
      >
        <span className="h-1 w-10 shrink-0 self-center rounded-full bg-slate-300" />
        <div className="flex items-center justify-between gap-3">
          <h2 id="se-title" className="text-lg font-bold">
            แก้ไขรายการจาก Statement
          </h2>
          <button type="button" aria-label="ปิด" onClick={onClose} className="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-700">
            <X size={18} />
          </button>
        </div>
        <Field label="ชื่อรายการ" value={title} onValue={setTitle} />
        <div className="grid grid-cols-2 gap-3">
          <MoneyField label="ยอดเงิน (บาท)" value={amount} onValue={setAmount} />
          <Field label="วันที่" type="date" value={date} max={statement?.statementDate} onValue={setDate} />
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-slate-700">หมวด</span>
          <div className="flex flex-wrap gap-2">
            {choices.map((c) => {
              const style = categoryStyle(c, custom)
              return (
                <Chip key={c.category_id ?? c.category} active={same(c, pick)} colors={style} onClick={() => setPick(c)}>
                  {style.label}
                </Chip>
              )
            })}
            <Chip active={pick === PAYMENT} onClick={() => setPick(PAYMENT)}>
              ชำระบัตร
            </Chip>
          </div>
        </div>
        {row.flag && (
          <div className="rounded-xl bg-amber-50 px-3 py-2.5 text-xs leading-normal text-amber-900">
            {FLAG_LABEL[row.flag](row.flagRef)}
            {row.flag === 'pay'
              ? ' เพราะเป็นการจ่ายหนี้ ไม่ใช่การใช้จ่ายใหม่'
              : row.flag === 'converted'
                ? ' ยอดนี้นับเป็นค่างวดในรายการผ่อนแทน ถ้าบันทึกยอดเต็มด้วย ยอดจะถูกนับสองครั้ง'
                : ' ถ้าบันทึกซ้ำ ยอดจะถูกนับสองครั้ง'}
          </div>
        )}
        {tried && !valid && <ErrorNote>กรุณากรอกชื่อรายการ ยอดเงิน และวันที่</ErrorNote>}
        <div className="flex gap-2.5">
          <button type="button" onClick={onRemove} className="flex h-[50px] shrink-0 items-center gap-1.5 rounded-[14px] border border-rose-200 bg-rose-50 px-4 text-sm font-semibold text-rose-700">
            <Trash2 size={16} /> ลบออก
          </button>
          <button className="h-[50px] flex-1 rounded-[14px] bg-indigo-600 text-[15px] font-bold text-white">บันทึกการแก้ไข</button>
        </div>
      </form>
    </div>
  )
}
