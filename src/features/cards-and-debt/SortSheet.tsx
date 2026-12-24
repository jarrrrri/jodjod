import { Menu } from 'lucide-react'
import { useState, type PointerEvent } from 'react'
import { PresetChip } from '../../components/ui/PresetChip'
import { CardSwatch, Sheet } from '../../components/ui/Sheet'
import type { CardView } from '../../lib/calculators'
import { baht, shortDate } from '../../lib/format'
import { reorderCards, useCardViews } from '../../store/data'
import { closeSheet } from '../../store/ui'

const ROW = 56
const STEP = ROW + 8 // row height plus the gap below it

const PRESETS: { label: string; compare: (a: CardView, b: CardView) => number }[] = [
  { label: 'ใกล้ครบกำหนดก่อน', compare: (a, b) => Number(a.remaining === 0) - Number(b.remaining === 0) || a.dueIn - b.dueIn },
  { label: 'ยอดค้างมากก่อน', compare: (a, b) => b.owed - a.owed },
  { label: 'ดอกเบี้ยสูงก่อน', compare: (a, b) => b.interest_rate - a.interest_rate || b.owed - a.owed },
  { label: 'ปักหมุดก่อน', compare: (a, b) => Number(b.is_pinned) - Number(a.is_pinned) },
]

export function SortSheet() {
  const cards = useCardViews()
  const [drag, setDrag] = useState<{ id: string; startY: number; dy: number } | null>(null)
  // The preset tapped last and the order it gave: a manual move or a failed save changes the order and clears the highlight.
  const [picked, setPicked] = useState<{ label: string; order: string } | null>(null)
  const order = cards.map((c) => c.id).join()
  const from = cards.findIndex((c) => c.id === drag?.id)
  const clamp = (i: number) => Math.max(0, Math.min(cards.length - 1, i))
  const to = drag ? clamp(from + Math.round(drag.dy / STEP)) : from

  function move(index: number, target: number) {
    const ids = cards.map((c) => c.id)
    ids.splice(clamp(target), 0, ...ids.splice(index, 1))
    void reorderCards(ids)
  }

  function offset(i: number) {
    if (!drag) return 0
    if (i === from) return drag.dy
    if (from < i && i <= to) return -STEP
    return to <= i && i < from ? STEP : 0
  }

  function onMove(e: PointerEvent) {
    if (!drag) return
    const dy = Math.max(-from * STEP - 20, Math.min((cards.length - 1 - from) * STEP + 20, e.clientY - drag.startY))
    setDrag({ ...drag, dy })
  }

  function pick(p: (typeof PRESETS)[number]) {
    const ids = [...cards].sort(p.compare).map((c) => c.id)
    setPicked({ label: p.label, order: ids.join() })
    void reorderCards(ids)
  }

  return (
    <Sheet title="จัดลำดับบัตร" subtitle="ใช้ลำดับนี้ทั้งหน้าบัตร ปุ่มด่วนในแชท และหน้าเลือกบัตร">
      <div className="flex flex-col gap-2">
        <span className="text-xs font-semibold text-slate-700">เรียงอัตโนมัติ</span>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <PresetChip key={p.label} label={p.label} selected={picked?.label === p.label && picked.order === order} onClick={() => pick(p)} />
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-xs font-semibold text-slate-700">หรือจัดเอง: แตะค้างที่ ☰ แล้วลากขึ้นลง</span>
        {cards.map((c, i) => {
          const dragging = c.id === drag?.id
          return (
            <div
              key={c.id}
              style={{ height: ROW, transform: `translateY(${offset(i)}px)` }}
              className={`relative flex shrink-0 items-center gap-2.5 rounded-[14px] border bg-white pr-1 pl-3 ${dragging ? 'z-10 border-indigo-300 shadow-xl' : 'border-slate-100'}`}
            >
              <span className="w-5 shrink-0 text-center text-[13px] font-bold text-slate-500">{i + 1}</span>
              <CardSwatch color={c.card_color} className="h-[22px] w-[34px] rounded-[5px]" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-semibold">{c.card_name}</span>
                <span className="truncate text-[11px] text-muted">
                  ครบกำหนด {shortDate(c.dueDate)} · ค้าง {baht(c.owed)}
                </span>
              </span>
              <button
                aria-label={`จัดลำดับ ${c.card_name} ลำดับที่ ${i + 1} ลากขึ้นลง หรือกดลูกศรบนแป้นพิมพ์`}
                onPointerDown={(e) => {
                  if (e.button !== 0 || drag) return
                  e.currentTarget.setPointerCapture(e.pointerId)
                  setDrag({ id: c.id, startY: e.clientY, dy: 0 })
                }}
                onPointerMove={onMove}
                onPointerUp={() => {
                  if (!drag) return
                  setDrag(null)
                  move(from, to)
                }}
                onPointerCancel={() => setDrag(null)}
                onKeyDown={(e) => {
                  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
                  e.preventDefault()
                  move(i, i + (e.key === 'ArrowUp' ? -1 : 1))
                }}
                className={`grid h-12 w-11 shrink-0 touch-none place-items-center rounded-[10px] ${dragging ? 'cursor-grabbing text-indigo-600' : 'text-slate-500'}`}
              >
                <Menu size={18} />
              </button>
            </div>
          )
        })}
      </div>
      <button onClick={() => closeSheet()} className="h-12 shrink-0 rounded-[14px] bg-indigo-600 text-[15px] font-semibold text-white">
        เสร็จสิ้น
      </button>
    </Sheet>
  )
}
