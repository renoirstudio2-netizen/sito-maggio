import { createClient } from '@supabase/supabase-js'

import { fetchMisurato } from '@/lib/perf'

import type { Database } from './types'

/**
 * Client con chiave di servizio: bypassa la RLS.
 * Solo server (Route Handler, Server Action, cron). Mai importarlo in un
 * componente client: la chiave non deve finire nel bundle.
 */
export function clientAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL
  const chiave = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url || !chiave) {
    throw new Error('Serve SUPABASE_SERVICE_ROLE_KEY per le operazioni privilegiate')
  }

  return createClient<Database>(url, chiave, {
    global: { fetch: fetchMisurato },
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
