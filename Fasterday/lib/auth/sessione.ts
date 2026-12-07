import { cache } from 'react'
import { unstable_cache } from 'next/cache'

import { clientAdmin } from '@/lib/db/admin'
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

  let membro = await caricaMembro(utente.id)

  /*
   * Se la chiave di servizio manca o è stata ruotata, la lettura in cache non
   * trova nulla: si ricade sulla query con i cookie dell'utente, che passa
   * dalla RLS. Più lenta di qualche decina di ms, ma corretta sempre.
   */
  if (!membro) {
    const { data } = await supabase
      .from('memberships')
      .select('role, organization:organizations(*)')
      .eq('user_id', utente.id)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle()

    if (data?.organization) {
      membro = {
        ruolo: data.role as 'owner' | 'member',
        organizzazione: data.organization as unknown as Riga<'organizations'>,
      }
    }
  }

  if (!membro?.organizzazione) {
    return { stato: 'senza_organizzazione', utente }
  }

  return {
    stato: 'ok',
    utente,
    organizzazione: membro.organizzazione,
    ruolo: membro.ruolo,
  }
})

/**
 * Appartenenza e azienda, in cache per un minuto.
 *
 * Era la query più cara della navigazione: una chiamata a Supabase a ogni clic,
 * solo per sapere nome azienda e ruolo. Qui gira con la chiave di servizio
 * perché fuori dal contesto della richiesta i cookie non esistono — il filtro
 * resta sull'utente, quindi nessun dato di altri esce.
 */
const caricaMembro = unstable_cache(
  async (
    utenteId: string,
  ): Promise<{ ruolo: 'owner' | 'member'; organizzazione: Riga<'organizations'> } | null> => {
    const admin = clientAdmin()
    const { data } = await admin
      .from('memberships')
      .select('role, organization:organizations(*)')
      .eq('user_id', utenteId)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle()

    if (!data?.organization) return null

    return {
      ruolo: data.role as 'owner' | 'member',
      organizzazione: data.organization as unknown as Riga<'organizations'>,
    }
  },
  ['sessione-membro-v1'],
  { revalidate: 60, tags: ['sessione-membro'] },
)
