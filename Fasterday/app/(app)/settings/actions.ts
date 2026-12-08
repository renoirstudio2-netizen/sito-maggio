'use server'

import { revalidatePath } from 'next/cache'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'

export type Risultato = { ok: boolean; errore?: string }

export type FaseAutomatica = 'automatico' | 'suggerisci'

/**
 * P20 · Come si comporta Fasterday sulle fasi e con quale soglia.
 * Solo il titolare: cambia il comportamento di tutta l'azienda.
 */
export async function salvaAutomazione(formData: FormData): Promise<Risultato> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false, errore: 'Sessione non valida.' }
  if (sessione.ruolo !== 'owner') {
    return { ok: false, errore: 'Solo il titolare può cambiare l’automazione.' }
  }

  const soglia = Number(formData.get('soglia') ?? 0.85)
  const fermaDopo = Number(formData.get('fermaDopo') ?? 5)

  if (!Number.isFinite(soglia) || soglia < 0 || soglia > 1) {
    return { ok: false, errore: 'La soglia va fra 0 e 1 (0,85 = 85%).' }
  }

  const stage_automation: Record<string, FaseAutomatica> = {}
  for (const fase of ['quote_sent', 'negotiation', 'won', 'lost']) {
    const scelta = String(formData.get(`fase_${fase}`) ?? 'suggerisci')
    stage_automation[fase] = scelta === 'automatico' ? 'automatico' : 'suggerisci'
  }

  const supabase = await clientServer()
  const { error } = await supabase.from('settings').upsert(
    {
      organization_id: sessione.organizzazione.id,
      stage_automation: stage_automation as never,
      confidence_threshold: soglia,
      stale_days: Number.isFinite(fermaDopo) ? Math.max(1, Math.min(60, fermaDopo)) : 5,
    },
    { onConflict: 'organization_id' },
  )

  if (error) return { ok: false, errore: error.message }

  revalidatePath('/settings')
  revalidatePath('/pipeline')
  return { ok: true }
}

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
