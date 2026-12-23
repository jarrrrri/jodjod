import { describe, expect, it } from 'vitest'
import type { Transaction } from '../types/database'
import { billDueDate, isUnbilled, latestStatementDate, nextDueDate, nextStatementDate, previousStatementDate } from './billingCycle'

const d = (y: number, m: number, day: number) => new Date(y, m, day)
const at = (y: number, m: number, day: number) => new Date(y, m, day, 12).toISOString()
const card = (statement_day: number, due_day = 23) => ({ id: 'c1', statement_day, due_day })
const row = (tx_date: string, over: Partial<Pick<Transaction, 'type' | 'card_id'>> = {}) => ({ tx_date, type: 'EXPENSE' as const, card_id: 'c1', ...over })

describe('statement dates', () => {
  it('latest statement date is this month once reached, today included, else last month', () => {
    expect(latestStatementDate(card(3), d(2026, 11, 20))).toEqual(d(2026, 11, 3))
    expect(latestStatementDate(card(24), d(2026, 11, 20))).toEqual(d(2026, 10, 24))
    expect(latestStatementDate(card(20), new Date(2026, 11, 20, 18))).toEqual(d(2026, 11, 20))
  })

  it('next and previous statement dates are a month either side, never today', () => {
    expect(nextStatementDate(card(20), d(2026, 11, 20))).toEqual(d(2027, 0, 20))
    expect(nextStatementDate(card(10), d(2026, 11, 20))).toEqual(d(2027, 0, 10))
    expect(previousStatementDate(card(3), d(2026, 11, 20))).toEqual(d(2026, 10, 3))
    expect(previousStatementDate(card(24), d(2026, 11, 20))).toEqual(d(2026, 9, 24))
  })

  it('statement day 29-31 falls on the last day of a short month', () => {
    expect(latestStatementDate(card(31), d(2027, 2, 15))).toEqual(d(2027, 1, 28))
    expect(latestStatementDate(card(29), d(2027, 1, 28))).toEqual(d(2027, 1, 28))
    expect(nextStatementDate(card(31), d(2027, 1, 28))).toEqual(d(2027, 2, 31))
    expect(nextStatementDate(card(31), d(2026, 10, 30))).toEqual(d(2026, 11, 31))
    expect(previousStatementDate(card(30), d(2027, 2, 30))).toEqual(d(2027, 1, 28))
  })

  it('due date is the first due day after the statement date', () => {
    expect(billDueDate(card(3, 23), d(2026, 11, 20))).toEqual(d(2026, 11, 23))
    expect(nextDueDate(card(3, 23), d(2026, 11, 20))).toEqual(d(2027, 0, 23))
  })

  it('a due day earlier in the month than the statement day falls next month', () => {
    expect(billDueDate(card(24, 10), d(2026, 11, 20))).toEqual(d(2026, 11, 10))
    expect(nextDueDate(card(24, 10), d(2026, 11, 20))).toEqual(d(2027, 0, 10))
    expect(billDueDate(card(24, 10), d(2026, 11, 24))).toEqual(d(2027, 0, 10))
  })

  it('a due day equal to the statement day is a month later', () => {
    expect(billDueDate(card(15, 15), d(2026, 11, 15))).toEqual(d(2027, 0, 15))
  })
})

describe('isUnbilled', () => {
  it('statement day not reached this month: every charge of the month is unbilled; once reached it is billed', () => {
    expect(isUnbilled(row(at(2026, 11, 5)), card(24), d(2026, 11, 20))).toBe(true)
    expect(isUnbilled(row(at(2026, 11, 5)), card(24), d(2026, 11, 25))).toBe(false)
  })

  it('a charge on the statement day is billed; the day after is not', () => {
    expect(isUnbilled(row(at(2026, 11, 3)), card(3), d(2026, 11, 20))).toBe(false)
    expect(isUnbilled(row(at(2026, 11, 4)), card(3), d(2026, 11, 20))).toBe(true)
    expect(isUnbilled(row(at(2026, 11, 24)), card(24), d(2026, 11, 24))).toBe(false)
  })

  it('a row of a past month is never unbilled, even after that month\'s statement day', () => {
    expect(isUnbilled(row(at(2026, 10, 26)), card(24), d(2026, 11, 20))).toBe(false)
  })

  it('only expenses of that card count', () => {
    expect(isUnbilled(row(at(2026, 11, 10), { card_id: 'other' }), card(3), d(2026, 11, 20))).toBe(false)
    expect(isUnbilled(row(at(2026, 11, 10), { card_id: null }), card(3), d(2026, 11, 20))).toBe(false)
    expect(isUnbilled(row(at(2026, 11, 10), { type: 'CARD_BILL_PAYMENT' }), card(3), d(2026, 11, 20))).toBe(false)
  })

  it('statement day 31 in a 30-day month: a charge on the 30th is billed', () => {
    expect(isUnbilled(row(at(2026, 10, 30)), card(31), d(2026, 10, 30))).toBe(false)
  })
})
