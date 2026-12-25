// JJ-46: the one money input of the app. Commas appear while typing; leaving the field shows 2 decimals.
// Only the screen is formatted: focus and blur never call `onValue`, so a form only hears about real typing
// (WalletForm's `baseTouched` relies on that). Whatever the parent holds is read by `toNumber` as the same amount.
import { useId, useLayoutEffect, useRef, useState, type InputHTMLAttributes } from 'react'
import { moneyBlur, moneyFocus, moneyTyping } from '../../lib/moneyFormat'

export interface MoneyInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'type' | 'defaultValue'> {
  value: string
  onValue: (value: string) => void
  /** A minus may be typed (editing a wallet). A minus already in the value is kept anyway. */
  allowMinus?: boolean
}

/** The bare input, for screens that draw their own box around it. */
export function MoneyInput({ value, onValue, allowMinus = false, onFocus, onBlur, onPointerDown, inputMode = 'decimal', ...input }: MoneyInputProps) {
  // What the field shows while it has focus; null = not focused, show the value as when left.
  const [editing, setEditing] = useState<string | null>(null)
  // A value set from outside while focused (not by our own typing) replaces what is shown.
  const [seen, setSeen] = useState(value)
  if (value !== seen) {
    setSeen(value)
    if (editing !== null && value !== editing) setEditing(moneyFocus(value))
  }
  const shown = editing ?? moneyBlur(value)
  const ref = useRef<HTMLInputElement>(null)
  // JJ-146: set when the whole field was selected at focus; the selection is applied again after React has
  // rendered the shorter text, because that render can reset the caret and the next typing would append.
  const reselect = useRef(false)
  // JJ-148: a pointer press just before focus means a click, which keeps the caret where it was put.
  const pressed = useRef(false)
  useLayoutEffect(() => {
    const el = ref.current
    if (!reselect.current || !el) return
    reselect.current = false
    if (document.activeElement !== el) return
    try {
      el.setSelectionRange(0, el.value.length)
    } catch {
      // Some browsers refuse a selection on an input that is not shown.
    }
  })

  return (
    <input
      autoComplete="off"
      type="text"
      inputMode={inputMode}
      {...input}
      ref={ref}
      value={shown}
      onPointerDown={(e) => {
        pressed.current = true
        onPointerDown?.(e)
      }}
      onFocus={(e) => {
        // JJ-106 / JJ-148: focus that does not come from a click (Tab, or Playwright's `fill`) selects the whole
        // field. Real Chromium resets the selection to 0,0 when focus lands, so it cannot be read here; and
        // dropping ".00" changes the text, which puts the caret at the end, so typing went after the old amount
        // (10,000 + "12500" → 1,000,012,500). Set the text here and select all of it.
        const el = e.target
        const text = moneyFocus(value)
        const all = !pressed.current && text !== ''
        pressed.current = false
        if (all) reselect.current = true
        if (el.value !== text) {
          el.value = text
          if (all) {
            try {
              el.setSelectionRange(0, text.length)
            } catch {
              // Some browsers refuse a selection on an input that is not shown.
            }
          }
        }
        setEditing(text)
        onFocus?.(e)
      }}
      onBlur={(e) => {
        pressed.current = false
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
