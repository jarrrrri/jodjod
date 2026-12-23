import { describe, expect, it } from 'vitest'
import { moneyOnly } from '../../components/ui/controls'
import { WALLET_DEFAULTS, WALLET_KINDS } from '../../lib/wallets'
import {
  BASE_ERROR,
  clipInstitution,
  clipName,
  initialWalletForm,
  INSTITUTION_MAX,
  KIND_COPY,
  NAME_ERROR,
  NAME_MAX,
  pickWalletKind,
  toWalletInput,
  walletFormErrors,
} from './WalletFormModel'

describe('wallet form kind', () => {
  it('starts as a bank account, blue, shown in the chat', () => {
    expect(initialWalletForm()).toEqual({ kind: 'bank', name: '', institution: '', base: '', color: 0, showInChat: true, primary: false })
  })

  it('resets the colour and the chat switch to the defaults of the kind picked', () => {
    let form = { ...initialWalletForm(), color: 5, showInChat: false }
    for (const kind of [...WALLET_KINDS.slice(1), WALLET_KINDS[0]]) {
      form = pickWalletKind(form, kind)
      expect([form.kind, form.color, form.showInChat]).toEqual([kind, WALLET_DEFAULTS[kind].color, WALLET_DEFAULTS[kind].showInChat])
    }
    expect(pickWalletKind(initialWalletForm(), 'ewallet')).toMatchObject({ color: 1, showInChat: true })
    expect(pickWalletKind(initialWalletForm(), 'cash')).toMatchObject({ color: 2, showInChat: true })
    expect(pickWalletKind(initialWalletForm(), 'save')).toMatchObject({ color: 3, showInChat: false })
  })

  it('keeps what was typed, and leaves the form alone when the same kind is picked again', () => {
    const form = { ...initialWalletForm(), name: 'กระเป๋า', institution: 'ธนาคาร', base: '10', color: 4 }
    expect(pickWalletKind(form, 'bank')).toBe(form)
    expect(pickWalletKind(form, 'ewallet')).toMatchObject({ name: 'กระเป๋า', institution: 'ธนาคาร', base: '10' })
  })

  it('has no second field for cash only', () => {
    expect(WALLET_KINDS.filter((k) => !KIND_COPY[k].second)).toEqual(['cash'])
  })
})

describe('wallet form checks', () => {
  const form = (over: object) => ({ ...initialWalletForm(), ...over })

  it('needs a name', () => {
    expect(walletFormErrors(form({ name: '' })).name).toBe(NAME_ERROR)
    expect(walletFormErrors(form({ name: '   ' })).name).toBe(NAME_ERROR)
    expect(walletFormErrors(form({ name: 'ก' }))).toEqual({})
  })

  it('keeps the name and institution within 30 characters, as the database does', () => {
    const long = 'ก'.repeat(40)
    expect(clipName(long)).toHaveLength(NAME_MAX)
    expect(clipInstitution(long)).toHaveLength(INSTITUTION_MAX)
    expect(NAME_MAX).toBe(30)
    expect(INSTITUTION_MAX).toBe(30)
    expect(walletFormErrors(form({ name: 'ก'.repeat(30) }))).toEqual({})
    expect(walletFormErrors(form({ name: 'ก'.repeat(31) })).name).toBe(NAME_ERROR)
    // Spaces around a full-length name don't count: the database stores it trimmed.
    expect(walletFormErrors(form({ name: ` ${'ก'.repeat(30)} ` }))).toEqual({})
    expect(toWalletInput(form({ name: 'ก', institution: ` ${'ข'.repeat(30)} ` })).institution).toHaveLength(30)
  })

  it('takes an empty balance as 0 and rejects one that is not a number', () => {
    expect(walletFormErrors(form({ name: 'ก', base: '' }))).toEqual({})
    expect(walletFormErrors(form({ name: 'ก', base: '1,500.50' }))).toEqual({})
    expect(walletFormErrors(form({ name: 'ก', base: '1.2.3' })).base).toBe(BASE_ERROR)
    expect(walletFormErrors(form({ name: 'ก', base: '1000000000000' })).base).toBe(BASE_ERROR)
  })
})

