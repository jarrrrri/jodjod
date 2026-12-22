import { Trash2 } from 'lucide-react'
import { useId, type InputHTMLAttributes, type ReactNode } from 'react'

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  label: string
  value: string
  onValue: (value: string) => void
}

export function Field({ label, onValue, ...input }: FieldProps) {
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] font-semibold text-slate-700">
        {label}
      </label>
      <input
        id={id}
        autoComplete="off"
        {...input}
        onChange={(e) => onValue(e.target.value)}
        className="h-[46px] w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3.5 text-base placeholder:text-slate-400"
      />
    </div>
  )
}

export const moneyOnly = (text: string) => text.replace(/[^0-9.,]/g, '')
export const digitsOnly = (text: string, max: number) => text.replace(/[^0-9]/g, '').slice(0, max)

export function Chip({ active, onClick, children, colors }: { active: boolean; onClick: () => void; children: ReactNode; colors?: { fg: string; bg: string } }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      style={active && colors ? { color: colors.fg, background: colors.bg, borderColor: colors.fg } : undefined}
      className={`flex h-[38px] max-w-full items-center gap-1.5 rounded-full border-[1.5px] px-3 text-[13px] font-semibold whitespace-nowrap ${
        active ? 'border-indigo-500 bg-indigo-50 text-indigo-800' : 'border-slate-200 bg-white text-slate-700'
      }`}
    >
      {children}
    </button>
  )
}

export function Switch({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onClick}
      className={`flex h-7 w-[46px] shrink-0 rounded-full p-[3px] transition-colors ${on ? 'justify-end bg-indigo-600' : 'justify-start bg-slate-300'}`}
    >
      <span className="size-[22px] rounded-full bg-white shadow" />
    </button>
  )
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="rounded-xl bg-rose-50 px-3 py-2.5 text-[13px] leading-relaxed text-rose-700">
      {children}
    </div>
  )
}

/** Save button of a form, with a delete button when editing. */
export function FormButtons({ saveLabel, onDelete }: { saveLabel: string; onDelete?: () => void }) {
  return (
    <div className="flex gap-2.5">
      {onDelete && (
        <button type="button" onClick={onDelete} className="flex h-[50px] shrink-0 items-center gap-1.5 rounded-[14px] border border-rose-200 bg-rose-50 px-4 text-sm font-semibold text-rose-700">
          <Trash2 size={15} /> ลบ
        </button>
      )}
      <button type="submit" className="h-[50px] flex-1 rounded-[14px] bg-indigo-600 text-[15px] font-semibold text-white">
        {saveLabel}
      </button>
    </div>
  )
}

export function ProgressBar({ percent, className }: { percent: number; className: string }) {
  return (
    <div className={`h-2 w-full overflow-hidden rounded-full ${className}`}>
      <div className="h-full rounded-full bg-current" style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
    </div>
  )
}

export function Segmented<T extends string>({ label, options, value, disabled, onValue }: { label: string; options: { id: T; label: string }[]; value: T; disabled?: boolean; onValue: (value: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid shrink-0 auto-cols-fr grid-flow-col gap-1 rounded-xl bg-slate-200/70 p-1">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          disabled={disabled && value !== o.id}
          onClick={() => onValue(o.id)}
          className={`h-[38px] rounded-[9px] text-[13px] font-bold disabled:opacity-50 ${value === o.id ? 'bg-white shadow-sm' : 'text-muted'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
