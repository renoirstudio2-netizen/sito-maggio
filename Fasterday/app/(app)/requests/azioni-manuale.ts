'use server'

import { revalidatePath } from 'next/cache'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'

export type Risultato = { ok: boolean; errore?: string; id?: string }

/**
 * P19 · Richiesta ricevuta a voce o di persona.
 *
 * Stessa pipeline dell'email: righe strutturate, cliente agganciato se c'è,
 * opportunità aperta e traccia nel registro. Nessuna scorciatoia.
 */
export async function salvaRichiestaManuale(dati: {
  cliente?: string
  canale: 'telefono' | 'di persona' | 'altro'
  oggetto: string
  testo: string
  righe?: Array<{ descrizione: string; quantita: number | null }>
}): Promise<Risultato> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false, errore: 'Sessione non valida.' }
  if (dati.testo.trim().length < 5) return { ok: false, errore: 'Scrivi cosa ha chiesto il cliente.' }

  const supabase = await clientServer()
  const org = sessione.organizzazione.id

  // Cliente: se c'è un nome si prova a riusarlo, altrimenti si crea.
  let clienteId: string | null = null
  const nomeCliente = (dati.cliente ?? '').trim()

  if (nomeCliente) {
    const { data: esistente } = await supabase
      .from('customers')
      .select('id')
      .eq('organization_id', org)
      .ilike('name', `%${nomeCliente}%`)
      .limit(1)
      .maybeSingle()

    clienteId = esistente?.id ?? null

    if (!clienteId) {
      const { data: nuovo } = await supabase
        .from('customers')
        .insert({ organization_id: org, name: nomeCliente })
        .select('id')
        .single()
      clienteId = nuovo?.id ?? null
    }
  }

  const { data: richiesta, error } = await supabase
    .from('requests')
    .insert({
      organization_id: org,
      source: 'form',
      status: 'new',
      customer_id: clienteId,
      raw: {
        oggetto: dati.oggetto || `Richiesta ${dati.canale}`,
        testo: dati.testo,
        canale: dati.canale,
        righe: dati.righe ?? [],
      },
    })
    .select('id')
    .single()

  if (error || !richiesta) return { ok: false, errore: error?.message ?? 'Non riesco a salvare.' }

  await supabase.from('opportunities').insert({
    organization_id: org,
    request_id: richiesta.id,
    customer_id: clienteId,
    stage: 'new',
    value_cents: 0,
    owner_id: sessione.utente.id,
  })

  await supabase.from('audit_log').insert({
    organization_id: org,
    actor: sessione.utente.id,
    action: 'richiesta_manuale',
    entity: 'requests',
    entity_id: richiesta.id,
    diff: { canale: dati.canale, righe: dati.righe?.length ?? 0 },
  })

  revalidatePath('/requests')
  return { ok: true, id: richiesta.id }
}