describe('wallet form input', () => {
  it('trims and converts what was typed', () => {
    const input = toWalletInput({ kind: 'ewallet', name: ' วอลเล็ต ', institution: ' แอป ', base: '1,234.5', color: 4, showInChat: false, primary: false })
    expect(input).toEqual({ kind: 'ewallet', name: 'วอลเล็ต', institution: 'แอป', base: 1234.5, color: 4, showInChat: false })
  })

  it('drops the institution of cash and an empty one', () => {
    expect(toWalletInput({ ...initialWalletForm('cash'), name: 'เงินสด', institution: 'ค้างจากธนาคาร' }).institution).toBeUndefined()
    expect(toWalletInput({ ...initialWalletForm('bank'), name: 'ก', institution: '  ' }).institution).toBeUndefined()
    expect(toWalletInput({ ...initialWalletForm('bank'), name: 'ก' }).base).toBe(0)
  })
})

// Made-up edge cases for JJ-17.
describe('wallet form name edge cases', () => {
  const form = (over: object) => ({ ...initialWalletForm(), ...over })
  // What 0007_accounts.sql checks: name = btrim(name) and char_length(name) between 1 and 30 (code points).
  const dbName = (name: string) => name === name.replace(/^ +| +$/g, '') && [...name].length >= 1 && [...name].length <= 30

  it.each([['tabs', '\t\t'], ['a new line', '\n'], ['a no-break space', '\u00a0\u00a0'], ['an ideographic space', '\u3000'], ['mixed spaces', ' \t\u00a0 ']])('rejects a name of only %s', (_, name) => {
    expect(walletFormErrors(form({ name })).name).toBe(NAME_ERROR)
  })

  it('accepts exactly 30 Thai characters with vowels and tone marks, as the database counts them', () => {
    const name = 'ที่'.repeat(10)
    expect(name).toHaveLength(30)
    expect([...name]).toHaveLength(30) // code units and code points agree for Thai, so maxLength and char_length match
    expect(clipName(name)).toBe(name)
    expect(walletFormErrors(form({ name }))).toEqual({})
    expect(dbName(toWalletInput(form({ name })).name)).toBe(true)
  })

  it('stops at 30 Thai characters and rejects 31 typed past the clip', () => {
    const over = 'กิ'.repeat(16) // 32 characters
    expect(clipName(over)).toHaveLength(30)
    expect(walletFormErrors(form({ name: over })).name).toBe(NAME_ERROR)
    expect(walletFormErrors(form({ name: 'ที่'.repeat(10) + 'ก' })).name).toBe(NAME_ERROR)
  })

  it('is stricter than the database for emoji (2 code units, 1 character), never looser', () => {
    expect(walletFormErrors(form({ name: '😀'.repeat(15) }))).toEqual({}) // 30 units
    expect(walletFormErrors(form({ name: '😀'.repeat(16) })).name).toBe(NAME_ERROR) // 16 characters, the database would take it
    expect(dbName('😀'.repeat(16))).toBe(true)
  })

  // An emoji that straddles the 30th code unit is dropped whole, not split: a lone surrogate is not
  // valid text and Postgres refuses it, so saving would fail with the generic toast.
  it('does not leave half an emoji when clipping the name', () => {
    expect(clipName('ก'.repeat(29) + '😀')).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/)
    expect(clipName('ก'.repeat(29) + '😀')).toBe('ก'.repeat(29))
    expect(clipName('😀'.repeat(16))).toBe('😀'.repeat(15)) // 30 units, like maxLength
    expect(walletFormErrors(form({ name: clipName('ก'.repeat(29) + '😀ก') }))).toEqual({})
  })
  it('does not leave half an emoji when clipping the institution', () => {
    expect(clipInstitution('ก'.repeat(29) + '😀')).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/)
    expect(clipInstitution('ก'.repeat(29) + '😀')).toBe('ก'.repeat(29))
    expect(toWalletInput({ ...initialWalletForm(), name: 'ก', institution: ' ' + 'ข'.repeat(29) + '😀' }).institution).toBe('ข'.repeat(29))
  })

  it('trims the name but keeps spaces inside it', () => {
    expect(toWalletInput(form({ name: '  กระปุก  ในบ้าน ' })).name).toBe('กระปุก  ในบ้าน')
  })
})

