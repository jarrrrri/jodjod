// JJ-46: edge cases of the money formatter beyond moneyFormat.test.ts (selection, paste, minus, zero, huge values).
import { describe, expect, it } from 'vitest'
import { toNumber } from './format'
import { moneyBlur, moneyFocus, moneyTyping, type MoneyEdit, type MoneyEditOptions } from './moneyFormat'

const show = ({ text, caret }: MoneyEdit) => `${text.slice(0, caret)}|${text.slice(caret)}`
/** The browser changed `prev` into `raw` with the caret at `caret`. */
const edit = (prev: string, raw: string, caret: number, opts?: MoneyEditOptions) => show(moneyTyping(prev, raw, caret, opts))

describe('moneyTyping: selection replaced or removed', () => {
  it('typing over a selection that spans a comma', () => {
    // "1,2" selected in "1,234", then 9 typed
    expect(edit('1,234', '934', 1)).toBe('9|34')
  })
  it('typing a digit over everything', () => {
    expect(edit('1,234', '5', 1)).toBe('5|')
  })
  it('typing a dot over everything starts 0.', () => {
    expect(edit('1,234', '.', 1)).toBe('0.|')
  })
  it('deleting a selection across commas', () => {
    // "234,5" selected in "1,234,567" and deleted
    expect(edit('1,234,567', '1,67', 2)).toBe('1|67')
    expect(edit('1,234,567', '', 0)).toBe('|')
  })
  it('typing over the whole value with a zero keeps one zero', () => {
    expect(edit('1,234', '0', 1)).toBe('0|')
  })
})

describe('moneyTyping: caret and backspace', () => {
  it('caret at the very start with Backspace changes nothing', () => {
    expect(edit('123', '123', 0)).toBe('|123')
  })
  it('backspace over the dot joins the decimals to the integer', () => {
    expect(edit('1,000.50', '1,00050', 5)).toBe('100,0|50')
  })
  it('backspace over the minus removes it, even when a minus cannot be typed', () => {
    expect(edit('-500', '500', 0)).toBe('|500')
    expect(edit('-', '', 0)).toBe('|')
  })
  it('backspace over a comma after a minus takes the digit in front', () => {
    expect(edit('-1,000', '-1000', 2)).toBe('-|000')
  })
  it('delete at the end changes nothing', () => {
    expect(edit('1,000', '1,000', 5, { forward: true })).toBe('1,000|')
  })
  it('a digit typed in the integer part of a value with decimals', () => {
    expect(edit('1,000.50', '1,0050.50', 5)).toBe('10,05|0.50')
  })
  it('backspace inside the decimals', () => {
    expect(edit('1,000.50', '1,000.0', 7)).toBe('1,000.0|')
  })
})

describe('moneyTyping: zero, dot and minus', () => {
  it('0 then dot then digits', () => {
    expect(edit('0', '0.', 2)).toBe('0.|')
    expect(edit('0.', '0.0', 3)).toBe('0.0|')
    expect(edit('0.0', '0.05', 4)).toBe('0.05|')
  })
  it('typing 0 in front of a number drops the zero', () => {
    // The caret was after the typed 0, so it ends in front of the 5.
    expect(edit('5', '05', 1)).toBe('|5')
    expect(edit('1,000', '01,000', 1)).toBe('|1,000')
  })
  it('a minus then a dot gives -0.', () => {
    expect(edit('-', '-.', 2, { allowMinus: true })).toBe('-0.|')
  })
  it('a minus then 0 then 5 gives -5', () => {
    expect(edit('-', '-0', 2, { allowMinus: true })).toBe('-0|')
    expect(edit('-0', '-05', 3, { allowMinus: true })).toBe('-5|')
  })
  it('a second minus is not stacked', () => {
    expect(moneyTyping('-5', '--5', 1, { allowMinus: true }).text).toBe('-5')
  })
})

