// JJ-46: the one money input of the app. Commas appear while typing; leaving the field shows 2 decimals.
// Only the screen is formatted: focus and blur never call `onValue`, so a form only hears about real typing
// (WalletForm's `baseTouched` relies on that). Whatever the parent holds is read by `toNumber` as the same amount.
import { useId, useState, type InputHTMLAttributes } from 'react'
import { moneyBlur, moneyFocus, moneyTyping } from '../../lib/moneyFormat'

export interface MoneyInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'type' | 'defaultValue'> {
  value: string
  onValue: (value: string) => void
  /** A minus may be typed (editing a wallet). A minus already in the value is kept anyway. */
  allowMinus?: boolean
}

/** The bare input, for screens that draw their own box around it. */
export function MoneyInput({ value, onValue, allowMinus = false, onFocus, onBlur, inputMode = 'decimal', ...input }: MoneyInputProps) {
  // What the field shows while it has focus; null = not focused, show the value as when left.
  const [editing, setEditing] = useState<string | null>(null)
  // A value set from outside while focused (not by our own typing) replaces what is shown.
  const [seen, setSeen] = useState(value)
  if (value !== seen) {
    setSeen(value)
    if (editing !== null && value !== editing) setEditing(moneyFocus(value))
  }
  const shown = editing ?? moneyBlur(value)

  return (
    <input
      autoComplete="off"
      type="text"
      inputMode={inputMode}
      {...input}
      value={shown}
      onFocus={(e) => {
        setEditing(moneyFocus(value))
        onFocus?.(e)
      }}
      onBlur={(e) => {
        setEditing(null)
        onBlur?.(e)
      }}
      onChange={(e) => {
        const el = e.target
        const forward = (e.nativeEvent as InputEvent).inputType === 'deleteContentForward'
        const next = moneyTyping(shown, el.value, el.selectionStart ?? el.value.length, { allowMinus, forward })
        // Set on the element now, so the caret stays next to the same digit instead of jumping to the end.
        el.value = next.text
        try {
          el.setSelectionRange(next.caret, next.caret)
        } catch {
          // Some browsers refuse a selection on an input that is not shown.
        }
        setEditing(next.text)
        if (next.text !== shown) onValue(next.text)
      }}
    />
  )
}

interface MoneyFieldProps extends MoneyInputProps {
  label: string
}

/** `Field` for an amount in baht. */
export function MoneyField({ label, ...input }: MoneyFieldProps) {
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] font-semibold text-slate-700">
        {label}
      </label>
      <MoneyInput id={id} {...input} className="h-[46px] w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3.5 text-base placeholder:text-slate-400" />
    </div>
  )
}
