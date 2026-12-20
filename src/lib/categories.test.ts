import { describe, expect, it } from 'vitest'
import type { CustomCategory, Profile, Transaction } from '../types/database'
import { monthSummary } from './calculators'
import { categoryStyle, labelError, matchCustom } from './categories'
import { aiConsent, CONSENT_VERSION } from './consent'
import { switchDirection } from './direction'
import { hasPlus, parseMessage, withOwnRules } from './multiParser'

const cat = (id: string, kind: 'in' | 'out', keywords: string[]): CustomCategory => ({ id, user_id: 'u', label: id, kind, color: 0, keywords, created_at: '' })
const pet = cat('pet', 'out', ['แมว', 'ทรายแมว', 'Vet'])
const toys = cat('toys', 'out', ['ของเล่นแมว'])
const freelance = cat('freelance', 'in', ['งานนอก'])
const all = [pet, toys, freelance]

describe('own categories', () => {
  it('win over built-in keywords, longest first, ignoring case', () => {
    expect(parseMessage('อาหารแมว 120, ข้าว 40', all)).toEqual([
      { title: 'อาหารแมว', amount: 120, category: 'อื่นๆ', category_id: 'pet' },
      { title: 'ข้าว', amount: 40, category: 'อาหาร' },
    ])
    expect(matchCustom('ของเล่นแมว', all)?.category_id).toBe('toys')
    expect(matchCustom('VET', all)?.category_id).toBe('pet')
  })
  it('follow the direction written with a plus', () => {
    expect(parseMessage('งานนอก 1500', all)[0]).toMatchObject({ category: 'รายรับ', category_id: 'freelance' })
    expect(parseMessage('ขายแมว +500', all)[0]).toEqual({ title: 'ขายแมว', amount: 500, category: 'รายรับ' })
  })
  it('fall back to the built-in look once deleted', () => {
    expect(categoryStyle({ category: 'อื่นๆ', category_id: 'gone' }, all).label).toBe('อื่นๆ')
  })
  it('need a name nobody else has', () => {
    expect(labelError(' ', all)).not.toBe('')
    expect(labelError('บิล/ค่าบริการ', all)).not.toBe('')
    expect(labelError('PET ', all)).not.toBe('')
    expect(labelError('pet', all, 'pet')).toBe('')
  })
})

describe('own categories on saved transactions', () => {
  const tx = (over: Partial<Transaction>): Transaction => ({
    id: 't', user_id: 'u', tx_date: new Date(2026, 11, 20, 12).toISOString(), type: 'EXPENSE', category: 'อื่นๆ', category_id: null, item_title: 'x', amount: 100,
    payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, is_edited: false, metadata: {}, created_at: '', ...over,
  })
  it('are separate from the built-in one they fall back to', () => {
    const s = monthSummary([tx({ category_id: 'pet', amount: 300 }), tx({})], 2026, 11, new Date(2026, 11, 21))
    expect(s.categories.map((c) => [c.key, c.amount])).toEqual([['pet', 300], ['อื่นๆ', 100]])
  })
  it('come back after switching to income and back, unless deleted since', () => {
    const before = tx({ category_id: 'pet' })
    const income = { ...before, ...switchDirection([before], true, [], all)[0].patch }
    expect(income).toMatchObject({ category: 'รายรับ', category_id: null })
    expect(switchDirection([income], false, [], all)[0].patch).toMatchObject({ category: 'อื่นๆ', category_id: 'pet' })
    expect(switchDirection([income], false, [], [])[0].patch).toMatchObject({ category: 'อื่นๆ', category_id: null })
  })
  it('are guessed for an item logged as income', () => {
    const income = tx({ type: 'INCOME', category: 'รายรับ', item_title: 'ทรายแมว' })
    expect(switchDirection([income], false, [], all)[0].patch.category_id).toBe('pet')
  })
})

describe('withOwnRules', () => {
  const ai = (title: string, amount: number, category: 'อาหาร' | 'รายรับ') => [{ title, amount, category, category_id: null }]
  it('lets the user’s keywords and plus sign beat the AI', () => {
    expect(withOwnRules(ai('อาหารแมว', 120, 'อาหาร'), 'อาหารแมว 120', all)[0].category_id).toBe('pet')
    expect(withOwnRules(ai('ค่าขนม', 1500, 'อาหาร'), '+1,500 ค่าขนม', all)[0]).toMatchObject({ category: 'รายรับ', category_id: null })
    expect(withOwnRules(ai('กาแฟ', 65, 'อาหาร'), 'กาแฟ 65', all)).toEqual(ai('กาแฟ', 65, 'อาหาร'))
  })
  it('does not take a plus in a name as income', () => {
    expect(hasPlus('iCloud+ 99', 99)).toBe(false)
    expect(hasPlus('+๕๐๐ ขนม', 500)).toBe(true)
  })
})

describe('aiConsent', () => {
  const profile = (ai_consent: boolean | null, ai_consent_version: number | null) => ({ ai_consent, ai_consent_version }) as Profile
  it('asks again when the text has changed, but not after a refusal', () => {
    expect(aiConsent(null)).toBe('ask')
    expect(aiConsent(profile(null, null))).toBe('ask')
    expect(aiConsent(profile(true, CONSENT_VERSION))).toBe('yes')
    expect(aiConsent(profile(true, CONSENT_VERSION - 1))).toBe('ask')
    expect(aiConsent(profile(false, CONSENT_VERSION - 1))).toBe('no')
  })
})
