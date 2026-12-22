// Deletes the caller's account and, through on delete cascade, all their data.
// The service role key is given to every function by Supabase and stays here. Never log the user.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { handle } from './handler.ts'

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
})

Deno.serve((req) =>
  handle(req, {
    async userOf(token) {
      const { data, error } = await admin.auth.getUser(token)
      // 4xx: an expired, signed-out or made-up token. Anything else says nothing about the token.
      if (error && !(error.status && error.status >= 400 && error.status < 500)) throw error
      return data.user?.id ?? null
    },
    async remove(userId) {
      const { error } = await admin.auth.admin.deleteUser(userId)
      if (error) throw error
    },
  }),
)
