'use server'

import { revalidatePath } from 'next/cache'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'

export type Risultato = { ok: boolean; errore?: string }

/** Scollega una casella: via i token e i dati sincronizzati di quell'account. */
export async function scollegaCasella(id: string): Promise<Risultato> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false, errore: 'Sessione non valida.' }

  const supabase = await clientServer()

  const { error } = await supabase
    .from('mail_accounts')
    .delete()
    .eq('id', id)
    .eq('organization_id', sessione.organizzazione.id)

  if (error) return { ok: false, errore: error.message }

  await supabase.from('audit_log').insert({
    organization_id: sessione.organizzazione.id,
    actor: sessione.utente.id,
    action: 'casella_scollegata',
    entity: 'mail_accounts',
    entity_id: id,
    diff: {},
  })

  revalidatePath('/settings/mail')
  return { ok: true }
}
