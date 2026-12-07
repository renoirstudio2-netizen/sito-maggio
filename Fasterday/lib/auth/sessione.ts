import { cache } from 'react'

import { clientServer } from '@/lib/db/server'
import type { Riga } from '@/lib/db/types'

export type Utente = { id: string; email: string | null; nome: string | null }

export type Sessione =
  | { stato: 'anonimo' }
  | { stato: 'senza_organizzazione'; utente: Utente }
  | {
      stato: 'ok'
      utente: Utente
      organizzazione: Riga<'organizations'>
      ruolo: 'owner' | 'member'
    }

/**
 * Sessione corrente: utente, organizzazione e ruolo.
 * `cache` evita di ripetere le query quando layout e pagina la chiedono.
 */
export const sessioneCorrente = cache(async (): Promise<Sessione> => {
  const supabase = await clientServer()

  /*
   * getClaims verifica la firma del token in locale (chiavi JWKS): niente giro
   * sul server di autenticazione. Prima c'era getUser(), che costava 300-400 ms
   * a ogni navigazione — sommato al middleware, quasi un secondo solo per
   * capire chi sei.
   */
  const claims = (await supabase.auth.getClaims()).data?.claims

  if (!claims?.sub) return { stato: 'anonimo' }

  const metadati = (claims.user_metadata ?? {}) as { nome?: string; full_name?: string }
  const nome = (metadati.nome ?? metadati.full_name ?? '').trim() || null
  const utente: Utente = {
    id: claims.sub,
    email: typeof claims.email === 'string' ? claims.email : null,
    nome,
  }

  const { data: appartenenza } = await supabase
    .from('memberships')
    .select('role, organization:organizations(*)')
    .eq('user_id', utente.id)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (!appartenenza || !appartenenza.organization) {
    return { stato: 'senza_organizzazione', utente }
  }

  return {
    stato: 'ok',
    utente,
    organizzazione: appartenenza.organization as unknown as Riga<'organizations'>,
    ruolo: appartenenza.role as 'owner' | 'member',
  }
})
