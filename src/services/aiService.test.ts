// JJ-120: ai-parse answers 429 { error: 'limit' } once the user has used today's AI calls.
import { FunctionsHttpError } from '@supabase/supabase-js'
import { beforeEach, expect, it, vi } from 'vitest'

const invoke = vi.fn()
vi.mock('../lib/supabase', () => ({ supabase: { functions: { invoke } }, isDemo: false }))
vi.mock('../lib/aiAvailable', () => ({ aiAvailable: true }))
const { AiLimitError, askAi } = await import('./aiService')

const httpError = (status: number) => new FunctionsHttpError(new Response(JSON.stringify({ error: 'x' }), { status }))

beforeEach(() => invoke.mockReset())

it('throws AiLimitError on 429', async () => {
  invoke.mockResolvedValueOnce({ data: null, error: httpError(429) })
  await expect(askAi({ text: 'ข้าว 40' }, [])).rejects.toBeInstanceOf(AiLimitError)
})

it('throws a plain error on other failures', async () => {
  invoke.mockResolvedValueOnce({ data: null, error: httpError(503) })
  const err = await askAi({ audio: 'x' }, []).catch((e: unknown) => e)
  expect(err).toBeInstanceOf(Error)
  expect(err).not.toBeInstanceOf(AiLimitError)
  expect((err as Error).message).toBe('AI answered 503')
})

it('returns the answer when within the limit', async () => {
  invoke.mockResolvedValueOnce({ data: { transcript: '', items: [] }, error: null })
  await expect(askAi({ text: 'ข้าว 40' }, [])).resolves.toEqual({ transcript: '', items: [] })
})
