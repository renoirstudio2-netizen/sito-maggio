'use server'

import { revalidatePath } from 'next/cache'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { estraiRichiesta } from '@/lib/ai/extract'
import { clientServer } from '@/lib/db/server'

export type Risultato = { ok: boolean; errore?: string; righe?: number }

/** Manda una richiesta al modello e salva l'estrazione nel campo raw. */
export async function estraiRequest(requestId: string): Promise<Risultato> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false, errore: 'Sessione non valida.' }

  const supabase = await clientServer()

  const { data: richiesta } = await supabase
    .from('requests')
    .select('id, raw, status')
    .eq('id', requestId)
    .eq('organization_id', sessione.organizzazione.id)
    .maybeSingle()

  if (!richiesta) return { ok: false, errore: 'Richiesta non trovata.' }

  const contenuto = (richiesta.raw ?? {}) as { testo?: string; oggetto?: string }
  const testo = contenuto.testo ?? ''
  if (testo.length < 10) return { ok: false, errore: 'La richiesta non contiene testo da leggere.' }

  const { data: prodotti } = await supabase
    .from('products')
    .select('id, sku, name')
    .eq('organization_id', sessione.organizzazione.id)
    .eq('active', true)
    .limit(500)

  const esito = await estraiRichiesta({
    testo: `${contenuto.oggetto ? `${contenuto.oggetto}\n` : ''}${testo}`,
    prodotti: (prodotti ?? []).map((prodotto) => ({
      id: prodotto.id,
      sku: prodotto.sku,
      nome: prodotto.name,
    })),
  })

  if (!esito.ok) return { ok: false, errore: esito.errore }

  const { error } = await supabase
    .from('requests')
    .update({
      raw: { ...(richiesta.raw as Record<string, unknown>), estrazione: esito.esito },
      status: 'extracted',
    })
    .eq('id', requestId)
    .eq('organization_id', sessione.organizzazione.id)

  if (error) return { ok: false, errore: error.message }

  await supabase.from('audit_log').insert({
    organization_id: sessione.organizzazione.id,
    actor: sessione.utente.id,
    action: 'estrazione',
    entity: 'requests',
    entity_id: requestId,
    diff: { modello: esito.esito.modello, righe: esito.esito.righe.length },
  })

  revalidatePath('/requests')
  return { ok: true, righe: esito.esito.righe.length }
}

/** Crea una richiesta a mano (upload o incolla del testo). */
export async function creaRequestManuale(dati: { oggetto: string; testo: string }): Promise<Risultato> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false, errore: 'Sessione non valida.' }
  if (dati.testo.trim().length < 5) return { ok: false, errore: 'Incolla il testo della richiesta.' }

  const supabase = await clientServer()

  const { data: richiesta, error } = await supabase
    .from('requests')
    .insert({
      organization_id: sessione.organizzazione.id,
      source: 'upload',
      status: 'new',
      raw: { oggetto: dati.oggetto || 'Richiesta caricata', testo: dati.testo },
    })
    .select('id')
    .single()

  if (error || !richiesta) return { ok: false, errore: error?.message ?? 'Non riesco a salvare.' }

  await supabase.from('opportunities').insert({
    organization_id: sessione.organizzazione.id,
    request_id: richiesta.id,
    stage: 'new',
    value_cents: 0,
    owner_id: sessione.utente.id,
  })

  revalidatePath('/requests')
  return { ok: true }
}
