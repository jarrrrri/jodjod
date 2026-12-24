// JJ-115: the amount in "แก้ไขรายการจาก Statement" is a money field. All data is made up.
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { ImportRow } from '../../lib/statement/match'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.stubGlobal('window', globalThis)

const { RowEditor } = await import('./RowEditor')

const line = { txDate: '2026-12-01', postDate: '2026-12-02', description: 'TEST SHOP', amount: 12345, kind: 'purchase' as const }
const row: ImportRow = { id: 'r1', card: 0, line, date: '2026-12-01', title: 'ร้านตัวอย่าง', amount: 12345, category: { category: 'อาหาร', category_id: null }, payment: false, on: true, locked: false }

describe('RowEditor amount', () => {
  it('prefills with thousands commas and 2 decimals', () => {
    const html = renderToStaticMarkup(<RowEditor row={row} statement={null} onClose={() => {}} onSave={() => {}} onRemove={() => {}} />)
    expect(html).toContain('value="12,345.00"')
  })
})
