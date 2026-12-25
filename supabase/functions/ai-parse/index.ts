// Turns a typed message or a voice clip into transactions with Gemini.
// The API key stays here, and nothing is sent unless the user's saved consent says so.
// Never log the message, the audio or the answer.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { buildRequest, isAppWav, readAnswer, type UserCategory } from './parse.ts'

const CONSENT_VERSION = 1 // same as in src/lib/consent.ts
const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'] // the second is tried when the first is busy or out of quota
const MAX_TEXT = 1000
const DAILY_LIMIT = 50 // AI calls per user per Bangkok day (JJ-120); the chat toast says 50 too
const MAX_AUDIO = 1_500_000 // base64 of about 35 s of 16 kHz mono WAV
const GEMINI = Deno.env.get('GEMINI_URL') ?? 'https://generativelanguage.googleapis.com'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const reply = (status: number, body: unknown) => Response.json(body, { status, headers: cors })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply(405, { error: 'method' })
  const authorization = req.headers.get('Authorization') ?? ''
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  })
  const { data: auth } = await supabase.auth.getUser(authorization.replace(/^Bearer\s+/i, ''))
  if (!auth.user) return reply(401, { error: 'login' })

  if (Number(req.headers.get('content-length') ?? 0) > MAX_AUDIO + 1000) return reply(413, { error: 'too_long' })
  const body = (await req.json().catch(() => null)) as { text?: unknown; audio?: unknown } | null
  const input: { text: string } | { audio: string } | null =
    typeof body?.audio === 'string' ? { audio: body.audio } : typeof body?.text === 'string' ? { text: body.text } : null
  if (!input) return reply(400, { error: 'input' })
  if ('audio' in input ? input.audio.length > MAX_AUDIO : input.text.length > MAX_TEXT) return reply(413, { error: 'too_long' })

  // Only recordings from the app: no pictures, slips or other files.
  if ('audio' in input && !isAppWav(input.audio)) return reply(415, { error: 'audio' })

  // Row-level security limits both to the caller's own rows.
  const [profile, own] = await Promise.all([
    supabase.from('profiles').select('ai_consent, ai_consent_version').eq('id', auth.user.id).maybeSingle(),
    supabase.from('categories').select('id, label, kind, keywords').order('created_at').limit(50),
  ])
  if (profile.error || own.error) return reply(502, { error: 'database' })
  if (!profile.data?.ai_consent || profile.data.ai_consent_version !== CONSENT_VERSION) return reply(403, { error: 'consent' })

  // Every accepted call counts, even if Gemini then fails: protects the shared quota.
  const quota = await supabase.rpc('use_ai_quota', { p_max: DAILY_LIMIT })
  if (quota.error) return reply(502, { error: 'database' })
  if (quota.data !== true) return reply(429, { error: 'limit' })

  const categories = own.data as UserCategory[]
  const request = JSON.stringify(buildRequest(input, categories))
  for (const model of MODELS) {
    try {
      const res = await fetch(`${GEMINI}/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': Deno.env.get('GEMINI_API_KEY') ?? '' },
        body: request,
        signal: AbortSignal.timeout('audio' in input ? 12_000 : 6_000),
      })
      if (!res.ok) {
        console.error('gemini', model, res.status)
        continue
      }
      const data = await res.json()
      const parts = (data.candidates?.[0]?.content?.parts ?? []) as { text?: string; thought?: boolean }[]
      return reply(200, readAnswer(parts.filter((p) => !p.thought).map((p) => p.text ?? '').join(''), categories, 'text' in input ? input.text : undefined))
    } catch (err) {
      console.error('gemini', model, err instanceof Error ? err.name : 'error')
    }
  }
  return reply(503, { error: 'ai_unavailable' })
})
