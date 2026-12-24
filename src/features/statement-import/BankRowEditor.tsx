import { X } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Chip, ErrorNote, Field } from '../../components/ui/controls'
import type { BankRow } from '../../lib/bankStatement/match'
import { openingChoice, type SaveAs } from '../../lib/bankStatement/review'
import { categoryStyle, customRef, type CategoryRef } from '../../lib/categories'
import { dayMonth, signed } from '../../lib/format'
import { useData } from '../../store/data'
import { EXPENSE_CATEGORIES, INCOME_CATEGORY, type Account, type CreditCard } from '../../types/database'

interface Props {
  row: BankRow
  /** The other wallets in use. */
  wallets: Account[]
  cards: CreditCard[]
  onClose: () => void
  onSave: (row: BankRow) => void
}

/** How one bank row is saved: its name, and income/spending with a category, a transfer between wallets, or a card's bill. The amount and day are the bank's. */
export function BankRowEditor({ row, wallets, cards, onClose, onSave }: Props) {
  const custom = useData((s) => s.categories)
  const [title, setTitle] = useState(row.title)
  const plain: SaveAs = row.income ? 'in' : 'out'
  const [as, setAs] = useState<SaveAs>(() => {
    const first = openingChoice(row)
    // No other wallet, or no card, to choose from.
    return (first === 'xfer' && !wallets.length) || (first === 'card' && !cards.length) ? plain : first
  })
  const [category, setCategory] = useState<CategoryRef>(row.category)
  const [walletId, setWalletId] = useState(row.toWalletId)
  const [cardId, setCardId] = useState(row.cardId)
  const [tried, setTried] = useState(false)
  const builtIn: readonly CategoryRef['category'][] = row.income ? [INCOME_CATEGORY] : EXPENSE_CATEGORIES
  const categories: CategoryRef[] = [...builtIn.map((c) => ({ category: c, category_id: null })), ...custom.filter((c) => c.kind === plain).map(customRef)]
  const problem = !title.trim() ? 'กรุณากรอกชื่อรายการ' : as === 'xfer' && !walletId ? 'เลือกบัญชีที่โอน' : as === 'card' && !cardId ? 'เลือกบัตรที่จ่าย' : null

  function save(e: FormEvent) {
    e.preventDefault()
    if (problem) return setTried(true)
    // Answered: no longer "may be a transfer / a card's bill". A possible duplicate stays one.
    const flag = row.flag === 'dup' ? row.flag : undefined
    onSave({ ...row, flag, flagRef: flag && row.flagRef, title: title.trim(), category, toWalletId: as === 'xfer' ? walletId : null, cardId: as === 'card' ? cardId : null, on: true })
  }

  return (
    <div className="absolute inset-0 z-40">
      <button aria-label="ปิดหน้าต่าง" tabIndex={-1} onClick={onClose} className="absolute inset-0 size-full bg-slate-900/45" />
      <form
        noValidate
        onSubmit={save}
        role="dialog"
        aria-modal="true"
        aria-labelledby="be-title"
        className="absolute inset-x-0 bottom-0 flex max-h-[92%] flex-col gap-3.5 overflow-y-auto rounded-t-3xl bg-white px-4 pt-2.5 pb-[max(18px,env(safe-area-inset-bottom))]"
      >
        <span className="h-1 w-10 shrink-0 self-center rounded-full bg-slate-300" />
        <div className="flex items-center justify-between gap-3">
          <span className="flex min-w-0 flex-col gap-px">
            <h2 id="be-title" className="text-lg font-bold">
              แก้ไขรายการจาก Statement
            </h2>
            <span className="text-xs text-muted">
              {dayMonth(new Date(`${row.date}T12:00:00`))} · {signed(row.income ? row.amount : -row.amount)}
            </span>
          </span>
          <button type="button" aria-label="ปิด" onClick={onClose} className="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-700">
            <X size={18} />
          </button>
        </div>
        <Field label="ชื่อรายการ" value={title} onValue={setTitle} />
        <Choices label="บันทึกเป็น">
          <Chip active={as === plain} onClick={() => setAs(plain)}>
            {row.income ? 'รายรับ' : 'รายจ่าย'}
          </Chip>
          {wallets.length > 0 && (
            <Chip active={as === 'xfer'} onClick={() => setAs('xfer')}>
              โอนระหว่างบัญชีตัวเอง
            </Chip>
          )}
          {!row.income && cards.length > 0 && (
            <Chip active={as === 'card'} onClick={() => setAs('card')}>
              ชำระบัตร
            </Chip>
          )}
        </Choices>
        {as === plain && (
          <Choices label="หมวด">
            {categories.map((c) => {
              const style = categoryStyle(c, custom)
              return (
                <Chip key={c.category_id ?? c.category} active={c.category === category.category && (c.category_id ?? null) === (category.category_id ?? null)} colors={style} onClick={() => setCategory(c)}>
                  {style.label}
                </Chip>
              )
            })}
          </Choices>
        )}
        {as === 'xfer' && (
          <Choices label={row.income ? 'โอนมาจาก' : 'โอนไป'}>
            {wallets.map((w) => (
              <Chip key={w.id} active={w.id === walletId} onClick={() => setWalletId(w.id)}>
                <span className="min-w-0 truncate">{w.name}</span>
              </Chip>
            ))}
          </Choices>
        )}
        {as === 'card' && (
          <Choices label="บัตรที่จ่าย">
            {cards.map((c) => (
              <Chip key={c.id} active={c.id === cardId} onClick={() => setCardId(c.id)}>
                <span className="min-w-0 truncate">{c.card_name}</span>
              </Chip>
            ))}
          </Choices>
        )}
        {row.flag === 'dup' && <div className="rounded-xl bg-amber-50 px-3 py-2.5 text-xs leading-normal text-amber-900">อาจบันทึกไว้แล้ว{row.flagRef && `: ${row.flagRef}`} ถ้าบันทึกซ้ำ ยอดจะถูกนับสองครั้ง</div>}
        {tried && problem && <ErrorNote>{problem}</ErrorNote>}
        <button className="h-[50px] shrink-0 rounded-[14px] bg-indigo-600 text-[15px] font-bold text-white">บันทึกการแก้ไข</button>
      </form>
    </div>
  )
}

function Choices({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      <span className="text-[13px] font-semibold text-slate-700">{label}</span>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  )
}
