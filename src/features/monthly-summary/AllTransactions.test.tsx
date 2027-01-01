// JJ-171: select mode and bulk delete on "รายการทั้งหมด". Fake data only.
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Transaction } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.stubGlobal('window', globalThis)
vi.stubGlobal('history', { pushState: () => {}, back: () => {} })
const deleteTransactions = vi.fn<(ids: string[]) => Promise<boolean>>()
vi.mock('../../store/data', async (orig) => ({ ...(await orig<typeof import('../../store/data')>()), deleteTransactions: (ids: string[]) => deleteTransactions(ids) }))

const { useSyncExternalStore } = React
const useLiveSnapshot: typeof useSyncExternalStore = (subscribe, getSnapshot) => useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
Object.assign(React, { useSyncExternalStore: useLiveSnapshot })
afterAll(() => Object.assign(React, { useSyncExternalStore }))

const { useData } = await import('../../store/data')
const { useUi } = await import('../../store/ui')
const { AllTransactions, ActionRow, Row } = await import('./AllTransactions')
const { bulkDelete, confirmBulkDelete, REOPEN_WARNING, RECALC_NOTE } = await import('./allTxDelete')
const { filterRows, monthRows } = await import('../../lib/allTransactions')
const { toggleAll, allPicked } = await import('../../lib/txSelection')

const TODAY = new Date(2026, 11, 20, 12)
let seq = 0
const tx = (over: Partial<Transaction> = {}): Transaction => ({
  id: `t${++seq}`, user_id: 'u', tx_date: new Date(2026, 11, 1 + (seq % 20), 12).toISOString(), type: 'EXPENSE', category: 'อื่นๆ', category_id: null,
  item_title: `รายการ${seq}`, amount: 100, payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null,
  is_edited: false, metadata: {}, created_at: '', ...over,
})
const text = (html: string) => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const load = (rows: Transaction[]) => useData.setState({ transactions: rows, cards: [], deletedCards: [], accounts: [], categories: [], status: 'ready' } as never)
const noop = () => {}
const row = (over: Partial<Parameters<typeof ActionRow>[0]>) =>
  renderToStaticMarkup(<ActionRow selecting={false} n={0} all={false} onStart={noop} onCancel={noop} onToggleAll={noop} onDelete={noop} {...over} />)
const lastSheet = () => useUi.getState().sheets.at(-1) as Extract<ReturnType<typeof useUi.getState>['sheets'][number], { kind: 'confirm' }>

beforeEach(() => {
  deleteTransactions.mockReset()
  useUi.setState({ today: TODAY, summaryBack: 0, sheets: [], toast: null })
})

describe('action row button states', () => {
  it('normal: indigo "ลบรายการที่เลือก", no cancel or select all', () => {
    const h = row({})
    expect(text(h)).toContain('ลบรายการที่เลือก')
    expect(h).toContain('bg-indigo-600')
    expect(h).not.toContain('disabled')
    expect(text(h)).not.toContain('ยกเลิก')
    expect(text(h)).not.toContain('เลือกทั้งหมด')
  })
  it('select mode, 0 ticked: grey and disabled, with "ยกเลิก" and "เลือกทั้งหมด"', () => {
    const h = row({ selecting: true })
    expect(text(h)).toContain('ลบรายการที่เลือก')
    expect(h).toContain('disabled')
    expect(h).toContain('bg-slate-200')
    expect(text(h)).toContain('ยกเลิก')
    expect(text(h)).toContain('เลือกทั้งหมด')
  })
  it('select mode, n ticked: rose "ลบ n รายการ"; all ticked reads "ไม่เลือกเลย"', () => {
    const h = row({ selecting: true, n: 3, all: true })
    expect(text(h)).toContain('ลบ 3 รายการ')
    expect(h).toContain('bg-rose-600')
    expect(h).not.toContain('disabled')
    expect(text(h)).toContain('ไม่เลือกเลย')
    expect(text(h)).not.toContain('เลือกแล้ว')
  })
})

describe('rows', () => {
  it('select mode: checkbox role with aria-checked and a tick box instead of the chevron', () => {
    const t = tx()
    const on = renderToStaticMarkup(<Row t={t} custom={[]} onOpen={noop} tick={{ on: true, toggle: noop }} />)
    expect(on).toContain('role="checkbox"')
    expect(on).toContain('aria-checked="true"')
    expect(on).not.toContain('lucide-chevron-right')
    const off = renderToStaticMarkup(<Row t={t} custom={[]} onOpen={noop} tick={{ on: false, toggle: noop }} />)
    expect(off).toContain('aria-checked="false"')
  })
  it('normal mode: no checkbox role, chevron shown', () => {
    const h = renderToStaticMarkup(<Row t={tx()} custom={[]} onOpen={noop} />)
    expect(h).not.toContain('role="checkbox"')
    expect(h).toContain('lucide-chevron-right')
  })
})

