// JJ-05: the chat in select mode and with a message swiped open. All data is made up.
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand/vanilla'
import type { Account, Transaction } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.stubGlobal('window', globalThis)
vi.mock('zustand', async () => {
  const { useSyncExternalStore } = await import('react')
  const { createStore } = await import('zustand/vanilla')
  return {
    create: (init: StateCreator<unknown>) => {
      const api = createStore(init)
      const useStore = (select = (s: unknown) => s) => useSyncExternalStore(api.subscribe, () => select(api.getState()), () => select(api.getState()))
      return Object.assign(useStore, api)
    },
  }
})

const { useData } = await import('../../store/data')
const { useUi } = await import('../../store/ui')
const { ChatTab } = await import('./ChatTab')
const { startSelect, stopSelect, setOpen, tapAction, useMessageSelect } = await import('./messageSelect')

const main: Account = {
  id: 'main', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'บัญชีหลัก', institution: null, base_amount: 1000, value_updated_at: null,
  sort_order: 0, color: 0, show_in_chat: true, is_default: true, created_at: '',
}
const tx = (over: Partial<Transaction>): Transaction => ({
  id: crypto.randomUUID(), user_id: 'u', item_title: 'ข้าว', amount: 40, category: 'อาหาร', category_id: null, type: 'EXPENSE', payment_method: 'CASH_TRANSFER',
  card_id: null, card_name_snapshot: null, account_id: null, to_account_id: null, tx_date: new Date().toISOString(), is_edited: false, metadata: {}, created_at: '', ...over,
} as Transaction)
const a = tx({ id: 'a', item_title: 'ข้าว', metadata: { message_id: 'm1', message_text: 'ข้าว 40, กาแฟ 65' } })
const b = tx({ id: 'b', item_title: 'กาแฟ', amount: 65, metadata: { message_id: 'm1', message_text: 'ข้าว 40, กาแฟ 65' } })
const c = tx({ id: 'c', item_title: 'ค่ารถ', amount: 30, metadata: { message_id: 'm2', message_text: 'ค่ารถ 30' } })

const render = () => renderToStaticMarkup(<ChatTab />)
const checks = (html: string) => [...html.matchAll(/<button type="button" aria-pressed="(true|false)" aria-label="เลือกข้อความ ([^"]*)"/g)].map((x) => [x[2], x[1]])
const deleteButton = (html: string) => /<button type="button"( disabled="")?[^>]*><svg[^>]*lucide-trash[^>]*>.*?<\/svg>ลบ<\/button>/.exec(html)

beforeEach(() => {
  useData.setState({ accounts: [main], transactions: [a, b, c], cards: [], profile: null, user: { id: 'u' } as never, status: 'ready' })
  useUi.setState({ chatWalletId: null, payWith: null, today: new Date(), sheets: [] })
  stopSelect()
})

describe('outside select mode', () => {
  it('has a small "เลือก" button beside the heading, rows open the edit sheet, and no checks', () => {
    const html = render()
    expect(html).toMatch(/แชทจดบันทึก<\/h1><button type="button" aria-label="เลือกข้อความเพื่อลบ"[^>]*>เลือก<\/button>/)
    expect(html).toContain('aria-label="แก้ไขหรือลบ ข้าว ')
    expect(checks(html)).toEqual([])
    expect(html).not.toContain('inert')
    expect(html).not.toContain('ลบข้อความนี้')
    expect(html).toContain('<form')
  })

  it('rows can be swiped: touch-action pan-y keeps vertical scrolling', () => {
    expect(render()).toContain('[touch-action:pan-y]')
  })

  it('a message swiped open shows its delete button on the left, moved 72px; only that one', () => {
    setOpen('m1')
    const html = render()
    expect(html.match(/aria-label="ลบข้อความนี้"/g)).toHaveLength(1)
    expect(html).toContain('border-[#E11D48]')
    expect(html).toContain('translateX(72px)')
    expect(html.indexOf('ลบข้อความนี้')).toBeLessThan(html.indexOf('ข้าว 40, กาแฟ 65'))
    expect(html.indexOf('ลบข้อความนี้')).toBeLessThan(html.indexOf('ค่ารถ 30'))
  })
})

describe('select mode', () => {
  it('"เลือก" with none picked: cancel, "แตะข้อความที่จะลบ", delete disabled; composer hidden', () => {
    startSelect()
    const html = render()
    expect(html).toContain('>ยกเลิก</button>')
    expect(html).toContain('แตะข้อความที่จะลบ')
    expect(html).not.toContain('เลือกข้อความเพื่อลบ')
    expect(deleteButton(html)?.[1]).toBe(' disabled=""')
    expect(html).toMatch(/<div class="hidden"><div class="flex shrink-0 flex-col gap-2 border-t[^"]*">.*<form/)
  })

  it('a long press picks that message: "เลือกแล้ว 1 ข้อความ", its check pressed, delete enabled', () => {
    startSelect('m1')
    const html = render()
    expect(html).toContain('เลือกแล้ว 1 ข้อความ')
    expect(checks(html)).toEqual([
      ['ข้าว 40, กาแฟ 65', 'true'],
      ['ค่ารถ 30', 'false'],
    ])
    expect(html).toContain('bg-[#4F46E5]')
    expect(deleteButton(html)?.[1]).toBeUndefined()
  })

  it('the message content is inert so its own buttons never run; no swipe button', () => {
    setOpen('m1')
    startSelect('m1')
    const html = render()
    expect(html.match(/inert=""/g)).toHaveLength(2)
    expect(html).not.toContain('ลบข้อความนี้')
  })

  it('counts only picked messages still in the feed', () => {
    startSelect('m1')
    useMessageSelect.setState({ selected: ['m1', 'm2', 'gone'] })
    expect(render()).toContain('เลือกแล้ว 2 ข้อความ')
  })
})

describe('what a tap does', () => {
  const tap = (over: Partial<Parameters<typeof tapAction>[0]>) => tapAction({ swallow: false, selecting: false, anyOpen: false, onDeleteButton: false, ...over })
  it('goes to the row (edit sheet) as before', () => expect(tap({})).toBe('pass'))
  it('right after a swipe or long press is swallowed', () => {
    expect(tap({ swallow: true })).toBe('swallow')
    expect(tap({ swallow: true, selecting: true })).toBe('swallow')
  })
  it('toggles in select mode', () => expect(tap({ selecting: true })).toBe('toggle'))
  it('closes the message swiped open, but not when on its delete button', () => {
    expect(tap({ anyOpen: true })).toBe('close')
    expect(tap({ anyOpen: true, onDeleteButton: true })).toBe('pass')
  })
})
