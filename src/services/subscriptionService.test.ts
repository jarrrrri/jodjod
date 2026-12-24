// JJ-73: until migration 0017 is applied, items without a wallet must still save and load.
import { beforeEach, expect, it, vi } from 'vitest'
import type { NewSubscription } from '../types/database'

const insert = vi.fn()
const list = vi.fn()
vi.mock('../lib/db', () => ({ db: { insert, list } }))
const { addSubscription, listSubscriptions } = await import('./subscriptionService')

beforeEach(() => {
  insert.mockReset()
  list.mockReset()
})

// Made up.
const item = (account_id: string | null) =>
  ({ id: 's1', kind: 'out', card_id: account_id ? null : 'c1', account_id, service_name: 'บริการทดสอบ', monthly_amount: 100, billing_day: 5 }) as NewSubscription

it('leaves a null account_id out of the insert', async () => {
  await addSubscription(item(null))
  expect(insert.mock.calls[0][1][0]).not.toHaveProperty('account_id')
})

it('sends a picked wallet', async () => {
  await addSubscription(item('w1'))
  expect(insert.mock.calls[0][1][0]).toMatchObject({ account_id: 'w1', card_id: null })
})

it('reads a row without the column as null', async () => {
  list.mockResolvedValueOnce([{ id: 's1', service_name: 'x' }])
  expect((await listSubscriptions())[0].account_id).toBeNull()
})
