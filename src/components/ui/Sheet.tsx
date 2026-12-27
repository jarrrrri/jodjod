import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { closeSheet } from '../../store/ui'

interface Props {
  title: string
  subtitle?: ReactNode
  /** Picture before the title. */
  avatar?: ReactNode
  /** Extra button next to the close button. */
  action?: ReactNode
  /** false: no X, for a question answered with its own buttons. */
  closeButton?: boolean
  /** false: a tap outside does nothing (JJ-165, the slip summary). */
  backdropCloses?: boolean
  children: ReactNode
}

export function Sheet({ title, subtitle, avatar, action, closeButton = true, backdropCloses = true, children }: Props) {
  return (
    <div className="absolute inset-0 z-20">
      {backdropCloses ? (
        <button aria-label="ปิดหน้าต่าง" tabIndex={-1} className="absolute inset-0 size-full bg-slate-900/45" onClick={() => closeSheet()} />
      ) : (
        <div className="absolute inset-0 size-full bg-slate-900/45" />
      )}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="absolute inset-x-0 bottom-0 flex max-h-[92%] flex-col gap-3.5 overflow-y-auto rounded-t-3xl bg-white px-4 pt-2.5 pb-[max(20px,env(safe-area-inset-bottom))]"
      >
        <span className="h-1 w-10 shrink-0 self-center rounded-full bg-slate-300" />
        <div className="flex items-start gap-2">
          {avatar}
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2 className="text-lg font-bold break-words">{title}</h2>
            {subtitle && <div className="text-xs leading-relaxed text-muted">{subtitle}</div>}
          </div>
          {action}
          {closeButton && (
            <button aria-label="ปิด" className="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-700" onClick={() => closeSheet()}>
              <X size={18} />
            </button>
          )}
        </div>
        {children}
      </div>
    </div>
  )
}

/** "บนบัตร ▬ KTC Platinum" under a sheet title. */
export function OnCard({ label, card }: { label: string; card: { card_name: string; card_color: string } }) {
  return (
    <span className="flex items-center gap-1.5">
      {label} <CardSwatch color={card.card_color} />
      <span className="font-semibold text-slate-700">{card.card_name}</span>
    </span>
  )
}

export function CardSwatch({ color, className = 'h-[11px] w-4 rounded-[3px]' }: { color: string; className?: string }) {
  return <span className={`inline-block shrink-0 ${className}`} style={{ background: color }} />
}
