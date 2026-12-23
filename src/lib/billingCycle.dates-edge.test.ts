import { describe, expect, it } from 'vitest'
import type { Transaction } from '../types/database'
import {
  billDueDate,
  isUnbilled,
  latestStatementDate,
  nextDueDate,
  nextStatementDate,
  previousStatementDate,
} from './billingCycle'

const d = (y: number, m: number, day: number) => new Date(y, m, day)
const at = (y: number, m: number, day: number) => new Date(y, m, day, 12).toISOString()
const card = (statement_day: number, due_day = 23) => ({ id: 'c1', statement_day, due_day })
const row = (tx_date: string, over: Partial<Pick<Transaction, 'type' | 'card_id'>> = {}) => ({
  tx_date,
  type: 'EXPENSE' as const,
  card_id: 'c1',
  ...over,
})

describe('statement day 29-31 in February of a leap year (2028) and a normal year (2027)', () => {
  it('handles edge cases for statement dates', () => {
    expect(latestStatementDate(card(29), d(2028, 1, 28))).toEqual(d(2028, 0, 29))
    expect(latestStatementDate(card(29), d(2028, 1, 29))).toEqual(d(2028, 1, 29))
    expect(latestStatementDate(card(31), d(2028, 1, 29))).toEqual(d(2028, 1, 29))
    expect(latestStatementDate(card(30), d(2027, 1, 28))).toEqual(d(2027, 1, 28))
    expect(previousStatementDate(card(31), d(2028, 2, 31))).toEqual(d(2028, 1, 29))
    expect(nextStatementDate(card(31), d(2028, 0, 31))).toEqual(d(2028, 1, 29))
    expect(nextStatementDate(card(30), d(2027, 0, 30))).toEqual(d(2027, 1, 28))
  })
})

describe('year boundary Dec to Jan', () => {
  it('calculates statement and due dates across year boundary', () => {
    expect(latestStatementDate(card(3), d(2027, 0, 2))).toEqual(d(2026, 11, 3))
    expect(previousStatementDate(card(3), d(2027, 0, 2))).toEqual(d(2026, 10, 3))
    expect(nextStatementDate(card(24), d(2026, 11, 28))).toEqual(d(2027, 0, 24))
    expect(billDueDate(card(24, 10), d(2026, 11, 28))).toEqual(d(2027, 0, 10))
    expect(billDueDate(card(3, 23), d(2027, 0, 2))).toEqual(d(2026, 11, 23))
    expect(nextDueDate(card(24, 10), d(2026, 11, 28))).toEqual(d(2027, 1, 10))
  })
})

describe('due day in a short month', () => {
  it('handles due days that overflow short months', () => {
    expect(billDueDate(card(31, 1), d(2027, 1, 28))).toEqual(d(2027, 2, 1))
    expect(billDueDate(card(28, 31), d(2027, 1, 28))).toEqual(d(2027, 2, 31))
    expect(billDueDate(card(25, 31), d(2027, 1, 26))).toEqual(d(2027, 1, 28))
  })
})

describe('isUnbilled at month ends and year boundary', () => {
  it('evaluates unbilled status correctly', () => {
    expect(isUnbilled(row(at(2027, 0, 1)), card(3), d(2027, 0, 2))).toBe(true)
    expect(isUnbilled(row(at(2026, 11, 20)), card(3), d(2027, 0, 2))).toBe(false)
    expect(isUnbilled(row(at(2028, 1, 29)), card(31), d(2028, 1, 29))).toBe(false)
    expect(isUnbilled(row(at(2028, 1, 28)), card(29), d(2028, 1, 28))).toBe(true)
    expect(isUnbilled(row(at(2027, 1, 28)), card(30), d(2027, 1, 28))).toBe(false)
  })
})
