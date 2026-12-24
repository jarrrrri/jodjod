// JJ-46: money inputs format as you type, and pad to 2 decimals when left.
import { describe, expect, it } from 'vitest'
import { toNumber } from './format'
import { moneyBlur, moneyFocus, moneyTyping, type MoneyEdit, type MoneyEditOptions } from './moneyFormat'

/** The field as a test sees it: `|` is the caret. */
const show = ({ text, caret }: MoneyEdit) => `${text.slice(0, caret)}|${text.slice(caret)}`
const at = (field: string): MoneyEdit => ({ text: field.replace('|', ''), caret: field.indexOf('|') })

/** One key at the caret, as the browser would put it in, then formatted. */
function key(field: string, k: string, opts?: MoneyEditOptions) {
  const { text, caret } = at(field)
  if (k === 'Backspace') return show(moneyTyping(text, text.slice(0, caret - 1) + text.slice(caret), caret - 1, opts))
  if (k === 'Delete') return show(moneyTyping(text, text.slice(0, caret) + text.slice(caret + 1), caret, { ...opts, forward: true }))
  return show(moneyTyping(text, text.slice(0, caret) + k + text.slice(caret), caret + k.length, opts))
}
/** Keys typed one after another into an empty field: what the field shows after each. */
function typing(keys: string[], opts?: MoneyEditOptions) {
  const out: string[] = []
  let field = '|'
  for (const k of keys) out.push((field = key(field, k, opts)))
  return out
}
const paste = (field: string, clip: string) => key(field, clip)

describe('moneyTyping', () => {
  it('puts the commas in while typing (PO table)', () => {
    expect(typing(['2', '2', '0', '0'])).toEqual(['2|', '22|', '220|', '2,200|'])
    expect(typing([...'1234567']).at(-1)).toBe('1,234,567|')
    expect(typing([...'999999999.99']).at(-1)).toBe('999,999,999.99|')
  })

  it('keeps a dot typed last, and starts a dot in an empty field with 0', () => {
    expect(typing([...'1000.'])).toEqual(['1|', '10|', '100|', '1,000|', '1,000.|'])
    expect(typing([...'1000.5']).at(-1)).toBe('1,000.5|')
    expect(typing(['.'])).toEqual(['0.|'])
    expect(typing(['.', '5'])).toEqual(['0.|', '0.5|'])
  })

  it('ignores a second dot and a third decimal', () => {
    expect(key('1,000.5|', '.')).toBe('1,000.5|')
    expect(key('1,000.50|', '9')).toBe('1,000.50|')
    expect(key('1|,000.50', '.')).toBe('1|,000.50')
    expect(key('1,000.|50', '1')).toBe('1,000.|50')
  })

  it('drops a leading zero when a digit is typed, never when one is deleted', () => {
    expect(typing(['0', '5'])).toEqual(['0|', '5|'])
    expect(typing(['0', '0'])).toEqual(['0|', '0|'])
    expect(key('1|,000', 'Backspace')).toBe('|000')
    expect(key('|000', '2')).toBe('2|,000')
  })

  it('deletes the last digit (PO table) and empties to empty', () => {
    expect(key('2,200|', 'Backspace')).toBe('220|')
    expect(key('1,000|', 'Backspace')).toBe('100|')
    expect(key('5|', 'Backspace')).toBe('|')
    expect(key('0.|', 'Backspace')).toBe('0|')
  })

  it('keeps the caret next to the same digit when editing in the middle', () => {
    expect(key('1,2|34', '9')).toBe('12,9|34')
    expect(key('12,9|34', 'Backspace')).toBe('1,2|34')
    expect(key('|1,234', '5')).toBe('5|1,234')
    expect(key('1,234,5|67', 'Backspace')).toBe('123,4|67')
  })

  it('takes the digit in front when backspacing over a comma, and behind it with Delete', () => {
    expect(key('2,|200', 'Backspace')).toBe('|200')
    expect(key('12,|345', 'Backspace')).toBe('1|,345')
    expect(key('2|,200', 'Delete')).toBe('2|00')
    expect(key('1,234,|567', 'Backspace')).toBe('123|,567')
  })

  it('ignores a typed comma and letters', () => {
    expect(key('1,000|', ',')).toBe('1,000|')
    expect(key('1,000|', 'a')).toBe('1,000|')
  })

  it('cleans what is pasted', () => {
    expect(paste('|', '฿1,234.50')).toBe('1,234.50|')
    expect(paste('|', ' 1234 บาท')).toBe('1,234|')
    expect(paste('|', '.5')).toBe('0.5|')
    expect(paste('|', '1.2.3')).toBe('1.23|')
    // More than 2 decimals: rounded as saving would round it.
    expect(paste('|', '1.239')).toBe('1.24|')
  })

  it('only lets a minus be typed where the form allows it, and keeps one already there', () => {
    expect(typing(['-', '5'])).toEqual(['|', '5|'])
    expect(typing(['-', '1', '5', '0', '0'], { allowMinus: true })).toEqual(['-|', '-1|', '-15|', '-150|', '-1,500|'])
    expect(typing(['−', '5'], { allowMinus: true }).at(-1)).toBe('-5|')
    // A saved negative balance in a field where a minus cannot be typed.
    expect(key('-500|', '0')).toBe('-5,000|')
    expect(key('-1,500|', 'Backspace')).toBe('-150|')
    expect(key('-|500', '1')).toBe('-1|,500')
    // A digit typed in front of the minus does not drop it.
    expect(key('|-500', '1')).toBe('-1|,500')
  })

  it('never changes the amount: toNumber reads what is shown as what was typed', () => {
    for (const typed of ['1', '12', '1234', '1000.5', '1000.05', '999999999.99', '100000', '0.01']) {
      const shown = typing([...typed]).at(-1)!.replace('|', '')
      expect(toNumber(shown)).toBe(Number(typed))
      expect(toNumber(moneyBlur(shown))).toBe(Number(typed))
      expect(toNumber(moneyFocus(shown))).toBe(Number(typed))
    }
  })
})

describe('moneyBlur', () => {
  it.each([
    ['2,200', '2,200.00'],
    ['1000', '1,000.00'],
    ['1,000.5', '1,000.50'],
    ['1,000.', '1,000.00'],
    ['0.', '0.00'],
    ['100000', '100,000.00'],
    ['999999999.99', '999,999,999.99'],
    ['9999999.99', '9,999,999.99'],
    ['-500', '-500.00'],
    ['-1,500.5', '-1,500.50'],
    ['0005', '5.00'],
    // A saved value with more decimals, rounded as toNumber rounds it.
    ['1.005', '1.00'],
    ['12.346', '12.35'],
    ['', ''],
    ['  ', ''],
    ['-', '-'],
  ])('%j → %j', (text, shown) => expect(moneyBlur(text)).toBe(shown))
})

describe('moneyFocus', () => {
  it.each([
    ['1,000.00', '1,000'],
    ['1000', '1,000'],
    ['1,000.50', '1,000.50'],
    ['1,000.5', '1,000.50'],
    ['0.05', '0.05'],
    ['-700', '-700'],
    ['', ''],
  ])('%j → %j', (text, shown) => expect(moneyFocus(text)).toBe(shown))
})
