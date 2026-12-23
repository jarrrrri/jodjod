import type { Account } from '../types/database'
import { activeWallets, isLastWallet } from './wallets'
import { describe, expect, it } from 'vitest'

const acc = (over: Partial<Account>): Account => ({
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

describe('activeWallets', () => {
  it('returns empty array when no accounts', () => {
    expect(activeWallets([])).toEqual([])
  })

  it('includes a single bank wallet', () => {
    const a = acc({ id: 'a', kind: 'bank' })
    expect(activeWallets([a])).toEqual([a])
  })

  it('excludes archived accounts', () => {
    const a = acc({ id: 'a', archived_at: '2023-01-01' })
    expect(activeWallets([a])).toEqual([])
  })

  it('excludes investment accounts', () => {
    const a = acc({ id: 'a', kind: 'invest' })
    expect(activeWallets([a])).toEqual([])
  })

  it('includes save accounts', () => {
    const a = acc({ id: 'a', kind: 'save' })
    expect(activeWallets([a])).toEqual([a])
  })
})

describe('isLastWallet', () => {
  it('returns false for empty list', () => {
    expect(isLastWallet([], 'a')).toBe(false)
  })

  it('returns true when the only active wallet matches the id', () => {
    const a = acc({ id: 'a', kind: 'bank' })
    expect(isLastWallet([a], 'a')).toBe(true)
  })

  it('returns false when another active wallet exists', () => {
    const a = acc({ id: 'a', kind: 'bank' })
    const b = acc({ id: 'b', kind: 'ewallet' })
    expect(isLastWallet([a, b], 'a')).toBe(false)
  })

  it('ignores archived wallets when checking last wallet', () => {
    const a = acc({ id: 'a', kind: 'bank' })
    const b = acc({ id: 'b', kind: 'bank', archived_at: '2026-01-01' })
    expect(isLastWallet([a, b], 'a')).toBe(true)
  })

  it('ignores investment wallets when checking last wallet', () => {
    const a = acc({ id: 'a', kind: 'bank' })
    const i1 = acc({ id: 'i1', kind: 'invest' })
    const i2 = acc({ id: 'i2', kind: 'invest' })
    expect(isLastWallet([a, i1, i2], 'a')).toBe(true)
  })

  it('considers save wallets as active', () => {
    const a = acc({ id: 'a', kind: 'bank' })
    const s = acc({ id: 's', kind: 'save' })
    expect(isLastWallet([a, s], 'a')).toBe(false)
  })

  it('returns false when id does not match the only active wallet', () => {
    const a = acc({ id: 'a', kind: 'bank' })
    expect(isLastWallet([a], 'x')).toBe(false)
  })
})
