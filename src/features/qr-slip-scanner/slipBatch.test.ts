import { describe, expect, it } from 'vitest'
import type { Slip } from './readSlip'
import { capBatch, classifyBatch, MAX_BATCH } from './slipBatch'

// Made-up slips.
const day = new Date(2026, 11, 22, 14, 5)
const slip = (ref: string, extra: Partial<Slip> = {}) => ({ amount: 100, date: day, ref, ...extra }) as Slip
const saved = (ref: string) => ({ metadata: { slip: { ref } } }) as never

describe('capBatch', () => {
  it('keeps the first 10 and says some were left out', () => {
    const r = capBatch(Array.from({ length: 12 }, (_, i) => i))
    expect(r.files).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
    expect(r.over).toBe(true)
  })
  it('keeps 10 or fewer as they are', () => {
    expect(capBatch(Array.from({ length: MAX_BATCH }, (_, i) => i))).toMatchObject({ over: false })
    expect(capBatch([1, 2]).files).toEqual([1, 2])
  })
})

describe('classifyBatch', () => {
  const cards = [{ id: 'c1', last_four_digits: '1111' }]
  it('marks clean slips ready', () => {
    expect(classifyBatch([slip('a')], cards, []).map((i) => i.status)).toEqual(['ready'])
  })
  it('marks a failed read', () => {
    expect(classifyBatch([null], cards, [])[0]).toEqual({ status: 'failed', slip: undefined })
  })
  it('marks a ref already saved as duplicate', () => {
    expect(classifyBatch([slip('a')], cards, [saved('a')])[0].status).toBe('duplicate')
  })
  it('marks the second slip with the same ref as duplicate, the first stays ready', () => {
    expect(classifyBatch([slip('a'), slip('b'), slip('a')], cards, []).map((i) => i.status)).toEqual(['ready', 'ready', 'duplicate'])
  })
  it('a failed read does not hide a later slip', () => {
    expect(classifyBatch([null, slip('a')], cards, []).map((i) => i.status)).toEqual(['failed', 'ready'])
  })
  it('needs the form when amount, date or card is missing, or for a card bill', () => {
    const r = classifyBatch([slip('a', { amount: undefined }), slip('b', { date: undefined }), slip('c', { payerCard: '9999' }), slip('d', { billCard: '1111' })], cards, [])
    expect(r.map((i) => i.status)).toEqual(['needsForm', 'needsForm', 'needsForm', 'needsForm'])
  })
  it('knows a card by its last four digits', () => {
    expect(classifyBatch([slip('a', { payerCard: '1111' })], cards, [])[0].status).toBe('ready')
  })
})
