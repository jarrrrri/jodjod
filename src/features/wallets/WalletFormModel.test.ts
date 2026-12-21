import { describe, expect, it } from 'vitest'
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
    expect(initialWalletForm()).toEqual({ kind: 'bank', name: '', institution: '', base: '', color: 0, showInChat: true })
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
    const input = toWalletInput({ kind: 'ewallet', name: ' วอลเล็ต ', institution: ' แอป ', base: '1,234.5', color: 4, showInChat: false })
    expect(input).toEqual({ kind: 'ewallet', name: 'วอลเล็ต', institution: 'แอป', base: 1234.5, color: 4, showInChat: false })
  })

  it('drops the institution of cash and an empty one', () => {
    expect(toWalletInput({ ...initialWalletForm('cash'), name: 'เงินสด', institution: 'ค้างจากธนาคาร' }).institution).toBeUndefined()
    expect(toWalletInput({ ...initialWalletForm('bank'), name: 'ก', institution: '  ' }).institution).toBeUndefined()
    expect(toWalletInput({ ...initialWalletForm('bank'), name: 'ก' }).base).toBe(0)
  })
})
