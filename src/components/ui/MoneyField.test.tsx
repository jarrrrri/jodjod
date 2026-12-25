// JJ-46: the money input formats only what is shown. Focus and blur never tell the form; typing does.
// No browser here: React's useState is swapped for a tiny store, and the input's handlers are called by hand.
import type { InputHTMLAttributes, ReactElement } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const hooks = vi.hoisted(() => ({ slots: [] as unknown[], i: 0, effect: null as (() => void) | null }))
vi.mock('react', async (original) => {
  const real = await original<typeof import('react')>()
  return {
    ...real,
    useState: (init: unknown) => {
      const i = hooks.i++
      if (!(i in hooks.slots)) hooks.slots[i] = typeof init === 'function' ? (init as () => unknown)() : init
      return [hooks.slots[i], (v: unknown) => (hooks.slots[i] = v)]
    },
    useRef: (init: unknown) => {
      const i = hooks.i++
      if (!(i in hooks.slots)) hooks.slots[i] = { current: init }
      return hooks.slots[i]
    },
    // The layout effect runs after each render, as React does; `hooks.effect` is the last one given.
    useLayoutEffect: (fn: () => void) => {
      hooks.effect = fn
    },
  }
})

const { MoneyInput } = await import('./MoneyField')
type Props = Parameters<typeof MoneyInput>[0]
type Input = ReactElement<InputHTMLAttributes<HTMLInputElement>>

/** Renders until the state settles, as React does after a set during render. */
function render(props: Props): Input {
  let el: Input
  let before: string
  do {
    before = JSON.stringify(hooks.slots)
    hooks.i = 0
    el = MoneyInput(props) as Input
  } while (JSON.stringify(hooks.slots) !== before)
  return el
}
/** The browser changed the field to `value` with the caret at `caret` (default: the end). */
function change(el: Input, value: string, caret = value.length, inputType = 'insertText') {
  const target = { value, selectionStart: caret, setSelectionRange: vi.fn() }
  el.props.onChange!({ target, nativeEvent: { inputType } } as never)
  return target
}

/** A focus event on a field showing `value`, with `start`–`end` selected (default: caret at the start). */
function focusEvent(value = '', start = 0, end = start) {
  const target = { value, selectionStart: start, selectionEnd: end, setSelectionRange: vi.fn() }
  return { target }
}

beforeEach(() => {
  hooks.slots = []
  hooks.effect = null
})

