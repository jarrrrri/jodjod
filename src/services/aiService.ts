import { FunctionsHttpError } from '@supabase/supabase-js'
import { withOwnRules, type ParsedItem } from '../lib/multiParser'
import { supabase } from '../lib/supabase'
import type { CustomCategory } from '../types/database'

export interface AiAnswer {
  transcript: string
  items: ParsedItem[]
}

/** Sends a message or a voice clip to the AI. Throws when it can't answer, so the caller can fall back. */
export async function askAi(input: { text: string } | { audio: string }, custom: CustomCategory[]): Promise<AiAnswer> {
  if (!supabase) throw new Error('no AI in demo mode')
  const { data, error } = await supabase.functions.invoke('ai-parse', { body: input, timeout: 'audio' in input ? 26_000 : 13_000 })
  if (error) throw error instanceof FunctionsHttpError ? new Error(`AI answered ${(error.context as Response).status}`) : error
  const answer = data as AiAnswer
  return { transcript: answer.transcript, items: withOwnRules(answer.items, 'text' in input ? input.text : '', custom) }
}
