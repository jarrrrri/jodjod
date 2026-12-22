import { describe, expect, it } from 'vitest'
import type { Account, Transaction } from '../../types/database'
import { methodInput, pickCard, pickWallet, pickedWalletId, resolveMethod, startMethod } from './payMethod'

// Made-up wallets and cards.
const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const main = wallet({ id: 'main', name: 'บัญชีหลัก', is_default: true, sort_order: 0 })
const b = wallet({ id: 'b', name: 'B', sort_order: 1 })
const accounts = [main, b]
const cards = [{ id: 'c1' }, { id: 'c2' }]

const row = (over: Partial<Transaction>) => ({ payment_method: 'CASH_TRANSFER', card_id: null, account_id: null, ...over }) as Pick<Transaction, 'payment_method' | 'card_id' | 'account_id'>
const onB = row({ account_id: 'b' })
const onCard = row({ payment_method: 'CREDIT_CARD', card_id: 'c1' })
const onGoneCard = row({ payment_method: 'CREDIT_CARD', card_id: 'gone' })

describe('resolveMethod', () => {
  it('leaves a valid wallet, the default wallet and a valid card untouched', () => {
    const w = pickWallet('b')
    expect(resolveMethod(w, undefined, accounts, cards)).toBe(w)
    const d = { cardId: null, walletId: null }
    expect(resolveMethod(d, undefined, accounts, cards)).toBe(d)
    const c = pickCard('c2')
    expect(resolveMethod(c, onB, accounts, cards)).toBe(c)
  })

  it('does not touch the "deleted card" marker (undefined) while editing', () => {
    const m = pickCard(undefined)
    expect(resolveMethod(m, onGoneCard, accounts, cards)).toBe(m)
  })

  it('adding: a deleted wallet or card falls back to the default wallet', () => {
    expect(resolveMethod(pickWallet('x'), undefined, accounts, cards)).toEqual({ cardId: null, walletId: null })
    expect(resolveMethod(pickCard('x'), undefined, accounts, cards)).toEqual({ cardId: null, walletId: null })
  })

  it('adding: a deleted card falls back to the slip card if it still exists, else the default wallet', () => {
    expect(resolveMethod(pickCard('x'), undefined, accounts, cards, 'c2')).toEqual({ cardId: 'c2', walletId: null })
    expect(resolveMethod(pickCard('x'), undefined, accounts, cards, 'gone')).toEqual({ cardId: null, walletId: null })
  })

  it('editing a wallet row: a deleted card or wallet goes back to the row wallet', () => {
    expect(resolveMethod(pickCard('x'), onB, accounts, cards)).toEqual({ cardId: null, walletId: 'b' })
    expect(resolveMethod(pickWallet('x'), onB, accounts, cards)).toEqual({ cardId: null, walletId: 'b' })
  })

  it('editing a card row: a deleted picked card goes back to the original card', () => {
    expect(resolveMethod(pickCard('x'), onCard, accounts, cards)).toEqual({ cardId: 'c1', walletId: null })
  })

  it('editing a card row whose own card is also gone: stays "deleted" (undefined)', () => {
    expect(resolveMethod(pickCard('x'), onGoneCard, accounts, cards)).toEqual({ cardId: undefined, walletId: null })
  })

  it('editing with an empty card list: card row becomes "deleted", wallet row is unaffected', () => {
    expect(resolveMethod(pickCard('c1'), onCard, accounts, [])).toEqual({ cardId: undefined, walletId: null })
    expect(resolveMethod(pickCard('c1'), onB, accounts, [])).toEqual({ cardId: null, walletId: 'b' })
  })

  it('keeps the row wallet when that wallet itself was archived', () => {
    const archived = wallet({ id: 'b', archived_at: '2026-12-01T00:00:00Z' })
    const m = pickWallet('b')
    expect(resolveMethod(m, onB, [main, archived], cards)).toBe(m)
  })

  it('an archived wallet that is not the row wallet is replaced', () => {
    const archived = wallet({ id: 'b', archived_at: '2026-12-01T00:00:00Z' })
    expect(resolveMethod(pickWallet('b'), undefined, [main, archived], cards)).toEqual({ cardId: null, walletId: null })
  })

  it('an empty wallet list still resolves without throwing', () => {
    expect(resolveMethod(pickWallet('b'), undefined, [], cards)).toEqual({ cardId: null, walletId: null })
  })
})

describe('title-only save of a row whose card was deleted', () => {
  it('keeps the card as undefined and sends no wallet', () => {
    const m = resolveMethod(startMethod(onGoneCard), onGoneCard, accounts, cards)
    expect(m.cardId).toBeUndefined()
    expect(methodInput(m, onGoneCard, accounts)).toEqual({ cardId: undefined, walletId: pickedWalletId(m, onGoneCard, accounts) })
  })
})

describe('methodInput', () => {
  it('leaves the wallet out when unchanged on a wallet row, sends it when changed', () => {
    expect(methodInput(startMethod(onB), onB, accounts).walletId).toBeUndefined()
    expect(methodInput(pickWallet('main'), onB, accounts).walletId).toBe('main')
  })
})
