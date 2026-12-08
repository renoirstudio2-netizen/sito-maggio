'use server'

import { revalidatePath } from 'next/cache'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'

export type Blocco = {
  id: string
  tipo: 'testo' | 'righe' | 'condizioni' | 'nota' | 'firma' | 'separatore'
  titolo: string
  testo: string
  nascosto: boolean
}

export type Risultato = { ok: boolean; errore?: string }

/**
 * P23 · Salva il documento del preventivo (modello a blocchi).
 * Le righe di prezzo non si toccano da qui: restano al motore.
 */
export async function salvaDocumento(quoteId: string, blocchi: Blocco[]): Promise<Risultato> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false, errore: 'Sessione non valida.' }

  const supabase = await clientServer()
  const org = sessione.organizzazione.id

  const { data: preventivo } = await supabase
    .from('quotes')
    .select('id')
    .eq('id', quoteId)
    .eq('organization_id', org)
    .maybeSingle()

  if (!preventivo) return { ok: false, errore: 'Preventivo non trovato.' }

  const puliti = blocchi.slice(0, 40).map((blocco) => ({
    id: blocco.id,
    tipo: blocco.tipo,
    titolo: blocco.titolo.slice(0, 120),
    testo: blocco.testo.slice(0, 4000),
    nascosto: Boolean(blocco.nascosto),
  }))

  const { error } = await supabase.from('quote_documents').upsert(
    {
      quote_id: quoteId,
      organization_id: org,
      document: { blocchi: puliti } as never,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'quote_id' },
  )

  if (error) return { ok: false, errore: error.message }

  await supabase.from('audit_log').insert({
    organization_id: org,
    actor: sessione.utente.id,
    action: 'documento_preventivo_salvato',
    entity: 'quotes',
    entity_id: quoteId,
    diff: { blocchi: puliti.length },
  })

  revalidatePath(`/quotes/${quoteId}`)
  revalidatePath(`/quotes/${quoteId}/editor`)
  return { ok: true }
}
