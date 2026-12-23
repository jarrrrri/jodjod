import { Check, ChevronLeft, ChevronRight, Link2, Pin, Plus } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef } from 'react'
import type { CycleView } from '../../lib/billingCycle'
import type { CardView } from '../../lib/calculators'
import { carouselLabel } from '../../lib/cycleText'
import { openSheet, useUi } from '../../store/ui'

const STEP = 184 + 12 // card width plus the gap

const select = (card?: CardView) => card && useUi.setState({ cardId: card.id })

/** Swiping selects the card that stops at the left edge. Each card shows what is left of its latest bill (JJ-51). */
export function CardCarousel({
  cards,
  index,
  shared,
  cycleOf,
}: {
  cards: CardView[]
  index: number
  shared: (card: CardView) => boolean
  cycleOf: (card: CardView) => CycleView | undefined
}) {
  const track = useRef<HTMLDivElement>(null)
  const settle = useRef<number | undefined>(undefined)
  const shown = useRef(false)

  useLayoutEffect(() => {
    const el = track.current
    if (!el) return
    const still = !shown.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    shown.current = true
    if (Math.abs(el.scrollLeft - index * STEP) > 1) el.scrollTo({ left: index * STEP, behavior: still ? 'instant' : 'smooth' })
  }, [index])
  useEffect(() => () => window.clearTimeout(settle.current), [])

  function onScroll() {
    window.clearTimeout(settle.current)
    settle.current = window.setTimeout(() => {
      const el = track.current
      const card = el && cards[Math.max(0, Math.min(cards.length - 1, Math.round(el.scrollLeft / STEP)))]
      // No card when the last one was deleted while the scroll settled.
      if (card) select(card)
    }, 120)
  }

  return (
    <>
      {/* The right padding lets the last card reach the left edge too. */}
      <div ref={track} onScroll={onScroll} className="no-scrollbar flex shrink-0 snap-x snap-mandatory scroll-pl-8 gap-3 overflow-x-auto py-3 pr-[max(16px,calc(100%-324px))] pl-8">
        {cards.map((c, i) => (
          <button
            key={c.id}
            aria-pressed={i === index}
            aria-label={`ดูรายละเอียดบัตร ${c.card_name}`}
            onClick={() => select(c)}
            style={{ background: c.card_color }}
            className={`flex h-[114px] w-[184px] shrink-0 snap-start flex-col justify-between rounded-[14px] px-3 py-[11px] text-left text-white ${i === index ? 'ring-3 ring-indigo-300 ring-offset-3 ring-offset-page' : 'opacity-[0.72]'}`}
          >
            <span className="flex h-[22px] w-full items-center justify-between">
              <span className="flex items-center gap-1 text-[13px] font-bold">
                {c.bank_name === 'อื่นๆ' ? 'บัตรเครดิต' : c.bank_name}
                {shared(c) && <Link2 size={12} aria-label="ใช้วงเงินร่วม" className="opacity-85" />}
              </span>
              {c.is_pinned && (
                <span className="grid size-[22px] place-items-center rounded-full bg-white/20">
                  <Pin size={11} aria-label="ปักหมุดเป็นปุ่มด่วน" />
                </span>
              )}
            </span>
            <span className="h-[17px] w-6 rounded bg-white/30" />
            <span className="flex w-full flex-col">
              <span className="text-[11px] tracking-wider">•••• {c.last_four_digits}</span>
              <span className="flex items-baseline justify-between gap-1.5">
                <span className="truncate text-[13px] font-semibold">{c.card_name}</span>
                <BillLabel cycle={cycleOf(c)} />
              </span>
            </span>
          </button>
        ))}
        <button onClick={() => openSheet({ kind: 'cardForm' })} className="flex h-[114px] w-24 shrink-0 flex-col items-center justify-center gap-2 rounded-[14px] border-2 border-dashed border-indigo-300 bg-indigo-50/50 text-[13px] font-semibold text-indigo-700">
          <span className="grid size-10 place-items-center rounded-full bg-indigo-100">
            <Plus size={20} />
          </span>
          เพิ่มบัตรใหม่
        </button>
      </div>
      {cards.length > 1 && (
        <div className="flex shrink-0 items-center justify-center px-4 pb-1.5">
          <Arrow label="บัตรก่อนหน้า" disabled={index === 0} onClick={() => select(cards[index - 1])}>
            <ChevronLeft size={13} strokeWidth={3} />
          </Arrow>
          {cards.map((c, i) => (
            <button key={c.id} aria-label={`ไปที่บัตร ${c.card_name}`} aria-current={i === index} onClick={() => select(c)} className={`grid h-9 min-w-0 place-items-center ${i === index ? 'w-[26px]' : 'w-4'}`}>
              <span className={`h-1.5 rounded-full ${i === index ? 'w-[18px] bg-indigo-600' : 'w-1.5 bg-slate-300'}`} />
            </button>
          ))}
          <Arrow label="บัตรถัดไป" disabled={index === cards.length - 1} onClick={() => select(cards[index + 1])}>
            <ChevronRight size={13} strokeWidth={3} />
          </Arrow>
        </div>
      )}
    </>
  )
}

function BillLabel({ cycle }: { cycle?: CycleView }) {
  if (!cycle) return null
  return (
    <span className="flex shrink-0 items-center gap-0.5 text-xs font-semibold">
      {cycle.state === 'paid' && <Check size={13} strokeWidth={3} aria-hidden="true" className="text-emerald-300" />}
      {carouselLabel(cycle)}
    </span>
  )
}

function Arrow({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button aria-label={label} disabled={disabled} onClick={onClick} className="grid size-9 shrink-0 place-items-center text-slate-700 disabled:text-slate-300">
      <span className="grid size-6 place-items-center rounded-full border border-slate-200 bg-white">{children}</span>
    </button>
  )
}
