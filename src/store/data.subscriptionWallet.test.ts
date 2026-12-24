// JJ-73: an unchanged wallet is left out of an update, so items still save before migration 0017;
// a charge is recorded into the picked wallet. All data is made up.
import { beforeEach, expect, it, vi } from 'vitest'
import type { Account, Subscription } from '../types/database'

vi.mock('../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../services/subscriptionService', () => ({ listSubscriptions: vi.fn(async () => []), addSubscription: vi.fn(), updateSubscription: vi.fn(), deleteSubscription: vi.fn() }))
vi.mock('../services/transactionService', async (orig) => ({ ...(await orig()), addSubscriptionCharges: vi.fn() }))
vi.stubGlobal('window', globalThis)

const { updateSubscription, useData } = await import('./data')
const service = await import('../services/subscriptionService')
const txService = await import('../services/transactionService')

const wallet = (over: Partial<Account>): Account =>
  ({ id: 'w', user_id: 'u', kind: 'bank', type: 'x', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null, sort_order: 0, color: 0, show_in_chat: true, is_default: false, archived_at: null, created_at: '', ...over }) as Account
const sub = (over: Partial<Subscription> = {}): Subscription => ({
  id: '3f0c1a52-7b1e-4c55-9a44-0123456789ab', user_id: 'u', kind: 'out', card_id: null, account_id: 'ew', service_name: 'บริการทดสอบ', monthly_amount: 179,
  billing_day: 1, cycle_months: 1, anchor_month: null, auto_record: true, is_active: true, billed_through: '2999-12-01', category: null, category_id: null,
  weekend_shift: false, skip_month: null, created_at: '', ...over,
})

beforeEach(() => {
  vi.mocked(service.updateSubscription).mockReset().mockResolvedValue()
  vi.mocked(txService.addSubscriptionCharges).mockReset().mockResolvedValue(undefined as never)
  useData.setState({ subscriptions: [sub()], transactions: [], cards: [], accounts: [wallet({ id: 'main', is_default: true }), wallet({ id: 'ew', kind: 'ewallet' })], user: { id: 'u' } as never })
})

it('leaves an unchanged account_id out of the update', async () => {
  await updateSubscription(sub().id, { account_id: 'ew', service_name: 'ชื่อใหม่' })
  const patch = vi.mocked(service.updateSubscription).mock.calls[0][1]
  expect(patch).not.toHaveProperty('account_id')
  expect(patch).toMatchObject({ service_name: 'ชื่อใหม่' })
})

it('sends a changed one', async () => {
  await updateSubscription(sub().id, { account_id: 'main' })
  expect(vi.mocked(service.updateSubscription).mock.calls[0][1]).toMatchObject({ account_id: 'main' })
  expect(useData.getState().subscriptions[0].account_id).toBe('main')
})

it('records a due charge into the picked wallet', async () => {
  useData.setState({ subscriptions: [sub({ billed_through: '2000-01-01' })] })
  // Any save runs the billing; the patch itself does not matter.
  await updateSubscription(sub().id, { auto_record: true })
  await vi.waitFor(() => expect(txService.addSubscriptionCharges).toHaveBeenCalled())
  const charges = vi.mocked(txService.addSubscriptionCharges).mock.calls[0][0]
  expect(charges.length).toBeGreaterThan(0)
  expect(charges.every((c) => c.account_id === 'ew' && c.type === 'EXPENSE')).toBe(true)
})
