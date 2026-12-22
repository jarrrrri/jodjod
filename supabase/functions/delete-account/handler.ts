// The rules of delete-account, apart from Supabase so they can be tested.

export interface Deps {
  /** Id of the user the login token belongs to; null when it is expired or not valid. Throws when it can't tell. */
  userOf(token: string): Promise<string | null>
  /** Deletes the user for good. Every table goes with it (on delete cascade). Throws when it fails. */
  remove(userId: string): Promise<void>
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const reply = (status: number, body: unknown) => Response.json(body, { status, headers: cors })

/** Deletes the caller, and only the caller: the body is never read, so it can't name someone else. */
export async function handle(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply(405, { error: 'method' })
  const token = /^Bearer\s+(\S+)$/i.exec(req.headers.get('Authorization') ?? '')?.[1]
  if (!token) return reply(401, { error: 'login' })
  try {
    const userId = await deps.userOf(token)
    if (!userId) return reply(401, { error: 'login' })
    await deps.remove(userId)
    return reply(200, { deleted: true })
  } catch (err) {
    console.error('delete-account', err instanceof Error ? err.name : 'error')
    return reply(502, { error: 'failed' })
  }
}
