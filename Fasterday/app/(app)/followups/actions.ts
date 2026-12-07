'use server'

import { revalidatePath } from 'next/cache'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientAdmin } from '@/lib/db/admin'
import { clientServer } from '@/lib/db/server'
import { inviaFollowup } from '@/lib/mail/invio-followup'

export type Risultato = { ok: boolean; errore?: string }

/** Manda il follow-up approvato, dentro il thread del preventivo. */
export async function approvaFollowup(id: string): Promise<Risultato> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false, errore: 'Sessione non valida.' }

  const org = sessione.organizzazione.id
  const esito = await inviaFollowup({ admin: clientAdmin(), followupId: id, organizationId: org })

  revalidatePath('/followups')
  return esito.ok ? { ok: true } : esito
}

/**
 * Approvazione multipla: un tocco per tutti i richiami selezionati.
 * Si ferma al primo errore ma restituisce il conteggio di quanti sono partiti.
 */
export async function approvaTutti(ids: string[]): Promise<{ ok: boolean; inviati: number; errore?: string }> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false, inviati: 0, errore: 'Sessione non valida.' }

  const org = sessione.organizzazione.id
  const admin = clientAdmin()

  let inviati = 0
  let errore: string | undefined

  for (const id of ids) {
    const esito = await inviaFollowup({ admin, followupId: id, organizationId: org })
    if (esito.ok) inviati += 1
    else errore = esito.errore
  }

  revalidatePath('/followups')
  return { ok: inviati > 0, inviati, errore }
}

/** Salta il follow-up: il cliente ha già risposto o non serve più. */
export async function saltaFollowup(id: string): Promise<Risultato> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false, errore: 'Sessione non valida.' }

  const supabase = await clientServer()
  const { error } = await supabase
    .from('followups')
    .update({ status: 'skipped' })
    .eq('id', id)
    .eq('organization_id', sessione.organizzazione.id)

  if (error) return { ok: false, errore: error.message }

  revalidatePath('/followups')
  return { ok: true }
}
