// JJ-86: the savings goal screens' math. All data is made up.
import { describe, expect, it } from 'vitest'
import type { Account, Goal, Transaction } from '../types/database'
import { editSaveGoal, newSaveGoal, rebindSaveGoal, SAVE_MONTHS_DEFAULT, SAVE_MONTHS_MIN, saveMonthChoices, saveMonthly, saveProgress, saveTransferSource } from './goals'

const DEC24 = new Date(2026, 11, 24, 12)
const acc = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, archived_at: null, created_at: '', ...over,
}) as Account
const goal = (over: Partial<Goal> = {}): Goal => ({
  id: 'g', user_id: 'u', kind: 'save', name: 'เที่ยว', target_amount: 60000, target_month: '2027-11-01', account_id: 'sv', start_date: '2026-12-24',
  start_amount: 0, start_items: [], monthly_amount: 5000, status: 'active', completed_at: null, created_at: '', updated_at: '', ...over,
})

describe('saveMonthly', () => {
  it('60,000 in 12 months: ฿5,000 from an empty wallet, ฿4,000 from one holding 12,000', () => {
    expect(saveMonthly(60000, 0, 12)).toBe(5000)
    expect(saveMonthly(60000, 12000, 12)).toBe(4000)
  })
  it('rounds up to whole baht and is 0 once the balance covers the target', () => {
    expect(saveMonthly(10000, 0, 3)).toBe(3334)
    expect(saveMonthly(10000, 10000, 3)).toBe(0)
    expect(saveMonthly(10000, 12000, 3)).toBe(0)
  })
})

describe('saveMonthChoices', () => {
  it('runs from next month to 10 years, and the default is 12 months counting this one', () => {
    const list = saveMonthChoices(DEC24)
    expect(list[0]).toEqual({ months: 2, targetMonth: '2027-01-01' })
    expect(list.at(-1)).toEqual({ months: 120, targetMonth: '2036-11-01' })
    expect(list[SAVE_MONTHS_DEFAULT - SAVE_MONTHS_MIN]).toEqual({ months: 12, targetMonth: '2027-11-01' })
  })
})

describe('newSaveGoal', () => {
  it('starts from the wallet balance today with the monthly amount S2 showed', () => {
    expect(newSaveGoal(DEC24, { name: ' เที่ยว ', target: 60000, targetMonth: '2027-11-01', accountId: 'sv', balance: 12000 })).toEqual({
      kind: 'save', name: 'เที่ยว', target_amount: 60000, target_month: '2027-11-01', account_id: 'sv', start_date: '2026-12-24',
      start_amount: 12000, start_items: [], monthly_amount: 4000,
    })
  })
})

describe('editSaveGoal', () => {
  it('keeps the start; the plan is from the start to the new month', () => {
    const g = goal({ start_date: '2026-12-24', start_amount: 6000 })
    expect(editSaveGoal(g, { name: 'ญี่ปุ่น', target: 30000, targetMonth: '2027-05-01' })).toEqual({
      name: 'ญี่ปุ่น', target_amount: 30000, target_month: '2027-05-01', monthly_amount: 4000,
    })
  })
})

describe('rebindSaveGoal', () => {
  it('starts again from the new wallet today', () => {
    expect(rebindSaveGoal(goal(), new Date(2027, 1, 10), 'w2', 4000)).toEqual({ account_id: 'w2', start_date: '2027-02-10', start_amount: 4000, monthly_amount: 5600 })
  })
})

describe('saveTransferSource', () => {
  const main = acc({ id: 'main', is_default: true, sort_order: 0 })
  const cash = acc({ id: 'cash', kind: 'cash', sort_order: 2 })
  const sv = acc({ id: 'sv', kind: 'save', sort_order: 5 })
  it('is the default wallet', () => {
    expect(saveTransferSource([sv, cash, main], 'sv')?.id).toBe('main')
  })
  it('is the first other active wallet when the goal wallet is the default', () => {
    const svMain = { ...sv, is_default: true }
    expect(saveTransferSource([svMain, { ...main, is_default: false, archived_at: '2026-01-01' }, cash], 'sv')?.id).toBe('cash')
  })
  it('is none when the goal wallet is the only one', () => {
    expect(saveTransferSource([sv], 'sv')).toBeUndefined()
  })
})

describe('saveProgress for S3 (JJ-86 acceptance)', () => {
  const sv = acc({ id: 'sv', kind: 'save', base_amount: 15000 })
  const xfer = (amount: number, from: string, to: string): Transaction =>
    ({ id: `t${amount}${from}`, user_id: 'u', tx_date: '2026-12-24', type: 'TRANSFER', amount, card_id: null, account_id: from, to_account_id: to, title: 'โอน', category: 'โอน', metadata: { transfer: 'wallet' } }) as unknown as Transaction

  it('15,000 of 60,000 is 25% with the 25% milestone passed', () => {
    const p = saveProgress(goal(), sv, [], DEC24)
    expect(p.saved).toBe(15000)
    expect(p.percent).toBe(25)
    expect(p.milestones.map((m) => m.passed)).toEqual([true, false, false, false])
  })
  it('the 25% milestone is no longer passed after a withdrawal back to 10,000', () => {
    const p = saveProgress(goal(), sv, [xfer(5000, 'sv', 'main')], DEC24)
    expect(p.saved).toBe(10000)
    expect(p.percent).toBe(16)
    expect(p.milestones[0]).toMatchObject({ passed: false, near: true })
  })
})
