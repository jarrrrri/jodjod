import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { Slip } from './readSlip'
import type { BatchRowState } from './SlipBatchList'
import type { SlipPicked } from './slipCaption'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.stubGlobal('window', globalThis)

const { SlipBatchList } = await import('./SlipBatchList')

// Made-up slips.
const day = new Date(2026, 11, 22, 14, 5)
const slip = (ref: string, payee: string, amount: number) => ({ amount, date: day, ref, payee }) as Slip
const row = (item: BatchRowState['item'], ticked = false, saved = false, picked: SlipPicked = {}): BatchRowState => ({ item, ticked, saved, picked })
const noop = () => {}
const html = (rows: BatchRowState[]) =>
  renderToStaticMarkup(
    <SlipBatchList rows={rows} data={{ custom: [], cards: [], accounts: [], payWith: null, chatWalletId: null }} onToggle={noop} onPick={noop} onForm={noop} onSave={noop} />,
  )

describe('SlipBatchList', () => {
  const rows = [
    row({ status: 'ready', slip: slip('a', 'ร้านทดสอบ หนึ่ง', 120) }, true),
    row({ status: 'ready', slip: slip('b', 'ร้านทดสอบ สอง', 80) }, false),
    row({ status: 'duplicate', slip: slip('a', 'ร้านทดสอบ หนึ่ง', 120) }),
    row({ status: 'failed' }),
    row({ status: 'needsForm', slip: { payee: 'ร้านทดสอบ สาม', date: day } as Slip }),
  ]
  const out = html(rows)

  it('counts only the ticked rows on the save button', () => {
    expect(out).toContain('บันทึก 1 สลิป')
  })
  it('disables the checkbox of duplicate, failed and needsForm rows', () => {
    const boxes = out.match(/<input[^>]*>/g)!
    expect(boxes).toHaveLength(5)
    expect(boxes.map((b) => /disabled/.test(b))).toEqual([false, false, true, true, true])
    expect(boxes.map((b) => /checked/.test(b.replace('disabled', '')))).toEqual([true, false, false, false, false])
  })
  it('offers the form only for a needsForm row', () => {
    expect(out.match(/กรอกเพิ่ม/g)).toHaveLength(1)
  })
  it('lets only the ready rows change category and payment', () => {
    expect(out.match(/aria-expanded="false"/g)).toHaveLength(4)
    expect(out).toContain('หมวดและบัญชีของสลิปที่ 1')
    expect(out).toContain('หมวดและบัญชีของสลิปที่ 2')
    expect(out).not.toContain('หมวดและบัญชีของสลิปที่ 3')
  })
  it('shows a pick on its own row only', () => {
    const o = html([
      row({ status: 'ready', slip: slip('a', 'ร้านทดสอบ', 1) }, true, false, { category: { category: 'เดินทาง', category_id: null } }),
      row({ status: 'ready', slip: slip('b', 'ร้านทดสอบ', 2) }, true),
    ])
    expect(o.match(/>เดินทาง</g)).toHaveLength(1)
    expect(o.match(/หมวดที่ตรวจพบ/g)).toHaveLength(1)
  })
  it('shows a saved row as saved and unticks it from the count', () => {
    const o = html([row({ status: 'needsForm', slip: slip('c', 'ร้านทดสอบ', 10) }, true, true)])
    expect(o).toContain('บันทึกแล้ว')
    expect(o).not.toContain('กรอกเพิ่ม')
    expect(o).toContain('ไม่ได้เลือกสลิป')
  })
})

describe('SlipBatchList remark (JJ-165)', () => {
  const account = { id: 'main', user_id: 'u', kind: 'bank' as const, type: 'บัญชีธนาคาร', name: 'บัญชีหลัก', institution: null, base_amount: 0, value_updated_at: null, sort_order: 0, color: 0, show_in_chat: true, is_default: true, created_at: '' }
  const withData = (rows: BatchRowState[], accounts: (typeof account)[]) =>
    renderToStaticMarkup(
      <SlipBatchList rows={rows} data={{ custom: [], cards: [], accounts, payWith: null, chatWalletId: null }} onToggle={noop} onPick={noop} onForm={noop} onSave={noop} />,
    )
  const ready = [row({ status: 'ready', slip: slip('a', 'ร้านทดสอบ หนึ่ง', 120) }, true), row({ status: 'ready', slip: slip('b', 'ร้านทดสอบ สอง', 80) }, true)]
  const copy = 'เช็กอีกครั้งว่าแต่ละสลิปจ่ายถูกบัญชีหรือบัตรไหม แตะเพื่อเปลี่ยนได้'

  it('shows the note once, above the save button', () => {
    const o = withData(ready, [account])
    expect(o.match(new RegExp(copy, 'g'))).toHaveLength(1)
    expect(o.indexOf(copy)).toBeLessThan(o.indexOf('บันทึก 2 สลิป'))
  })
  it('has no note without wallets or cards', () => {
    expect(withData(ready, [])).not.toContain('เช็กอีกครั้ง')
  })
  it('has no note when no row can be saved', () => {
    const none = [row({ status: 'duplicate', slip: slip('a', 'ร้านทดสอบ หนึ่ง', 120) }), row({ status: 'failed' }), row({ status: 'ready', slip: slip('c', 'ร้านทดสอบ สาม', 50) }, true, true)]
    expect(withData(none, [account])).not.toContain('เช็กอีกครั้ง')
  })
})
