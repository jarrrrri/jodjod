import { Check, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { ErrorNote, Field, FormButtons, Segmented } from '../../components/ui/controls'
import { Sheet } from '../../components/ui/Sheet'
import { labelError, PALETTE } from '../../lib/categories'
import { addCategory, deleteCategory, updateCategory, useData } from '../../store/data'
import { closeSheet, openSheet } from '../../store/ui'
import type { CustomCategory } from '../../types/database'

const MAX_WORDS = 30
const MAX_WORD = 40

export function CategoryForm({ category, type, onCreated }: { category?: CustomCategory; type: CustomCategory['kind']; onCreated?: (id: string) => void }) {
  const categories = useData((s) => s.categories)
  const used = useData((s) => (category ? s.transactions.filter((t) => t.category_id === category.id).length : 0))
  const [kind, setKind] = useState(category?.kind ?? type)
  const [label, setLabel] = useState(category?.label ?? '')
  const [color, setColor] = useState(category?.color ?? categories.length % PALETTE.length)
  const [keywords, setKeywords] = useState(category?.keywords ?? [])
  const [word, setWord] = useState('')
  const [tried, setTried] = useState(false)
  const error = labelError(label, categories, category?.id)
  const income = kind === 'in'

  /** The list with what is typed in the box added. */
  function withTyped() {
    const words = [...keywords]
    for (const w of word.split(',').map((x) => x.trim().slice(0, MAX_WORD))) {
      if (w && words.length < MAX_WORDS && !words.some((x) => x.toLowerCase() === w.toLowerCase())) words.push(w)
    }
    return words
  }
  function addWord() {
    setKeywords(withTyped())
    setWord('')
  }

  function save(e: FormEvent) {
    e.preventDefault()
    if (error) return setTried(true)
    const item = { label: label.trim(), kind, color, keywords: withTyped() }
    closeSheet()
    if (category) void updateCategory(category.id, item)
    else {
      const id = addCategory(item)
      onCreated?.(id)
    }
  }

  const remove =
    category &&
    (() =>
      openSheet({
        kind: 'confirm',
        title: `ลบหมวด “${category.label}”?`,
        body: `${used ? `${used} รายการในหมวดนี้จะย้ายไปอยู่หมวด “${category.kind === 'in' ? 'รายรับ' : 'อื่นๆ'}” ยอดเงินไม่เปลี่ยน` : 'ยังไม่มีรายการในหมวดนี้ ลบได้เลย'} ลบแล้วกู้คืนไม่ได้`,
        yes: 'ลบเลย',
        closes: 1,
        onYes: () => void deleteCategory(category.id),
      }))

  const colors = PALETTE[color] ?? PALETTE[0]
  return (
    <Sheet
      title={category ? 'แก้ไขหมวด' : income ? 'เพิ่มหมวดรายรับ' : 'เพิ่มหมวดรายจ่าย'}
      subtitle={category ? 'การแก้ไขมีผลกับรายการเดิมในหมวดนี้ด้วย' : 'หมวดใหม่จะขึ้นในตัวเลือกหมวดและกราฟสรุป'}
    >
      <form noValidate onSubmit={save} className="flex flex-col gap-3.5">
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-semibold text-slate-700">ประเภท</span>
          <Segmented
            label="ประเภทหมวด"
            value={kind}
            disabled={used > 0}
            onValue={setKind}
            options={[
              { id: 'out', label: 'รายจ่าย' },
              { id: 'in', label: 'รายรับ' },
            ]}
          />
          {used > 0 && <span className="text-xs text-muted">เปลี่ยนประเภทไม่ได้ เพราะมี {used} รายการอยู่ในหมวดนี้</span>}
        </div>
        <Field label="ชื่อหมวด" maxLength={20} placeholder={income ? 'เช่น ฟรีแลนซ์, ขายของออนไลน์' : 'เช่น สัตว์เลี้ยง, ค่าเทอมลูก'} value={label} onValue={setLabel} />
        {tried && error && <ErrorNote>{error}</ErrorNote>}

        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-slate-700">สี</span>
          <div role="radiogroup" aria-label="สีของหมวด" className="flex flex-wrap gap-1.5">
            {PALETTE.map((p, i) => (
              <button key={p.name} type="button" role="radio" aria-checked={color === i} aria-label={`สี${p.name}`} onClick={() => setColor(i)} className="size-[38px] rounded-full border-2 p-[3px]" style={{ borderColor: color === i ? p.fg : 'transparent' }}>
                <span className="grid size-full place-items-center rounded-full text-white" style={{ background: p.pie }}>
                  {color === i && <Check size={14} strokeWidth={3.5} />}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <Field
                label="คำจับหมวด (ไม่บังคับ)"
                placeholder={income ? 'เช่น งานนอก, ขายของ' : 'เช่น แมว, ทรายแมว'}
                value={word}
                onValue={setWord}
                onKeyDown={(e) => {
                  if ((e.key !== 'Enter' && e.key !== ',') || e.nativeEvent.isComposing || !word.trim()) return
                  e.preventDefault()
                  addWord()
                }}
              />
            </div>
            <button type="button" onClick={addWord} className="h-[46px] shrink-0 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 text-[13px] font-bold text-indigo-700">
              เพิ่มคำ
            </button>
          </div>
          {keywords.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {keywords.map((w) => (
                <span key={w} className="flex h-8 max-w-full items-center rounded-full bg-slate-100 pr-0.5 pl-3 text-[13px] font-semibold text-slate-700">
                  <span className="truncate">{w}</span>
                  <button type="button" aria-label={`ลบคำ ${w}`} onClick={() => setKeywords(keywords.filter((x) => x !== w))} className="grid size-7 shrink-0 place-items-center rounded-full text-slate-500">
                    <X size={13} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <span className="text-xs leading-normal text-muted">พิมพ์หรือพูดคำเหล่านี้ ระบบจะจัดเข้าหมวดนี้ให้อัตโนมัติ</span>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-muted">ตัวอย่างในแชท</span>
          <div className="flex items-center justify-between gap-2.5 rounded-[14px] border border-slate-200 bg-slate-50 px-3.5 py-3">
            <div className="flex min-w-0 flex-col items-start gap-1">
              <span className="max-w-full truncate text-sm font-semibold">{keywords[0] || word.trim() || (income ? 'งานนอก' : 'รายการ')}</span>
              <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ color: colors.fg, background: colors.bg }}>
                {label.trim() || 'ชื่อหมวด'}
              </span>
            </div>
            <span className={`shrink-0 text-[15px] font-bold ${income ? 'text-emerald-700' : ''}`}>{income ? '+฿1,500' : '−฿120'}</span>
          </div>
        </div>
        <FormButtons saveLabel={category ? 'บันทึกการแก้ไข' : onCreated ? 'สร้างและเลือกหมวดนี้' : 'สร้างหมวด'} onDelete={remove} />
      </form>
    </Sheet>
  )
}
