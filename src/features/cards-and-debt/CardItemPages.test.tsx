// JJ-145: card page rows (0 items: "เพิ่ม", 1+: ">") and the two full pages.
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

const { ItemRow } = await import('./CardsTab')
const { CardInstallmentsPage, CardSubscriptionsPage } = await import('./CardItemPages')

const text = (html: string) => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const noop = () => {}
const row = (count: number) => renderToStaticMarkup(<ItemRow title="รายการผ่อนชำระ" count={count} summary="2 รายการ · ฿1,000 / เดือน" addLabel="เพิ่มรายการผ่อนชำระ" onOpen={noop} onAdd={noop} />)

describe('ItemRow', () => {
  it('0 items: sub text, add button, no chevron, row is not a button', () => {
    const h = row(0)
    expect(text(h)).toContain('ยังไม่มีรายการ')
    expect(h).toContain('aria-label="เพิ่มรายการผ่อนชำระ"')
    expect(h).not.toContain('lucide-chevron-right')
    expect(h.startsWith('<div')).toBe(true)
    expect(h.match(/<button/g)).toHaveLength(1)
  })
  it('1+ items: whole row is a button with a chevron and no add', () => {
    const h = row(2)
    expect(h.startsWith('<button')).toBe(true)
    expect(h).toContain('lucide-chevron-right')
    expect(text(h)).toContain('2 รายการ · ฿1,000 / เดือน')
    expect(h).not.toContain('เพิ่ม')
    expect(h).not.toContain('aria-expanded')
  })
})

const inst = { id: 'i1', item_name: 'ทีวี', monthly_amount: 500, total_months: 10, paid: 2, remaining: 4000, closed: false }
const sub = { id: 's1', service_name: 'Netflix', monthly_amount: 300, cycle_months: 1, billing_day: 5, auto_record: true, start_date: '2026-01-05', billed_through: '2026-01-01' }
const mk = (o: object) => ({ id: 'c1', card_name: 'บัตรทดสอบ', installments: [], subscriptions: [], installmentMonthly: 0, ...o }) as unknown as CardView

describe('installments page', () => {
  it('header, item and add button', () => {
    const t = text(renderToStaticMarkup(<CardInstallmentsPage card={mk({ installments: [inst], installmentMonthly: 500 })} />))
    expect(t).toContain('รายการผ่อนชำระ บัตรทดสอบ')
    expect(t).toContain('1 รายการ · ฿500 / เดือน')
    expect(t).toContain('ทีวี')
    expect(t).toContain('เพิ่มรายการผ่อน')
  })
  it('empty state keeps the page and the add button', () => {
    const h = renderToStaticMarkup(<CardInstallmentsPage card={mk({})} />)
    expect(text(h)).toContain('0 รายการ · ฿0 / เดือน')
    expect(text(h)).toContain('ไม่มีรายการผ่อนชำระในบัตรนี้')
    expect(text(h)).toContain('เพิ่มรายการผ่อน')
    expect(h).toContain('aria-label="กลับ"')
  })
})

describe('recurring page', () => {
  it('header, item and add button', () => {
    const t = text(renderToStaticMarkup(<CardSubscriptionsPage card={mk({ subscriptions: [sub] })} />))
    expect(t).toContain('รายจ่ายประจำ บัตรทดสอบ')
    expect(t).toContain('1 รายการ · เฉลี่ย ฿300 / เดือน')
    expect(t).toContain('Netflix')
    expect(t).toContain('เพิ่มรายจ่ายประจำ')
  })
  it('empty state', () => {
    const t = text(renderToStaticMarkup(<CardSubscriptionsPage card={mk({})} />))
    expect(t).toContain('0 รายการ · เฉลี่ย ฿0 / เดือน')
    expect(t).toContain('ยังไม่มีรายจ่ายประจำที่ผูกกับบัตรนี้')
  })
})
