import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js'
import { beforeEach, expect, it, vi } from 'vitest'

const invoke = vi.fn()
vi.mock('../lib/supabase', () => ({ supabase: { functions: { invoke } }, isDemo: false }))
vi.stubGlobal('localStorage', { removeItem: vi.fn() })
const { deleteAccount } = await import('./authService')

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

it.each([
  ['deleted', null],
  ['login', new FunctionsHttpError(new Response(null, { status: 401 }))],
  ['failed', new FunctionsHttpError(new Response(null, { status: 502 }))],
  ['unknown', new FunctionsFetchError(new Error('offline'))],
])('answers %s, and sends no user id', async (result, error) => {
  invoke.mockResolvedValueOnce({ data: null, error })
  expect(await deleteAccount('user-a')).toBe(result)
  expect(JSON.stringify(invoke.mock.calls)).not.toContain('user-a')
  expect(localStorage.removeItem).toHaveBeenCalledTimes(result === 'deleted' ? 3 : 0)
})
