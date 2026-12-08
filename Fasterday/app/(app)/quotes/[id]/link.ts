'use server'

import { revalidatePath } from 'next/cache'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'
import { creaLinkPubblico } from '@/lib/preventivo-vivo/link'

export type Risultato = { ok: boolean; token?: string; errore?: string }

/** P26 · Crea (o riusa) il link pubblico del preventivo. */
export async function creaLink(quoteId: string): Promise<Risultato> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false, errore: 'Sessione non valida.' }

  const supabase = await clientServer()
  const { data: preventivo } = await supabase
    .from('quotes')
    .select('id, valid_until')
    .eq('id', quoteId)
    .eq('organization_id', sessione.organizzazione.id)
    .maybeSingle()

  if (!preventivo) return { ok: false, errore: 'Preventivo non trovato.' }

  const esito = await creaLinkPubblico({
    organizzazioneId: sessione.organizzazione.id,
    quoteId,
    validoFino: preventivo.valid_until,
  })

  revalidatePath(`/quotes/${quoteId}`)
  return esito.ok ? { ok: true, token: esito.token } : { ok: false, errore: esito.errore }
}
