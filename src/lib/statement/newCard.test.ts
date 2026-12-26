import { describe, expect, it } from 'vitest'
import { BANKS } from '../banks'
import { CARD_BANK, cardDraftFrom, cardRowFrom, DEFAULT_APR, newCardIndexes, tickedCards } from './newCard'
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
    ['cardx', 'CardX'],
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
    expect(cardDraftFrom(s, 1, [{ id: 'app-scb', bank_name: 'CardX' }, null]).shareWith).toBeNull()
  })

  it('never starts with a negative balance', () => {
    expect(cardDraftFrom(statement('ttb', { cards: [sc({ totalBalance: -50 })] }), 0, [null]).balance).toBe(0)
  })
})

describe('JJ-21 edge cases: cardDraftFrom', () => {
  it('leaves the limit empty for 0 or a negative limit', () => {
    expect(cardDraftFrom(statement('ttb', { creditLimit: 0 }), 0, [null]).limit).toBeNull()
    expect(cardDraftFrom(statement('ttb', { creditLimit: -1 }), 0, [null]).limit).toBeNull()
  })

  it('keeps day 29, 30 and 31 of the statement and due dates', () => {
    const d = cardDraftFrom(statement('ttb', { statementDate: '2026-12-31', dueDate: '2027-01-29' }), 0, [null])
    expect([d.statementDay, d.dueDay]).toEqual([31, 29])
    expect(cardDraftFrom(statement('ttb', { statementDate: '2027-01-30', dueDate: '2027-02-28' }), 0, [null])).toMatchObject({ statementDay: 30, dueDay: 28 })
  })

  it('leaves the due day empty for a malformed date, and falls back to day 1 for a malformed statement date', () => {
    const d = cardDraftFrom(statement('ttb', { dueDate: '', statementDate: 'bad' }), 0, [null])
    expect(d.dueDay).toBeNull()
    expect(d.statementDay).toBe(1)
  })

  it('uses the bank name when the product is blank or only spaces', () => {
    expect(cardDraftFrom(statement('uob', { cards: [sc({ product: '   ' })] }), 0, [null]).name).toBe('UOB บัตรเครดิต')
    expect(cardDraftFrom(statement('ttb', { cards: [sc({ product: '  FAKE GOLD ' })] }), 0, [null]).name).toBe('FAKE GOLD')
  })

  it('keeps the decimal balance and a zero balance', () => {
    expect(cardDraftFrom(statement('ttb', { cards: [sc({ totalBalance: 0 })] }), 0, [null]).balance).toBe(0)
    expect(cardDraftFrom(statement('ttb', { cards: [sc({ totalBalance: 0.05 })] }), 0, [null]).balance).toBe(0.05)
  })

  it('does not share a limit with the card itself, and takes the first matched UOB card when several', () => {
    const s = statement('uob', { cards: [sc({ last4: '1111' }), sc({ last4: '2222' }), sc({ last4: '3333' })] })
    expect(cardDraftFrom(s, 1, [null, { id: 'self', bank_name: 'UOB' }, null]).shareWith).toBeNull()
    expect(cardDraftFrom(s, 2, [{ id: 'first', bank_name: 'UOB' }, { id: 'second', bank_name: 'UOB' }, null]).shareWith).toBe('first')
  })

  it('does not share for a single UOB card statement', () => {
    expect(cardDraftFrom(statement('uob'), 0, [null]).shareWith).toBeNull()
  })

  it.each(['ttb', 'krungsri', 'cardx'] as const)('%s never shares even when another card of the same bank is matched', (bank) => {
    const s = statement(bank, { cards: [sc({ last4: '1111' }), sc({ last4: '2222' })] })
    expect(cardDraftFrom(s, 1, [{ id: 'x', bank_name: CARD_BANK[bank] }, null]).shareWith).toBeNull()
  })

  it('still offers the limit of the statement to a UOB card with nothing to share with', () => {
    expect(cardDraftFrom(statement('uob', { creditLimit: 120000 }), 0, [null]).limit).toBe(120000)
  })
})

describe('JJ-93: several new cards from one statement', () => {
  const uob = statement('uob', { cards: [sc({ last4: '1111', product: 'FAKE ONE', totalBalance: 1000 }), sc({ last4: '2222', product: 'FAKE TWO', totalBalance: 2500 })] })

  it('gives card 1 the shared limit of card 0 just created, and not the other way round', () => {
    const first = cardDraftFrom(uob, 0, [null, null])
    expect(first.shareWith).toBeNull()
    // Card 0 is now in the app with the id it got; card 1 is drafted next.
    expect(cardDraftFrom(uob, 1, [{ id: 'new-1', bank_name: first.bank }, null]).shareWith).toBe('new-1')
  })

  it('makes a card row from a full draft, with its own balance', () => {
    expect(cardRowFrom(cardDraftFrom(uob, 1, [null, null]))).toEqual({
      bank_name: 'UOB', card_name: 'FAKE TWO', last_four_digits: '2222', card_color: cardDraftFrom(uob, 1, [null, null]).color,
      credit_limit: 80000, initial_balance: 2500, interest_rate: DEFAULT_APR, statement_day: 25, due_day: 12, is_pinned: false,
    })
  })

  it('needs the form when the statement has no limit, no due day or no 4 digits', () => {
    const d = cardDraftFrom(uob, 0, [null, null])
    expect(cardRowFrom({ ...d, limit: null })).toBeNull()
    expect(cardRowFrom({ ...d, limit: 0 })).toBeNull()
    expect(cardRowFrom({ ...d, dueDay: null })).toBeNull()
    expect(cardRowFrom({ ...d, last4: '' })).toBeNull()
    expect(cardRowFrom({ ...d, last4: '12' })).toBeNull()
  })

  it('lists every unmatched card when the app has no cards', () => {
    expect(newCardIndexes([null, null], ['new', 'existing'], false)).toEqual([0, 1])
  })

  it('lists only the unmatched cards picked as new', () => {
    expect(newCardIndexes([null, null], ['new', 'new'], true)).toEqual([0, 1])
    expect(newCardIndexes(['app-1', null], ['new', 'new'], true)).toEqual([1])
    expect(newCardIndexes([null, null], ['existing', 'new'], true)).toEqual([1])
    expect(newCardIndexes([null], [], true)).toEqual([0])
    expect(newCardIndexes(['a', 'b'], ['new', 'new'], true)).toEqual([])
  })

  it('keeps the ticked ones in statement order', () => {
    expect(tickedCards([0, 1, 2], [])).toEqual([0, 1, 2])
    expect(tickedCards([0, 1, 2], [1])).toEqual([0, 2])
    expect(tickedCards([0, 1], [0, 1])).toEqual([])
    expect(tickedCards([1], [0])).toEqual([1])
  })
})
