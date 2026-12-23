// JJ-47: deleting a wallet that another device has already deleted is not an error.
import { beforeEach, expect, it, vi } from 'vitest'

const rpc = vi.fn()
vi.mock('../lib/db', () => ({ db: { rpc } }))
const { archiveWallet } = await import('./accountService')

beforeEach(() => rpc.mockReset())

it('returns the new default archive_wallet answers', async () => {
  rpc.mockResolvedValueOnce('b')
  expect(await archiveWallet('main', '2026-12-23T10:00:00Z')).toBe('b')
  expect(rpc).toHaveBeenCalledWith('archive_wallet', { p_wallet: 'main', p_archived_at: '2026-12-23T10:00:00Z' })
})

it('a wallet already deleted (P0002) is gone as asked: null, no error', async () => {
  rpc.mockRejectedValueOnce({ code: 'P0002', message: 'ไม่พบกระเป๋านี้' })
  expect(await archiveWallet('main', '2026-12-23T10:00:00Z')).toBeNull()
})

it.each([
  ['the last wallet', { code: '23514', message: 'ต้องมีอย่างน้อยหนึ่งบัญชี' }],
  ['offline', new Error('offline')],
])('other errors still fail: %s', async (_, err) => {
  rpc.mockRejectedValueOnce(err)
  await expect(archiveWallet('main', '2026-12-23T10:00:00Z')).rejects.toBe(err)
})