describe('page', () => {
  it('shows the action row and a hidden polite live region; day header on the 16px edge', () => {
    load([tx(), tx({ type: 'INCOME' })])
    const h = renderToStaticMarkup(<AllTransactions onBack={noop} />)
    expect(text(h)).toContain('ลบรายการที่เลือก')
    expect(h).toMatch(/role="status" aria-live="polite" class="sr-only"/)
    expect(h).not.toContain('px-5')
  })
  it('hides the action row when the month has no rows', () => {
    load([])
    expect(text(renderToStaticMarkup(<AllTransactions onBack={noop} />))).not.toContain('ลบรายการที่เลือก')
  })
  it('select all takes every row of the month under the filter, beyond the first rendered page', () => {
    const rows = Array.from({ length: 150 }, () => tx())
    rows.push(tx({ type: 'INCOME' }))
    const month = monthRows(rows, 2026, 11)
    const all = toggleAll(new Set(), filterRows(month, 'all'))
    expect(all.size).toBe(151)
    const expense = filterRows(month, 'expense')
    const picked = toggleAll(new Set(), expense)
    expect(picked.size).toBe(150)
    expect(allPicked(picked, expense)).toBe(true)
    expect(toggleAll(picked, expense).size).toBe(0)
  })
})

describe('confirm dialog', () => {
  const bill = () => tx({ type: 'CARD_BILL_PAYMENT', amount: 500 })
  const loan = () => tx({ amount: 250, metadata: { loan_id: 'l1' } })
  it('title, totals of non-zero groups, closing sentence and buttons; no warning for plain rows', () => {
    confirmBulkDelete([tx({ amount: 284 }), tx({ type: 'INCOME', amount: 500 })], noop)
    const s = lastSheet()
    expect(s.title).toBe('ลบ 2 รายการ?')
    expect(s.body).toBe(`จ่าย ฿284 · รับ ฿500\n${RECALC_NOTE}`)
    expect(s.yes).toBe('ลบเลย')
  })
  it.each([
    ['bill only', [bill()]],
    ['loan only', [loan()]],
    ['both', [bill(), loan()]],
  ])('adds the warning line between totals and the closing sentence: %s', (_, rows) => {
    confirmBulkDelete(rows, noop)
    const lines = lastSheet().body.split('\n')
    expect(lines).toHaveLength(3)
    expect(lines[0]).toContain('ชำระบัตร/โอนเก็บ')
    expect(lines[1]).toBe(REOPEN_WARNING)
    expect(lines[2]).toBe(RECALC_NOTE)
  })
  it('opening the dialog deletes nothing', () => {
    confirmBulkDelete([tx()], noop)
    expect(deleteTransactions).not.toHaveBeenCalled()
  })
})

describe('bulk delete', () => {
  it('"ลบเลย" deletes every special row kind in one call, then leaves select mode with a toast', async () => {
    deleteTransactions.mockResolvedValue(true)
    const rows = [
      tx({ type: 'CARD_BILL_PAYMENT' }),
      tx({ metadata: { loan_id: 'l1' } }),
      tx({ type: 'TRANSFER', metadata: { transfer: 'wallet' } }),
      tx({ type: 'TRANSFER', metadata: { transfer: 'deposit' } }),
      tx({ type: 'TRANSFER', metadata: { transfer: 'withdraw' } }),
      tx({ metadata: { subscription_id: 's1' } }),
      tx({ metadata: { source: 'statement' } as Transaction['metadata'] }),
    ]
    const onDone = vi.fn()
    confirmBulkDelete(rows, onDone)
    lastSheet().onYes()
    await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce())
    expect(deleteTransactions).toHaveBeenCalledOnce()
    expect(deleteTransactions).toHaveBeenCalledWith(rows.map((t) => t.id))
    expect(useUi.getState().toast).toBe('ลบ 7 รายการแล้ว')
  })
  it('a failed save keeps select mode and ticks (onDone not called) and adds no success toast', async () => {
    deleteTransactions.mockResolvedValue(false)
    const onDone = vi.fn()
    expect(await bulkDelete(['a', 'b'], onDone)).toBe(false)
    expect(onDone).not.toHaveBeenCalled()
    expect(useUi.getState().toast).not.toBe('ลบ 2 รายการแล้ว')
  })
})
