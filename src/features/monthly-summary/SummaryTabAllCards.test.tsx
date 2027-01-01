// JJ-54: the "สรุปบัตรทุกใบ" button opens the page and back returns to the same month.
// No DOM library: call SummaryTab as a function with stubbed hooks (state kept by call order) and walk the element tree.
import type { ReactElement, ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand/vanilla'
import type { CreditCard, Transaction } from '../../types/database'

const hooks = vi.hoisted(() => ({ state: [] as unknown[], i: 0 }))
vi.mock('react', async (original) => {
  const real = await original<typeof import('react')>()
  const useState = (init: unknown) => {
    const k = hooks.i++
    if (!(k in hooks.state)) hooks.state[k] = typeof init === 'function' ? (init as () => unknown)() : init
    return [hooks.state[k], (v: unknown) => (hooks.state[k] = typeof v === 'function' ? (v as (p: unknown) => unknown)(hooks.state[k]) : v)]
  }
  const useMemo = (f: () => unknown) => f()
  const useEffect = () => {}
  const useLayoutEffect = () => {}
  const useCallback = (f: unknown) => f
  const useRef = (init: unknown) => {
    const k = hooks.i++
    if (!(k in hooks.state)) hooks.state[k] = { current: init }
    return hooks.state[k]
  }
  const stubs = { useState, useMemo, useEffect, useLayoutEffect, useCallback, useRef }
  return { ...real, default: { ...real, ...stubs }, ...stubs }
})
vi.mock('zustand', async () => {
  const { createStore } = await import('zustand/vanilla')
  return {
    create: (init: StateCreator<unknown>) => {
      const api = createStore(init)
      return Object.assign((select = (s: unknown) => s) => select(api.getState()), api)
    },
  }
})
vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.stubGlobal('window', globalThis)
vi.stubGlobal('history', { pushState: () => {}, replaceState: () => {}, go: () => {} })

const { useData } = await import('../../store/data')
const { useUi } = await import('../../store/ui')
const { SummaryTab } = await import('./SummaryTab')
const { AllCardsSummary } = await import('./AllCardsSummary')
const { MonthPicker } = await import('./MonthPicker')
const { CategoryTransactions } = await import('./CategoryTransactions')

// Fake data: one card with a bill (so the button shows), today 20 Dec 2569.
const TODAY = new Date(2026, 11, 20, 12)
const A = {
  id: 'A', user_id: 'u', bank_name: 'Fake Bank', card_name: 'บัตรเอ', last_four_digits: '0000', card_color: '#000000', credit_limit: 80000,
  initial_balance: 9300, interest_rate: 16, statement_day: 3, due_day: 23, is_pinned: false, sort_order: 0, limit_group: null, created_at: '',
} as CreditCard
const charge = {
  id: 't1', user_id: 'u', tx_date: new Date(2026, 11, 4, 12).toISOString(), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'x', amount: 1000,
  payment_method: 'CREDIT_CARD', card_id: 'A', card_name_snapshot: null, account_id: null, is_edited: false, metadata: {}, created_at: '',
} as Transaction

type El = ReactElement<{
  children?: ReactNode
  onClick?: () => void
  role?: string
  'aria-label'?: string
  year?: number
  month?: number
  onBack?: () => void
  cat?: unknown
  categories?: { key: string; category: string; category_id: string | null }[]
  onOpen?: (c: unknown) => void
}>
const textOf = (node: ReactNode): string =>
  Array.isArray(node) ? node.map(textOf).join('') : node && typeof node === 'object' && 'props' in node ? textOf((node as El).props.children) : typeof node === 'string' || typeof node === 'number' ? String(node) : ''
const buttons = (node: ReactNode, out: El[] = []): El[] => {
  if (Array.isArray(node)) node.forEach((n) => buttons(n, out))
  else if (node && typeof node === 'object' && 'props' in node) {
    const el = node as El
    if (el.type === 'button') out.push(el)
    buttons(el.props.children, out)
  }
  return out
}
const render = () => {
  hooks.i = 0
  return SummaryTab() as El
}
const button = (tree: El, match: (b: El) => boolean) => buttons(tree).find(match)!
const allCardsButton = (tree: El) => button(tree, (b) => textOf(b.props.children).includes('สรุปบัตรทุกใบ'))
type Picker = ReactElement<{ back: number; onChange: (n: number) => void }>
const findPicker = (node: ReactNode): Picker | undefined => {
  if (Array.isArray(node)) return node.map(findPicker).find(Boolean)
  if (!node || typeof node !== 'object' || !('props' in node)) return undefined
  const el = node as El
  return (el.type === MonthPicker ? (el as unknown as Picker) : undefined) ?? findPicker(el.props.children)
}
const picker = (tree: El) => findPicker(tree)!

beforeEach(() => {
  hooks.state = []
  useUi.setState({ today: TODAY, summaryBack: 0 })
  useData.setState({ cards: [A], transactions: [charge], installments: [], subscriptions: [], loans: [], accounts: [], status: 'ready' })
})

describe('SummaryTab → สรุปบัตรทุกใบ', () => {
  it('the button shows when there are cards and opens the page for this month; back returns to it', () => {
    const tree = render()
    expect(textOf(allCardsButton(tree).props.children)).toContain('บิลที่ยังต้องจ่าย ฿9,300 · ครบถัดไป 23 ธ.ค.')
    allCardsButton(tree).props.onClick!()

    const page = render()
    expect(page.type).toBe(AllCardsSummary)
    expect(page.props).toMatchObject({ year: 2026, month: 11 })
    page.props.onBack!()

    expect(picker(render()).props.back).toBe(0)
  })

  it('past month: the page gets that month and back returns to it', () => {
    picker(render()).props.onChange(2) // ตุลาคม 2569
    allCardsButton(render()).props.onClick!()

    const page = render()
    expect(page.type).toBe(AllCardsSummary)
    expect(page.props).toMatchObject({ year: 2026, month: 9 })
    page.props.onBack!()

    expect(picker(render()).props.back).toBe(2)
  })

  it('no cards: no button', () => {
    useData.setState({ cards: [], transactions: [] })
    expect(buttons(render()).some((b) => textOf(b.props.children).includes('สรุปบัตรทุกใบ'))).toBe(false)
  })
})

// JJ-172: a category row opens that category's page; back returns to the summary in the same month.
const findPie = (node: ReactNode): El | undefined => {
  if (Array.isArray(node)) return node.map(findPie).find(Boolean)
  if (!node || typeof node !== 'object' || !('props' in node)) return undefined
  const el = node as El
  return el.props.onOpen && el.props.categories ? el : findPie(el.props.children)
}

describe('SummaryTab → category page', () => {
  it('a category row opens the page with that category; back returns to the summary', () => {
    const pie = findPie(render())!
    expect(pie.props.categories!.map((c) => c.key)).toEqual(['อาหาร'])
    pie.props.onOpen!(pie.props.categories![0])

    const page = render()
    expect(page.type).toBe(CategoryTransactions)
    expect(page.props.cat).toEqual({ category: 'อาหาร', category_id: null })
    page.props.onBack!()

    const back = render()
    expect(back.type).not.toBe(CategoryTransactions)
    expect(findPie(back)).toBeTruthy()
  })

  it('a month changed while the page is open carries back to the summary', () => {
    const pie = findPie(render())!
    pie.props.onOpen!(pie.props.categories![0])
    useUi.setState({ summaryBack: 1 }) // the page's MonthPicker writes the shared store
    render().props.onBack!()
    expect(picker(render()).props.back).toBe(1)
  })
})