describe('MoneyInput', () => {
  it('shows a value set by code with 2 decimals, and empty as empty', () => {
    expect(render({ value: '100000', onValue: () => {} }).props.value).toBe('100,000.00')
    hooks.slots = []
    expect(render({ value: '', onValue: () => {} }).props.value).toBe('')
    hooks.slots = []
    expect(render({ value: '-500', onValue: () => {} }).props.value).toBe('-500.00')
  })

  it('keeps the decimal keypad and a text type', () => {
    const el = render({ value: '', onValue: () => {} })
    expect(el.props).toMatchObject({ type: 'text', inputMode: 'decimal', autoComplete: 'off' })
    hooks.slots = []
    expect(render({ value: '', onValue: () => {}, inputMode: 'text' }).props.inputMode).toBe('text')
  })

  it('hides .00 on focus and puts it back on blur, without telling the form', () => {
    const onValue = vi.fn()
    const props = { value: '1000', onValue }
    let el = render(props)
    expect(el.props.value).toBe('1,000.00')
    el.props.onFocus!(focusEvent() as never)
    el = render(props)
    expect(el.props.value).toBe('1,000')
    el.props.onBlur!({} as never)
    expect(render(props).props.value).toBe('1,000.00')
    expect(onValue).not.toHaveBeenCalled()
  })

  it('keeps real satang on focus', () => {
    const props = { value: '1000.5', onValue: () => {} }
    render(props).props.onFocus!(focusEvent() as never)
    expect(render(props).props.value).toBe('1,000.50')
  })

  it('formats what is typed, tells the form, and puts the caret back', () => {
    const onValue = vi.fn()
    let props: Props = { value: '', onValue }
    let el = render(props)
    el.props.onFocus!(focusEvent() as never)
    el = render(props)
    for (const [typed, shown] of [['2', '2'], ['22', '22'], ['220', '220'], ['2200', '2,200']]) {
      const target = change(el, typed)
      expect(target.value).toBe(shown)
      expect(target.setSelectionRange).toHaveBeenCalledWith(shown.length, shown.length)
      expect(onValue).toHaveBeenLastCalledWith(shown)
      props = { value: shown, onValue }
      el = render(props)
      expect(el.props.value).toBe(shown)
    }
    el.props.onBlur!({} as never)
    expect(render(props).props.value).toBe('2,200.00')
    expect(onValue).toHaveBeenCalledTimes(4)
  })

  it('does not tell the form about a key that changes nothing', () => {
    const onValue = vi.fn()
    const props = { value: '1.50', onValue }
    render(props).props.onFocus!(focusEvent() as never)
    const target = change(render(props), '1.509')
    expect(target.value).toBe('1.50')
    expect(onValue).not.toHaveBeenCalled()
  })

  it('takes the digit before a comma on Backspace, and the one after on Delete', () => {
    const onValue = vi.fn()
    const props = { value: '2200', onValue }
    render(props).props.onFocus!(focusEvent() as never)
    // "2,|200": Backspace took the comma, so the browser shows "2200" with the caret after the 2.
    expect(change(render(props), '2200', 1, 'deleteContentBackward').value).toBe('200')
    hooks.slots = []
    render(props).props.onFocus!(focusEvent() as never)
    expect(change(render(props), '2200', 1, 'deleteContentForward').value).toBe('200')
  })

  it('lets a minus be typed only when allowed, and keeps a saved one', () => {
    const onValue = vi.fn()
    change(render({ value: '', onValue }), '-')
    expect(onValue).not.toHaveBeenCalled()
    hooks.slots = []
    change(render({ value: '', onValue, allowMinus: true }), '-')
    expect(onValue).toHaveBeenLastCalledWith('-')
    hooks.slots = []
    const props = { value: '-500', onValue }
    render(props).props.onFocus!(focusEvent() as never)
    change(render(props), '-5000')
    expect(onValue).toHaveBeenLastCalledWith('-5,000')
  })

  it('shows a value the form sets while the field has focus (quick amount, shared limit)', () => {
    const onValue = vi.fn()
    render({ value: '12', onValue }).props.onFocus!(focusEvent() as never)
    expect(render({ value: '5000', onValue }).props.value).toBe('5,000')
    expect(onValue).not.toHaveBeenCalled()
  })

  // JJ-106: Tab focus (or select-all then focus, as Playwright's `fill` does) selects the whole field.
  // Dropping ".00" must keep it selected, or what is typed next lands after the old amount.
  it('keeps a whole-field selection when focus drops .00, so typing replaces the amount', () => {
    const onValue = vi.fn()
    const props = { value: '10000', onValue }
    let el = render(props)
    expect(el.props.value).toBe('10,000.00')
    const ev = focusEvent('10,000.00', 0, 9)
    el.props.onFocus!(ev as never)
    expect(ev.target.value).toBe('10,000')
    expect(ev.target.setSelectionRange).toHaveBeenCalledWith(0, 6)
    el = render(props)
    expect(el.props.value).toBe('10,000')
    // The browser replaced the selection with the typed text in one input event.
    const target = change(el, '12500')
    expect(target.value).toBe('12,500')
    expect(onValue).toHaveBeenLastCalledWith('12,500')
  })

  // JJ-146: the render after focus can reset the caret; the layout effect selects the whole text again.
  it('selects the whole field again after the render that follows a select-all focus', () => {
    const props = { value: '10000', onValue: vi.fn() }
    let el = render(props)
    const ev = focusEvent('10,000.00', 0, 9)
    el.props.onFocus!(ev as never)
    el = render(props)
    const input = { value: '10,000', setSelectionRange: vi.fn() }
    ;(hooks.slots.find((s) => s && typeof s === 'object' && 'current' in s) as { current: unknown }).current = input
    vi.stubGlobal('document', { activeElement: input })
    hooks.effect!()
    vi.unstubAllGlobals()
    expect(input.setSelectionRange).toHaveBeenCalledWith(0, 6)
    // The browser replaced the selection with the typed digits: only the new amount remains.
    const target = change(el, '7234.56')
    expect(target.value).toBe('7,234.56')
    expect(props.onValue).toHaveBeenLastCalledWith('7,234.56')
  })

  // JJ-148: real Chromium reports the selection as 0,0 when focus lands (select() ran before focus), so a
  // focus without a click selects the whole field whatever the selection says.
  it('selects the whole field on a focus that did not come from a click, even when the selection reads 0,0', () => {
    const props = { value: '10000', onValue: () => {} }
    const ev = focusEvent('10,000.00', 0, 0)
    render(props).props.onFocus!(ev as never)
    expect(ev.target.value).toBe('10,000')
    expect(ev.target.setSelectionRange).toHaveBeenCalledWith(0, 6)
  })

  it('does not select anything on focus when a click placed the caret', () => {
    const props = { value: '10000', onValue: () => {} }
    const el = render(props)
    el.props.onPointerDown!({} as never)
    const ev = focusEvent('10,000.00', 3)
    el.props.onFocus!(ev as never)
    expect(ev.target.value).toBe('10,000')
    expect(ev.target.setSelectionRange).not.toHaveBeenCalled()
  })

  it('leaves the field alone on focus when nothing changes', () => {
    const props = { value: '1000.5', onValue: () => {} }
    const ev = focusEvent('1,000.50', 0, 8)
    render(props).props.onFocus!(ev as never)
    expect(ev.target.value).toBe('1,000.50')
    expect(ev.target.setSelectionRange).not.toHaveBeenCalled()
  })
})
