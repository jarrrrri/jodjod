import { ChevronDown, CircleCheck, Plus } from 'lucide-react'
import { useId, useState, type CSSProperties, type FormEvent } from 'react'
import { Chip } from '../../components/ui/controls'
import { CardSwatch } from '../../components/ui/Sheet'
import type { CategoryStyle } from '../../lib/categories'
import { baht, shortDate, timeOf } from '../../lib/format'
import type { SlipPayMethod } from './slipCaption'

export interface SlipChoice {
  id: string
  label: string
  active: boolean
  dot?: string
  colors?: { fg: string; bg: string }
  onPick: () => void
}

interface Props {
  amount: number
  date: Date
  payee?: string
  caption: string
  onCaption: (caption: string) => void
  category: Pick<CategoryStyle, 'label' | 'fg' | 'bg'>
  pay: Pick<SlipPayMethod, 'label' | 'color'>
  /** The category was picked by hand, not found in the text. */
  categoryPicked: boolean
  categories: SlipChoice[]
  onNewCategory: () => void
  payChoices: SlipChoice[]
  onSave: () => void
}

/** What was read from a clean slip, a caption to say what it was for, the category and what it was paid with (both can be changed), and the button that saves it into the chat. */
export function SlipResult({ amount, date, payee, caption, onCaption, category, pay, categoryPicked, categories, onNewCategory, payChoices, onSave }: Props) {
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
      <div className="flex flex-col gap-1 text-[13px]">
        <PickRow label={categoryPicked ? 'หมวด' : 'หมวดที่ตรวจพบ'} value={category.label} style={{ color: category.fg, background: category.bg }} choices={categories} onNew={onNewCategory} />
        <PickRow label="จ่ายด้วย" value={pay.label} dot={pay.color} choices={payChoices} />
      </div>
      <button type="submit" className="h-12 w-full rounded-2xl bg-emerald-700 text-[15px] font-bold text-white">
        บันทึกสลิปเข้าแชท
      </button>
    </form>
  )
}

/** A row with what is picked now. Tapping it shows the choices below; picking one closes them again. */
function PickRow({ label, value, dot, style, choices, onNew }: { label: string; value: string; dot?: string; style?: CSSProperties; choices: SlipChoice[]; onNew?: () => void }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className="flex flex-col gap-2">
      <button type="button" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center justify-between gap-2 text-left">
        <span className="shrink-0 text-muted">{label}</span>
        <span className={`flex min-w-0 items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold ${style ? '' : 'bg-slate-100 text-slate-700'}`} style={style}>
          {dot && <CardSwatch color={dot} className="size-2 rounded-full" />}
          <span className="truncate">{value}</span>
          <ChevronDown size={14} aria-hidden="true" className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
        </span>
      </button>
      {open && (
        <div id={id} role="group" aria-label={`เลือก${label === 'จ่ายด้วย' ? 'บัญชีหรือบัตรที่จ่าย' : 'หมวด'}`} className="flex flex-wrap gap-2 pb-2">
          {choices.map((c) => (
            <Chip
              key={c.id}
              active={c.active}
              colors={c.colors}
              onClick={() => {
                c.onPick()
                setOpen(false)
              }}
            >
              {c.dot && <CardSwatch color={c.dot} className="size-2 rounded-full" />}
              <span className="min-w-0 truncate">{c.label}</span>
            </Chip>
          ))}
          {onNew && (
            <button
              type="button"
              onClick={onNew}
              className="flex h-[38px] items-center gap-1 rounded-full border-[1.5px] border-dashed border-slate-400 px-3 text-[13px] font-semibold text-slate-700"
            >
              <Plus size={14} /> หมวดใหม่
            </button>
          )}
        </div>
      )}
    </div>
  )
}
