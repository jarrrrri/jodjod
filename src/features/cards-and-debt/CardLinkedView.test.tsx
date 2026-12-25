// JJ-143: the card page row "รายการที่ใช้บัตรนี้" and the view mode of the linked rows page.
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, describe, expect, it, vi } from 'vitest'
import type { CardView } from '../../lib/calculators'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.stubGlobal('window', globalThis)

const { useSyncExternalStore } = React
const useLiveSnapshot: typeof useSyncExternalStore = (subscribe, getSnapshot) => useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
Object.assign(React, { useSyncExternalStore: useLiveSnapshot })
afterAll(() => Object.assign(React, { useSyncExternalStore }))

const { useData } = await import('../../store/data')
const { LinkedRow } = await import('./CardsTab')
const { CardLinkedPage } = await import('./CardDeleteSheets')

const card = { id: 'c1', card_name: 'บัตรทดสอบ', installments: [], subscriptions: [], owed: 0 } as unknown as CardView
const tx = (id: string, amount: number, type: string) => ({ id, card_id: 'c1', amount, type, item_title: `รายการ${id}`, metadata: {}, category: 'อื่นๆ', tx_date: new Date(2026, 11, 20, 12).toISOString() })
const text = (html: string) => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const load = (rows: unknown[]) => useData.setState({ transactions: rows, cards: [], accounts: [], status: 'ready' } as never)

describe('card page row (JJ-143)', () => {
  it('shows "เพิ่ม" instead of ">" with no linked rows (JJ-145)', () => {
    load([])
    const h = renderToStaticMarkup(<LinkedRow card={card} />)
    expect(text(h)).toContain('ยังไม่มีรายการ')
    expect(h).toContain('aria-label="เพิ่มรายการที่ใช้บัตรนี้"')
    expect(h).not.toContain('lucide-chevron-right')
    expect(h.startsWith('<div')).toBe(true)
  })
  it('shows count and net sum (refunds take away)', () => {
    load([tx('a', 500, 'EXPENSE'), tx('b', 200, 'EXPENSE'), tx('c', 100, 'INCOME')])
    const t = text(renderToStaticMarkup(<LinkedRow card={card} />))
    expect(t).toContain('รายการที่ใช้บัตรนี้')
    expect(t).toContain('3 รายการ · รวม ฿600')
  })
})

describe('linked rows page, view mode (JJ-143)', () => {
  it('has the edit note and no delete-card bar', () => {
    load([tx('a', 500, 'EXPENSE')])
    const t = text(renderToStaticMarkup(<CardLinkedPage card={card} view />))
    expect(t).toContain('แตะรายการเพื่อแก้ไขหรือลบ')
    expect(t).toContain('ลบหลายรายการ')
    expect(t).not.toContain('ลบบัตรนี้')
    expect(t).not.toContain('ไม่ลบบัตร')
  })
  it('keeps the delete bar outside view mode', () => {
    load([tx('a', 500, 'EXPENSE')])
    const t = text(renderToStaticMarkup(<CardLinkedPage card={card} />))
    expect(t).toContain('ลบบัตรนี้')
  })
  it('empty text is neutral in view mode', () => {
    load([])
    expect(text(renderToStaticMarkup(<CardLinkedPage card={card} view />))).not.toContain('ลบบัตรได้เลย')
  })
})
