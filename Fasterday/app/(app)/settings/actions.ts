'use server'

import { revalidatePath } from 'next/cache'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'

export type Risultato = { ok: boolean; errore?: string }

/**
 * Autopilot, giorni dei richiami e ritenzione.
 * Solo il titolare: sono scelte che valgono per tutta l'azienda.
 */
export async function salvaImpostazioni(formData: FormData): Promise<Risultato> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false, errore: 'Sessione non valida.' }
  if (sessione.ruolo !== 'owner') return { ok: false, errore: 'Solo il titolare può cambiare le impostazioni.' }

  const giorni = String(formData.get('giorni') ?? '3,7')
    .split(',')
    .map((voce) => Number(voce.trim()))
    .filter((voce) => Number.isFinite(voce) && voce > 0 && voce <= 60)

  if (giorni.length === 0) return { ok: false, errore: 'Indica almeno un giorno, per esempio 3,7.' }

  const ritenzione = Number(formData.get('ritenzione') ?? 0)
  const autopilot = formData.get('autopilot') === 'on'

  const supabase = await clientServer()
  const { error } = await supabase.from('settings').upsert(
    {
      organization_id: sessione.organizzazione.id,
      autopilot: { followup: autopilot },
      followup_days: giorni,
      retention_months: ritenzione > 0 ? ritenzione : null,
    },
    { onConflict: 'organization_id' },
  )

  if (error) return { ok: false, errore: error.message }

  revalidatePath('/settings')
  revalidatePath('/followups')
  return { ok: true }
}

/**
 * Elimina un cliente e tutto ciò che ne dipende (P15, diritto alla cancellazione).
 * Le richieste restano come storico anonimo: si azzera il collegamento.
 */
export async function eliminaCliente(clienteId: string): Promise<Risultato> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false, errore: 'Sessione non valida.' }
  if (sessione.ruolo !== 'owner') return { ok: false, errore: 'Solo il titolare può eliminare i dati.' }

  const supabase = await clientServer()
  const org = sessione.organizzazione.id

  await supabase.from('opportunities').delete().eq('organization_id', org).eq('customer_id', clienteId)
  await supabase
    .from('requests')
    .update({ customer_id: null })
    .eq('organization_id', org)
    .eq('customer_id', clienteId)

  const { error } = await supabase
    .from('customers')
    .delete()
    .eq('organization_id', org)
    .eq('id', clienteId)

  if (error) return { ok: false, errore: error.message }

  await supabase.from('audit_log').insert({
    organization_id: org,
    actor: sessione.utente.id,
    action: 'cliente_eliminato',
    entity: 'customers',
    entity_id: clienteId,
    diff: { motivo: 'richiesta del cliente' },
  })

  revalidatePath('/settings')
  revalidatePath('/customers')
  return { ok: true }
}
