import { FunctionsHttpError } from '@supabase/supabase-js'
import { withOwnRules, type ParsedItem } from '../lib/multiParser'
import { aiAvailable } from '../lib/aiAvailable'
import { supabase } from '../lib/supabase'
import type { CustomCategory } from '../types/database'

export interface AiAnswer {
  transcript: string
  items: ParsedItem[]
}

/** Sends a message or a voice clip to the AI. Throws when it can't answer, so the caller can fall back. */
export async function askAi(input: { text: string } | { audio: string }, custom: CustomCategory[]): Promise<AiAnswer> {
  if (!supabase && !aiAvailable) throw new Error('no AI in demo mode')
  let answer: AiAnswer
  if (supabase) {
    const { data, error } = await supabase.functions.invoke('ai-parse', { body: input, timeout: 'audio' in input ? 26_000 : 13_000 })
    if (error) throw error instanceof FunctionsHttpError ? new Error(`AI answered ${(error.context as Response).status}`) : error
    answer = data as AiAnswer
  } else {
    // e2e only (VITE_E2E_AI): no client in demo mode, so call the function URL directly; the spec stubs it with page.route.
    const res = await fetch('/functions/v1/ai-parse', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) })
    if (!res.ok) throw new Error(`AI answered ${res.status}`)
    answer = (await res.json()) as AiAnswer
  }
  return { transcript: answer.transcript, items: withOwnRules(answer.items, 'text' in input ? input.text : '', custom) }
}