describe('moneyTyping: paste', () => {
  it('into the middle', () => {
    expect(edit('1,234', '156,234', 3)).toBe('156|,234')
  })
  it('with leading zeros', () => {
    expect(edit('', '007', 3)).toBe('7|')
    expect(edit('', '000.5', 5)).toBe('0.5|')
    expect(edit('0', '00', 2)).toBe('0|')
  })
  it('with a minus is kept only where a minus is allowed', () => {
    expect(edit('', '-5', 2)).toBe('5|')
    expect(edit('', '-1,234.5', 8, { allowMinus: true })).toBe('-1,234.5|')
  })
  it('rounds extra decimals up into the integer', () => {
    expect(edit('', '0.999', 5)).toBe('1.00|')
    expect(edit('', '999999999.999', 13)).toBe('1,000,000,000.00|')
    expect(edit('', '1,234.5678', 10)).toBe('1,234.57|')
  })
  it('drops letters and non-latin digits', () => {
    expect(edit('', '1e5', 3)).toBe('15|')
    expect(edit('', 'abc', 3)).toBe('|')
    expect(edit('', '๑๒๓', 3)).toBe('|')
  })
  it('only a dot', () => {
    expect(edit('', '..', 2)).toBe('0.|')
  })
  it('amounts with spaces and the Thai baht word', () => {
    expect(edit('', '฿ 1 234,50 บาท', 14)).toBe('123,450|')
  })
})

describe('moneyBlur and moneyFocus: edges', () => {
  it.each([
    ['0', '0.00'],
    ['000', '0.00'],
    ['.', '.'],
    ['.5', '0.50'],
    ['5.', '5.00'],
    ['00.5', '0.50'],
    ['0.005', '0.01'],
    ['0.004', '0.00'],
    ['1.2.3', '1.2.3'],
    ['abc', 'abc'],
    ['-0.5', '-0.50'],
    ['999,999,999.99', '999,999,999.99'],
    ['1000000000', '1,000,000,000.00'],
  ])('blur %j → %j', (text, shown) => expect(moneyBlur(text)).toBe(shown))

  it('focus on 0 and 0.00 shows 0', () => {
    expect(moneyFocus('0.00')).toBe('0')
    expect(moneyFocus('0')).toBe('0')
  })

  it('blur then toNumber equals toNumber of the typed text', () => {
    for (const t of ['0.5', '12,345.6', '-1,500', '0.01', '999,999,999.99']) {
      expect(toNumber(moneyBlur(t))).toBe(toNumber(t))
    }
  })

  it('blur is stable: blurring twice changes nothing', () => {
    for (const t of ['1', '1,000.5', '-0.5', '0.', '']) {
      expect(moneyBlur(moneyBlur(t))).toBe(moneyBlur(t))
    }
  })
})

// Bugs found by this file, now fixed.
describe('fixed bugs (JJ-46)', () => {
  it('a paste over a 2+ char selection that nets +1 char is not dropped', () => {
    // "12," selected in "12,345" and "1.50" pasted: the browser gives "1.50345" (7 = 6 + 1), cleaned as a paste.
    expect(moneyTyping('12,345', '1.50345', 4).text).toBe('1.50')
  })

  it('a 25-digit amount does not turn into exponent text on blur', () => {
    expect(moneyBlur('1' + '0'.repeat(24))).toMatch(/^[\d,]+\.\d\d$/)
  })

  it('16+ digit amounts keep every digit on blur', () => {
    expect(moneyBlur('1234567890123456789')).toBe('1,234,567,890,123,456,789.00')
    expect(moneyBlur('9999999999999999.995')).toBe('10,000,000,000,000,000.00')
    expect(moneyBlur('1234567890123456.784')).toBe('1,234,567,890,123,456.78')
  })

  it('minus zero is not shown as -0.00', () => {
    expect(moneyBlur('-0')).toBe('0.00')
    expect(moneyBlur('-0.004')).toBe('0.00')
    expect(moneyTyping('', '-0.001', 6, { allowMinus: true }).text).toBe('0.00')
  })
})
