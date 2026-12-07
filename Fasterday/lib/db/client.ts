'use client'

import { createBrowserClient } from '@supabase/ssr'

import type { Database } from './types'

/**
 * Client Supabase lato browser.
 * Usa solo la chiave pubblicabile: nessun segreto arriva al client.
 */
export function clientBrowser() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const chiave = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !chiave) {
    throw new Error(
      'Supabase non configurato: mancano NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY',
    )
  }

  return createBrowserClient<Database>(url, chiave)
}
