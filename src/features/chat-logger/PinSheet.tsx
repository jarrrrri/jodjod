import { Plus } from 'lucide-react'
import { Switch } from '../../components/ui/controls'
import { CardSwatch, Sheet } from '../../components/ui/Sheet'
import { baht } from '../../lib/format'
import { updateCard, useCardViews } from '../../store/data'
import { closeSheet, openSheet, useUi } from '../../store/ui'

export function PinSheet() {
  const cards = useCardViews()
  const payWith = useUi((s) => s.payWith)
  return (
    <Sheet title="เลือกบัตรด่วน" subtitle={`ปักหมุดบัตรที่ใช้บ่อยไว้หน้าแชท · ปักแล้ว ${cards.filter((c) => c.is_pinned).length} จาก ${cards.length} ใบ`}>
      {cards.length === 0 && <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-[13px] text-muted">ยังไม่มีบัตร เพิ่มใบแรกได้เลย</p>}
      <div className="flex flex-col gap-2">
        {cards.map((c) => {
          const active = c.id === payWith
          return (
            <div key={c.id} className={`flex items-center gap-2.5 rounded-2xl border-[1.5px] p-2.5 ${active ? 'border-indigo-500 bg-indigo-50/50' : 'border-slate-100'}`}>
              <CardSwatch color={c.card_color} className="h-[30px] w-11 rounded-md" />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-semibold">{c.card_name}</span>
                <span className="truncate text-[11px] text-muted">
                  •••• {c.last_four_digits} · ใช้ไป {baht(c.normal)}
                </span>
              </div>
              <button
                onClick={() => {
                  useUi.setState({ payWith: c.id })
                  closeSheet()
                }}
                className={`h-9 shrink-0 rounded-[10px] border border-indigo-200 px-2.5 text-xs font-semibold ${active ? 'bg-indigo-600 text-white' : 'text-indigo-700'}`}
              >
                {active ? 'กำลังใช้' : 'ใช้ครั้งนี้'}
              </button>
              <Switch on={c.is_pinned} label={`ปักหมุด ${c.card_name} เป็นปุ่มด่วนหน้าแชท`} onClick={() => void updateCard(c.id, { is_pinned: !c.is_pinned })} />
            </div>
          )
        })}
      </div>
      {cards.length > 0 && (
        <p className="text-xs leading-relaxed text-muted">สวิตช์ = แสดงเป็นปุ่มด่วนหน้าแชท · “ใช้ครั้งนี้” = เลือกบัตรนั้นโดยไม่ต้องปักหมุด</p>
      )}
      <button onClick={() => openSheet({ kind: 'cardForm' })} className="flex h-[46px] shrink-0 items-center justify-center gap-1.5 rounded-[14px] border-[1.5px] border-dashed border-indigo-300 bg-indigo-50/50 text-sm font-semibold text-indigo-700">
        <Plus size={15} /> เพิ่มบัตรใหม่
      </button>
      <button onClick={() => closeSheet()} className="h-12 shrink-0 rounded-[14px] bg-indigo-600 text-[15px] font-semibold text-white">
        เสร็จสิ้น
      </button>
    </Sheet>
  )
}