describe('wallet form balance edge cases', () => {
  const form = (base: string) => ({ ...initialWalletForm(), name: 'ก', base })
  const base = (text: string) => toWalletInput(form(text)).base

  it('takes blank and spaces-only as 0 without an error', () => {
    expect(walletFormErrors(form('   '))).toEqual({})
    expect(base('   ')).toBe(0)
    expect(base('0')).toBe(0)
    expect(base('0.00')).toBe(0)
  })

  it('rejects a negative balance that reaches the form, and a lone separator', () => {
    for (const text of ['-5', '-0.01', '--5', ',', '.', ',,', '1e3', '1 000', '฿5']) expect(walletFormErrors(form(text)).base).toBe(BASE_ERROR)
  })

  it('reads commas as thousands separators', () => {
    expect(base('1,500')).toBe(1500)
    expect(base('1,234,567.89')).toBe(1234567.89)
    expect(base('.5')).toBe(0.5)
    expect(base('5.')).toBe(5)
  })

  it('rounds to satang (2 places) before saving, so numeric(14,2) gets what the app shows', () => {
    expect(base('1.234')).toBe(1.23)
    expect(base('1.239')).toBe(1.24)
    expect(base('0.004')).toBe(0)
    expect(base('10.1')).toBe(10.1)
    expect(walletFormErrors(form('1.234'))).toEqual({})
  })

  it('accepts the largest amount numeric(14,2) holds and rejects one more digit', () => {
    expect(walletFormErrors(form('999999999999.99'))).toEqual({})
    expect(walletFormErrors(form('999999999999.999')).base).toBe(BASE_ERROR) // rounds up to 1e12
    expect(walletFormErrors(form('1000000000000')).base).toBe(BASE_ERROR)
  })

  // Current behaviour, not a decision: moneyOnly drops "-" everywhere in the app, so "-500" shows as 500
  // in the field and 500 is what gets saved. Waiting on the PO about negative opening balances.
  it('keeps only the digits of a typed negative balance, so the field shows what will be saved', () => {
    expect(moneyOnly('-500')).toBe('500')
  })
})

describe('wallet form kind switching and input', () => {
  it('sends no institution for cash even if one was typed under another kind, and gets it back after', () => {
    let f = { ...initialWalletForm(), name: 'ก', institution: ' กสิกรไทย ' }
    expect(toWalletInput(f).institution).toBe('กสิกรไทย')
    f = pickWalletKind(f, 'cash')
    expect(toWalletInput(f).institution).toBeUndefined()
    f = pickWalletKind(f, 'cash')
    expect(toWalletInput(f).institution).toBeUndefined()
    f = pickWalletKind(f, 'save')
    expect(toWalletInput(f).institution).toBe('กสิกรไทย')
    expect(toWalletInput(f)).toMatchObject({ kind: 'save', color: 3, showInChat: false })
  })

  it('keeps the colour the user picked when the same kind is tapped again, but not across kinds', () => {
    const picked = { ...initialWalletForm(), color: 4 }
    expect(pickWalletKind(picked, 'bank').color).toBe(4)
    expect(pickWalletKind(pickWalletKind(picked, 'cash'), 'bank').color).toBe(0)
  })

  it('cuts an institution of 31 or more characters and keeps 30', () => {
    expect(clipInstitution('ข'.repeat(30))).toHaveLength(30)
    expect(clipInstitution('ข'.repeat(31))).toHaveLength(30)
    expect(toWalletInput({ ...initialWalletForm(), name: 'ก', institution: 'ข'.repeat(45) }).institution).toHaveLength(30)
  })
})
