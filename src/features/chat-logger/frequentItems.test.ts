import { describe, expect, it, vi } from 'vitest'
import type { Transaction } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
const { frequentItems, reshownNames, DAY_MS } = await import('./frequentItems')

const NOW = new Date('2026-12-26T12:00:00')
const ago = (days: number) => new Date(NOW.getTime() - days * DAY_MS).toISOString()
let n = 0
const tx = (title: string, days = 1, over: Partial<Transaction> = {}): Transaction =>
  ({ id: `t${n++}`, item_title: title, type: 'EXPENSE', tx_date: ago(days), metadata: { message_id: 'm' }, ...over }) as Transaction
const many = (title: string, count: number, days = 1, over: Partial<Transaction> = {}) => Array.from({ length: count }, () => tx(title, days, over))

describe('frequentItems', () => {
  it('needs 5 in the window: 5 shows, 4 does not', () => {
    expect(frequentItems(many('Grabwin', 5), NOW, 'g', {})).toEqual(['Grabwin'])
    expect(frequentItems(many('Grabwin', 4), NOW, 'g', {})).toEqual([])
  })

  it('counts 30 days ago, not 31', () => {
    expect(frequentItems(many('Grabwin', 5, 30), NOW, 'g', {})).toEqual(['Grabwin'])
    expect(frequentItems(many('Grabwin', 5, 31), NOW, 'g', {})).toEqual([])
  })

  it('shows at most 5, most frequent first, ties by most recent', () => {
    const list = [...many('a1', 5, 3), ...many('a2', 7, 5), ...many('a3', 5, 1), ...many('a4', 5, 9), ...many('a5', 6, 9), ...many('a6', 5, 20)]
    expect(frequentItems(list, NOW, 'a', {})).toEqual(['a2', 'a5', 'a3', 'a1', 'a4'])
  })

  it('matches a case-insensitive prefix only', () => {
    const list = [...many('Grabfood', 5), ...many('Grabwin', 5), ...many('Grabcard', 5), ...many('my grabwin', 5)]
    expect(frequentItems(list, NOW, 'G', {}).sort()).toEqual(['Grabcard', 'Grabfood', 'Grabwin'])
    expect(frequentItems(list, NOW, 'grabw', {})).toEqual(['Grabwin'])
    expect(frequentItems(list, NOW, 'WIN', {})).toEqual([])
  })

  it('works for Thai names and shows the latest original case', () => {
    expect(frequentItems(many('กาแฟ', 5), NOW, 'กา', {})).toEqual(['กาแฟ'])
    const list = [...many('GRABWIN', 3, 4), ...many('grabwin', 2, 1)]
    expect(frequentItems(list, NOW, 'g', {})).toEqual(['grabwin'])
  })

  it('hides on empty, exact match (with trailing space) and multi-line text', () => {
    const list = many('Grabwin', 5)
    expect(frequentItems(list, NOW, '', {})).toEqual([])
    expect(frequentItems(list, NOW, '  ', {})).toEqual([])
    expect(frequentItems(list, NOW, 'grabwin ', {})).toEqual([])
    expect(frequentItems(list, NOW, 'g\nx', {})).toEqual([])
  })

  it('does not count excluded rows', () => {
    const skip: Partial<Transaction>[] = [
      { type: 'TRANSFER' },
      { type: 'CARD_BILL_PAYMENT' },
      { metadata: { message_id: 'm', statement: { fp: 'f', line: '1', at: '' } } },
      { metadata: { message_id: 'm', slip: {} } },
      { metadata: { message_id: 'm', subscription_id: 's' } },
      { metadata: { message_id: 'm', loan_id: 'l' } },
      { metadata: {} },
    ]
    for (const over of skip) expect(frequentItems(many('Grabwin', 5, 1, over), NOW, 'g', {})).toEqual([])
    expect(frequentItems(many('รายการ', 5), NOW, 'ร', {})).toEqual([])
  })

  it('hides a dismissed name until the re-show rule brings it back', () => {
    const list = many('Grabwin', 5)
    expect(frequentItems(list, NOW, 'g', { grabwin: '2026-12-20' })).toEqual([])
    expect(frequentItems(list, NOW, 'g', { grabwin: '2026-11-20' })).toEqual(['Grabwin'])
  })
})

describe('reshownNames', () => {
  it('lists dismissed names that are back', () => {
    const list = many('Grabwin', 5)
    expect(reshownNames(list, NOW, { grabwin: '2026-11-20', other: '2026-11-20' })).toEqual(['grabwin'])
    expect(reshownNames(list, NOW, { grabwin: '2026-12-20' })).toEqual([])
  })
})
