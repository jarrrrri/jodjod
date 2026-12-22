import { describe, expect, it } from 'vitest'
import { BANKS } from '../banks'
import { CARD_BANK, cardDraftFrom } from './newCard'
import type { Statement, StatementBank, StatementCard } from './types'

// Fake statements only.
const sc = (over: Partial<StatementCard> = {}): StatementCard => ({ last4: '1111', product: 'FAKE PLATINUM', previousBalance: null, totalBalance: 12345.5, balanceChecks: null, lines: [], ...over })
const statement = (bank: StatementBank, over: Partial<Statement> = {}): Statement => ({
  fingerprint: 'fp', bank, statementDate: '2026-12-25', dueDate: '2027-01-12', creditLimit: 80000, cards: [sc()], ...over,
})

describe('cardDraftFrom', () => {
  it.each([
    ['ttb', 'TTB'],
    ['uob', 'UOB'],
    ['krungsri', 'Krungsri'],
    ['cardx', 'SCB'],
  ] as const)('%s becomes the %s chip with its colour', (bank, chip) => {
    const d = cardDraftFrom(statement(bank), 0, [null])
    expect(d.bank).toBe(chip)
    expect(CARD_BANK[bank]).toBe(chip)
    expect(d.color).toBe(BANKS.find(([b]) => b === chip)?.[1])
  })

  it('fills the form from the statement', () => {
    expect(cardDraftFrom(statement('ttb'), 0, [null])).toEqual({
      bank: 'TTB', color: '#475569', name: 'FAKE PLATINUM', last4: '1111', limit: 80000, balance: 12345.5, statementDay: 25, dueDay: 12, shareWith: null,
    })
  })

  it('names the card after the bank when there is no product', () => {
    expect(cardDraftFrom(statement('ttb', { cards: [sc({ product: undefined })] }), 0, [null]).name).toBe('ttb บัตรเครดิต')
    expect(cardDraftFrom(statement('cardx', { cards: [sc({ product: undefined })] }), 0, [null]).name).toBe('CardX บัตรเครดิต')
  })

  it('leaves the due day and the limit empty when the statement has none', () => {
    const d = cardDraftFrom(statement('ttb', { dueDate: undefined, creditLimit: undefined }), 0, [null])
    expect(d.dueDay).toBeNull()
    expect(d.limit).toBeNull()
  })

  it('offers a UOB card the limit of another card of the statement already matched', () => {
    const s = statement('uob', { cards: [sc({ last4: '1111' }), sc({ last4: '2222' })] })
    expect(cardDraftFrom(s, 1, [{ id: 'app-uob', bank_name: 'UOB' }, null]).shareWith).toBe('app-uob')
    expect(cardDraftFrom(s, 1, [null, null]).shareWith).toBeNull()
    expect(cardDraftFrom(s, 1, [{ id: 'app-ktc', bank_name: 'KTC' }, null]).shareWith).toBeNull()
  })

  it('does not offer a shared limit for other banks', () => {
    const s = statement('cardx', { cards: [sc({ last4: '1111' }), sc({ last4: '2222' })] })
    expect(cardDraftFrom(s, 1, [{ id: 'app-scb', bank_name: 'SCB' }, null]).shareWith).toBeNull()
  })

  it('never starts with a negative balance', () => {
    expect(cardDraftFrom(statement('ttb', { cards: [sc({ totalBalance: -50 })] }), 0, [null]).balance).toBe(0)
  })
})
