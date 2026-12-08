'use server'

import { revalidatePath } from 'next/cache'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'

export type Fase = 'new' | 'in_progress' | 'quote_sent' | 'negotiation' | 'won' | 'lost'

export type Risultato = { ok: boolean; errore?: string }

/** P20 · Annulla uno spostamento deciso da Fasterday. */
export async function annullaMovimento(moveId: string): Promise<Risultato> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false, errore: 'Sessione non valida.' }

  const { annullaSpostamento } = await import('@/lib/pipeline/muovi')
  const esito = await annullaSpostamento(sessione.organizzazione.id, moveId)

  revalidatePath('/pipeline')
  return esito.ok ? { ok: true } : { ok: false, errore: 'Spostamento non trovato.' }
}

/**
 * Sposta una trattativa di colonna (drag and drop o menu).
 * Se finisce in «persa» accetta il motivo, che serve alla dashboard.
 */
export async function cambiaFase(id: string, fase: Fase, motivo?: string): Promise<Risultato> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false, errore: 'Sessione non valida.' }

  const supabase = await clientServer()
  const org = sessione.organizzazione.id

  const { data: prima } = await supabase
    .from('opportunities')
    .select('stage')
    .eq('id', id)
    .eq('organization_id', org)
    .maybeSingle()

  if (!prima) return { ok: false, errore: 'Trattativa non trovata.' }

  const { error } = await supabase
    .from('opportunities')
    .update({
      stage: fase,
      lost_reason: fase === 'lost' ? (motivo?.trim() || 'non indicato') : null,
    })
    .eq('id', id)
    .eq('organization_id', org)

  if (error) return { ok: false, errore: error.message }

  await supabase.from('audit_log').insert({
    organization_id: org,
    actor: sessione.utente.id,
    action: 'trattativa_spostata',
    entity: 'opportunities',
    entity_id: id,
    diff: { da: prima.stage, a: fase, motivo: motivo ?? null },
  })

  revalidatePath('/pipeline')
  revalidatePath('/dashboard')
  return { ok: true }
}
