import { createClient, type SupabaseClient } from '@supabase/supabase-js'

let client: SupabaseClient | undefined

/** Client solo server (service role). Creato al primo uso così la build non richiede le env. */
export function db() {
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env
  if (!url || !key) throw new Error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY mancanti')
  return (client ??= createClient(url, key, { auth: { persistSession: false } }))
}
