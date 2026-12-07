import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'

import { fetchMisurato } from '@/lib/perf'

import type { Database } from './types'

function configurazione() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL
  const chiave = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.SUPABASE_ANON_KEY

  if (!url || !chiave) {
    throw new Error('Supabase non configurato: mancano URL e chiave pubblicabile')
  }

  return { url, chiave }
}

/**
 * Client Supabase per Server Component, Server Action e Route Handler.
 * La sessione vive nei cookie: la RLS continua a valere per l'utente loggato.
 */
export async function clientServer() {
  const { url, chiave } = configurazione()
  const memoriaCookie = await cookies()

  return createServerClient<Database>(url, chiave, {
    global: { fetch: fetchMisurato },
    cookies: {
      getAll: () => memoriaCookie.getAll(),
      setAll: (daScrivere) => {
        for (const { name, value, options } of daScrivere) {
          try {
            memoriaCookie.set({ name, value, ...options })
          } catch {
            // Da Server Component non si possono scrivere cookie:
            // il refresh della sessione lo fa il middleware.
          }
        }
      },
    },
  })
}
