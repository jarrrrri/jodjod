// JJ-38: which wallet becomes the default when one is deleted. All wallets are made up.
import { describe, expect, it } from 'vitest'
import type { Account } from '../types/database'
import { nextDefaultWallet } from './wallets'

const wallet = (over: Partial<Account>): Account => ({
  id: 'w',
  user_id: 'u',
  kind: 'bank',
  type: 'บัญชีธนาคาร',
  name: 'กระเป๋า',
  institution: null,
  base_amount: 0,
  value_updated_at: null,
  sort_order: 1,
  color: 0,
  show_in_chat: true,
  is_default: false,
  created_at: '',
  ...over,
})

describe('nextDefaultWallet', () => {
  it('takes the lowest sort_order among spending wallets', () => {
    const main = wallet({ id: 'main', is_default: true, sort_order: 0 })
    const list = [
      main,
      wallet({ id: 'cash1', kind: 'cash', sort_order: 5 }),
      wallet({ id: 'bank2', kind: 'bank', sort_order: 3 }),
    ]
    expect(nextDefaultWallet(list, 'main')?.id).toBe('bank2')
  })

  it('puts spending before savings even when savings sort first', () => {
    const main = wallet({ id: 'main', is_default: true, sort_order: 0 })
    const list = [
      main,
      wallet({ id: 'save1', kind: 'save', sort_order: 0 }),
      wallet({ id: 'ew', kind: 'ewallet', sort_order: 9 }),
    ]
    expect(nextDefaultWallet(list, 'main')?.id).toBe('ew')
  })

  it('removing main skips archived wallet', () => {
    const main = wallet({ id: 'main', is_default: true, sort_order: 0 })
    const list = [
      main,
      wallet({ id: 'gone', kind: 'bank', sort_order: 1, archived_at: '2026-12-01T00:00:00Z' }),
      wallet({ id: 'cash', kind: 'cash', sort_order: 2 }),
    ]
    expect(nextDefaultWallet(list, 'main')?.id).toBe('cash')
  })

  it('skips investments even with a lower sort_order, then takes savings', () => {
    const main = wallet({ id: 'main', is_default: true, sort_order: 0 })
    const list = [
      main,
      wallet({ id: 'fund', kind: 'invest', sort_order: 0 }),
      wallet({ id: 'save', kind: 'save', sort_order: 4 }),
    ]
    expect(nextDefaultWallet(list, 'main')?.id).toBe('save')
  })

  it('removing main returns undefined when no other active wallet', () => {
    const main = wallet({ id: 'main', is_default: true, sort_order: 0 })
    const list = [
      main,
      wallet({ id: 'fund', kind: 'invest' }),
      wallet({ id: 'gone', archived_at: '2026-12-01T00:00:00Z' }),
    ]
    expect(nextDefaultWallet(list, 'main')).toBeUndefined()
  })

  it('removing non‑default selects main', () => {
    const main = wallet({ id: 'main', is_default: true, sort_order: 0 })
    const list = [main, wallet({ id: 'b', sort_order: 1 })]
    expect(nextDefaultWallet(list, 'b')?.id).toBe('main')
  })

  it('an unknown id leaves the default as the first wallet', () => {
    const main = wallet({ id: 'main', is_default: true, sort_order: 0 })
    const list = [wallet({ id: 'b', sort_order: 1 }), main]
    expect(nextDefaultWallet(list, 'nope')?.id).toBe('main')
  })

  it('keeps the input order for the same sort_order', () => {
    const main = wallet({ id: 'main', is_default: true, sort_order: 0 })
    const list = [
      main,
      wallet({ id: 'x', kind: 'bank', sort_order: 2 }),
      wallet({ id: 'y', kind: 'cash', sort_order: 2 }),
    ]
    expect(nextDefaultWallet(list, 'main')?.id).toBe('x')
  })

  it('handles negative sort_order', () => {
    const main = wallet({ id: 'main', is_default: true, sort_order: 0 })
    const list = [main, wallet({ id: 'neg', kind: 'bank', sort_order: -1 })]
    expect(nextDefaultWallet(list, 'main')?.id).toBe('neg')
  })

  it('returns undefined when list empty', () => {
    expect(nextDefaultWallet([], 'main')).toBeUndefined()
  })

  it('does not mutate the original array', () => {
    const main = wallet({ id: 'main', is_default: true, sort_order: 0 })
    const list = [main, wallet({ id: 's', kind: 'save', sort_order: 1 })]
    const before = JSON.stringify(list)
    const result = nextDefaultWallet(list, 'main')
    expect(JSON.stringify(list)).toBe(before)
    expect(result?.id).toBe('s')
  })
})
