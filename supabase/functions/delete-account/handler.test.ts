import { beforeEach, describe, expect, it, vi } from 'vitest'
import { handle } from './handler'

// Made-up users and tokens.
const userOf = vi.fn(async (token: string) => (token === 'token-a' ? 'user-a' : null))
const remove = vi.fn(async () => {})
const call = (init: RequestInit) => handle(new Request('https://example.com/delete-account', { method: 'POST', ...init }), { userOf, remove })

beforeEach(() => vi.clearAllMocks())

describe('delete-account', () => {
  it.each([{}, { Authorization: '' }, { Authorization: 'Bearer ' }, { Authorization: 'token-a' }])('answers 401 without a token: %j', async (headers) => {
    expect((await call({ headers })).status).toBe(401)
    expect(remove).not.toHaveBeenCalled()
  })

  it('answers 401 for an expired or made-up token', async () => {
    expect((await call({ headers: { Authorization: 'Bearer old' } })).status).toBe(401)
    expect(remove).not.toHaveBeenCalled()
  })

  it('deletes only the caller, whatever user the body names', async () => {
    const res = await call({ headers: { Authorization: 'Bearer token-a' }, body: JSON.stringify({ userId: 'user-b', user_id: 'user-b' }) })
    expect(res.status).toBe(200)
    expect(remove.mock.calls).toEqual([['user-a']])
  })

  it('answers 502 when the login check or the delete fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    remove.mockRejectedValueOnce(new Error('down'))
    expect((await call({ headers: { Authorization: 'Bearer token-a' } })).status).toBe(502)
    remove.mockClear()
    userOf.mockRejectedValueOnce(new Error('down'))
    expect((await call({ headers: { Authorization: 'Bearer token-a' } })).status).toBe(502)
    expect(remove).not.toHaveBeenCalled()
  })

  it('takes only POST, and answers the browser check', async () => {
    expect((await call({ method: 'GET', headers: { Authorization: 'Bearer token-a' } })).status).toBe(405)
    const pre = await call({ method: 'OPTIONS' })
    expect(pre.status).toBe(200)
    expect(pre.headers.get('Access-Control-Allow-Headers')).toContain('authorization')
    expect(remove).not.toHaveBeenCalled()
  })
})
