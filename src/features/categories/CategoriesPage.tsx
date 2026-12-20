import { ChevronRight, Lock, Plus } from 'lucide-react'
import { useState } from 'react'
import { Segmented } from '../../components/ui/controls'
import { Page } from '../../components/ui/Page'
import { CATEGORY_STYLE, PALETTE } from '../../lib/categories'
import { useData } from '../../store/data'
import { openSheet } from '../../store/ui'
import { EXPENSE_CATEGORIES, INCOME_CATEGORY, type Category, type CustomCategory } from '../../types/database'

export function CategoriesPage() {
  const categories = useData((s) => s.categories)
  const transactions = useData((s) => s.transactions)
  const [type, setType] = useState<CustomCategory['kind']>('out')
  const mine = categories.filter((c) => c.kind === type)
  const builtIn = (kind: CustomCategory['kind']): readonly Category[] => (kind === 'in' ? [INCOME_CATEGORY] : EXPENSE_CATEGORIES)
  const count = (kind: CustomCategory['kind']) => categories.filter((c) => c.kind === kind).length + builtIn(kind).length
  const add = () => openSheet({ kind: 'categoryForm', type })

  return (
    <Page
      title="หมวดหมู่"
      action={
        <button onClick={add} className="flex h-10 shrink-0 items-center gap-1 rounded-full bg-indigo-600 px-3.5 text-[13px] font-semibold text-white">
          <Plus size={15} /> เพิ่มหมวด
        </button>
      }
    >
      <Segmented
        label="ประเภทหมวด"
        value={type}
        onValue={setType}
        options={[
          { id: 'out', label: `รายจ่าย · ${count('out')}` },
          { id: 'in', label: `รายรับ · ${count('in')}` },
        ]}
      />
      <p className="text-xs leading-relaxed text-muted">ตั้งคำจับหมวดไว้ เวลาพิมพ์หรือพูดคำนั้น ระบบจะจัดเข้าหมวดให้เอง ใช้ได้ทั้งโหมด AI และโหมดพิมพ์</p>

      <section className="flex flex-col gap-1.5">
        <h2 className="text-xs font-bold text-slate-700">หมวดของฉัน · {mine.length}</h2>
        <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {mine.map((c) => {
            const used = transactions.filter((t) => t.category_id === c.id).length
            return (
              <button key={c.id} aria-label={`แก้ไขหมวด ${c.label}`} onClick={() => openSheet({ kind: 'categoryForm', id: c.id, type })} className="flex min-h-[60px] w-full items-center gap-3 px-3.5 py-2.5 text-left">
                <Initial label={c.label} colors={PALETTE[c.color] ?? PALETTE[0]} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-sm font-semibold">{c.label}</span>
                  <span className="truncate text-xs text-muted">
                    {c.keywords.length ? `คำจับ: ${c.keywords.slice(0, 3).join(', ')}${c.keywords.length > 3 ? ` +${c.keywords.length - 3}` : ''}` : 'ยังไม่มีคำจับหมวด'}
                    {used > 0 && ` · ${used} รายการ`}
                  </span>
                </span>
                <ChevronRight size={16} className="shrink-0 text-slate-400" />
              </button>
            )
          })}
          {mine.length === 0 && (
            <div className="flex flex-col items-center gap-1 px-3.5 py-4 text-center">
              <span className="text-sm font-semibold">ยังไม่มีหมวดของคุณ</span>
              <span className="text-xs text-muted">กด “เพิ่มหมวด” เพื่อสร้างหมวดที่ใช้บ่อย</span>
            </div>
          )}
          <button onClick={add} className="flex min-h-[52px] w-full items-center gap-3 px-3.5 py-2 text-left text-sm font-semibold text-indigo-700">
            <span className="grid size-9 shrink-0 place-items-center rounded-[10px] border-[1.5px] border-dashed border-indigo-300">
              <Plus size={16} />
            </span>
            {type === 'in' ? 'เพิ่มหมวดรายรับ' : 'เพิ่มหมวดรายจ่าย'}
          </button>
        </div>
      </section>

      <section className="flex flex-col gap-1.5">
        <h2 className="text-xs font-bold text-slate-700">หมวดเริ่มต้นของแอป</h2>
        <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {builtIn(type).map((c) => (
            <div key={c} className="flex min-h-[52px] items-center gap-3 px-3.5 py-2">
              <Initial label={CATEGORY_STYLE[c].label} colors={CATEGORY_STYLE[c]} />
              <span className="min-w-0 flex-1 text-sm font-semibold">{CATEGORY_STYLE[c].label}</span>
              <span className="flex shrink-0 items-center gap-1 text-[11px] text-muted">
                <Lock size={12} /> แก้ไม่ได้
              </span>
            </div>
          ))}
        </div>
      </section>
    </Page>
  )
}

const VOWEL_BEFORE = /^[เแโใไ]/

function Initial({ label, colors }: { label: string; colors: { fg: string; bg: string } }) {
  // "เดินทาง" → "ด": a leading vowel says little on its own.
  const letter = [...label.replace(VOWEL_BEFORE, '')][0] ?? label[0]
  return (
    <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-[10px] text-[15px] font-bold" style={{ color: colors.fg, background: colors.bg }}>
      {letter}
    </span>
  )
}
