'use server'

import { revalidatePath } from 'next/cache'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'

export type Risultato = { ok: boolean; errore?: string; quanti?: number }

/**
 * P22 · Sequenza standard: due passi a 3 e 7 giorni.
 * I passi generano follow-up da approvare, così restano sotto il tuo controllo.
 */
export async function creaSequenzaStandard(): Promise<Risultato> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false, errore: 'Sessione non valida.' }

  const supabase = await clientServer()
  const org = sessione.organizzazione.id

  const { data: esistente } = await supabase
    .from('sequences')
    .select('id')
    .eq('organization_id', org)
    .eq('name', 'Follow-up preventivi')
    .maybeSingle()

  if (esistente) return { ok: true }

  const { data: sequenza, error } = await supabase
    .from('sequences')
    .insert({
      organization_id: org,
      name: 'Follow-up preventivi',
      approval_mode: 'manuale',
      daily_limit: 20,
    })
    .select('id')
    .single()

  if (error || !sequenza) return { ok: false, errore: error?.message ?? 'Sequenza non creata.' }

  await supabase.from('sequence_steps').insert([
    {
      sequence_id: sequenza.id,
      position: 0,
      delay_days: 3,
      subject: 'Ha avuto modo di vedere il preventivo?',
      body:
        'Buongiorno {{cliente}}, torno sul preventivo {{numero_preventivo}} inviato qualche giorno fa. ' +
        'Ha avuto modo di guardarlo? Resto a disposizione per qualsiasi chiarimento.',
    },
    {
      sequence_id: sequenza.id,
      position: 1,
      delay_days: 7,
      subject: 'Resto a disposizione',
      body:
        'Buongiorno {{cliente}}, le scrivo un ultimo promemoria per il preventivo {{numero_preventivo}}. ' +
        'Se le serve un confronto o una variante, mi dica pure: la preparo volentieri.',
    },
  ])

  revalidatePath('/uscita')
  return { ok: true }
}

/** Iscrive alla sequenza tutti i preventivi inviati e senza risposta. */
export async function iscriviPreventiviInviati(sequenceId: string): Promise<Risultato> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false, errore: 'Sessione non valida.' }

  const supabase = await clientServer()
  const org = sessione.organizzazione.id

  const { data: preventivi } = await supabase
    .from('quotes')
    .select('id, sent_at')
    .eq('organization_id', org)
    .eq('status', 'sent')
    .not('sent_at', 'is', null)
    .limit(100)

  const { data: gia } = await supabase
    .from('sequence_enrollments')
    .select('quote_id')
    .eq('organization_id', org)
    .eq('sequence_id', sequenceId)

  const presenti = new Set((gia ?? []).map((voce) => voce.quote_id))

  const daIscrivere = (preventivi ?? [])
    .filter((voce) => !presenti.has(voce.id))
    .map((voce) => ({
      organization_id: org,
      sequence_id: sequenceId,
      quote_id: voce.id,
      step: 0,
      status: 'attivo' as const,
      next_at: new Date(new Date(voce.sent_at!).getTime() + 3 * 86_400_000).toISOString(),
    }))

  if (daIscrivere.length) {
    await supabase.from('sequence_enrollments').insert(daIscrivere)
  }

  revalidatePath('/uscita')
  return { ok: true, quanti: daIscrivere.length }
}

/** Mette in pausa o riattiva una sequenza intera. */
export async function cambiaStatoSequenza(sequenceId: string, attiva: boolean): Promise<Risultato> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false, errore: 'Sessione non valida.' }

  const supabase = await clientServer()
  await supabase
    .from('sequences')
    .update({ active: attiva })
    .eq('id', sequenceId)
    .eq('organization_id', sessione.organizzazione.id)

  await supabase
    .from('sequence_enrollments')
    .update({ status: attiva ? 'attivo' : 'fermo' })
    .eq('sequence_id', sequenceId)
    .eq('organization_id', sessione.organizzazione.id)

  revalidatePath('/uscita')
  return { ok: true }
}
