import { describe, expect, it } from 'vitest'
import type { Account, WalletKind } from '../types/database'
import { walletGroups, nextDefaultWallet } from './wallets'

/**
 * Helper to build an Account with minimal required fields.
 * `over` can override any property (e.g., is_default, archived_at).
 */
function w(
  id: string,
  kind: WalletKind | 'invest',
  sort_order: number,
  over: Partial<Account> = {}
): Account {
  const base = {
    id,
    kind,
    sort_order,
    is_default: false,
    archived_at: null,
  } as Partial<Account>
  return { ...(base as Account), ...over } as Account
}

describe('walletGroups default first (JJ-39)', () => {
  it('case 1: a bank 1, b ewallet 2 D, c cash 3', () => {
    const accounts = [
      w('a', 'bank', 1),
      w('b', 'ewallet', 2, { is_default: true }),
      w('c', 'cash', 3),
    ]
    const groups = walletGroups(accounts).map((g) => g.wallets.map((x) => x.id))
    expect(groups).toEqual([['b', 'a', 'c'], []])
  })

  it('case 2: a bank 1, s1 save 2, s2 save 3 D', () => {
    const accounts = [
      w('a', 'bank', 1),
      w('s1', 'save', 2),
      w('s2', 'save', 3, { is_default: true }),
    ]
    const groups = walletGroups(accounts).map((g) => g.wallets.map((x) => x.id))
    expect(groups).toEqual([['a'], ['s2', 's1']])
  })

  it('case 3: a bank 5, b cash 2, c ewallet 9 D', () => {
    const accounts = [
      w('a', 'bank', 5),
      w('b', 'cash', 2),
      w('c', 'ewallet', 9, { is_default: true }),
    ]
    const groups = walletGroups(accounts).map((g) => g.wallets.map((x) => x.id))
    expect(groups).toEqual([['c', 'b', 'a'], []])
  })

  it('case 4: f invest 0 D, a bank 1', () => {
    const accounts = [
      w('f', 'invest', 0, { is_default: true }),
      w('a', 'bank', 1),
    ]
    const groups = walletGroups(accounts).map((g) => g.wallets.map((x) => x.id))
    expect(groups).toEqual([['a'], []])
  })

  it('case 5: b bank 2, a bank 1 (no default)', () => {
    const accounts = [
      w('b', 'bank', 2),
      w('a', 'bank', 1),
    ]
    const groups = walletGroups(accounts).map((g) => g.wallets.map((x) => x.id))
    expect(groups).toEqual([['a', 'b'], []])
  })

  it('case 6: empty list', () => {
    const groups = walletGroups([]).map((g) => g.wallets.map((x) => x.id))
    expect(groups).toEqual([[], []])
  })

  it('case 7: same sort_order, none default then with default', () => {
    const accounts1 = [
      w('x', 'bank', 1),
      w('y', 'bank', 1),
    ]
    const groups1 = walletGroups(accounts1).map((g) => g.wallets.map((x) => x.id))
    expect(groups1).toEqual([['x', 'y'], []])

    const accounts2 = [
      w('x', 'bank', 1),
      w('y', 'bank', 1, { is_default: true }),
    ]
    const groups2 = walletGroups(accounts2).map((g) => g.wallets.map((x) => x.id))
    expect(groups2).toEqual([['y', 'x'], []])
  })

  it('case 8: input array is not mutated (case 3)', () => {
    const original = [
      w('a', 'bank', 5),
      w('b', 'cash', 2),
      w('c', 'ewallet', 9, { is_default: true }),
    ]
    const beforeIds = original.map((a) => a.id)
    walletGroups(original)
    const afterIds = original.map((a) => a.id)
    expect(afterIds).toEqual(beforeIds)
  })
})

describe('nextDefaultWallet with default first (JJ-39)', () => {
  it('case 9: remove default bank', () => {
    const accounts = [
      w('a', 'bank', 3, { is_default: true }),
      w('b', 'save', 1),
      w('c', 'cash', 5),
      w('d', 'ewallet', 2),
    ]
    const next = nextDefaultWallet(accounts, 'a')
    expect(next?.id).toBe('d')
  })

  it('case 10: remove default save, next is cash', () => {
    const accounts = [
      w('a', 'save', 0, { is_default: true }),
      w('b', 'save', 4),
      w('c', 'bank', 9),
      w('d', 'cash', 7),
    ]
    const next = nextDefaultWallet(accounts, 'a')
    expect(next?.id).toBe('d')
  })

  it('case 11: archived wallet ignored', () => {
    const accounts = [
      w('a', 'bank', 1, { is_default: true }),
      w('b', 'bank', 2, { archived_at: '2026-12-01T00:00:00' }),
      w('c', 'bank', 3),
    ]
    const next = nextDefaultWallet(accounts, 'a')
    expect(next?.id).toBe('c')
  })

  it('case 12: only invest remains', () => {
    const accounts = [
      w('a', 'bank', 1, { is_default: true }),
      w('f', 'invest', 0),
    ]
    const next = nextDefaultWallet(accounts, 'a')
    expect(next).toBeUndefined()
  })

  it('case 13: remove non‑default, default stays', () => {
    const accounts = [
      w('a', 'bank', 1, { is_default: true }),
      w('b', 'bank', 2),
      w('c', 'save', 0),
    ]
    const next = nextDefaultWallet(accounts, 'b')
    expect(next?.id).toBe('a')
  })

  it('case 14: only default wallet removed', () => {
    const accounts = [
      w('a', 'bank', 1, { is_default: true }),
    ]
    const next = nextDefaultWallet(accounts, 'a')
    expect(next).toBeUndefined()
  })
})
