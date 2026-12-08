'use server'

import { revalidatePath } from 'next/cache'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientAdmin } from '@/lib/db/admin'
import { clientServer } from '@/lib/db/server'
import { generaProposteDaCorrezioni } from '@/lib/impara/correzioni'

export type Risultato = { ok: boolean; errore?: string }

/** P27 · Applica una proposta nata dai preventivi passati. */
export async function accettaPropostaPassato(dati: {
  tipo: 'listino' | 'regola' | 'stile'
  payload: Record<string, unknown>
}): Promise<Risultato> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false, errore: 'Sessione non valida.' }

  const supabase = await clientServer()
  const org = sessione.organizzazione.id

  if (dati.tipo === 'listino') {
    const productId = String(dati.payload.productId ?? '')
    const prezzo = Number(dati.payload.unitPriceCents ?? 0)
    if (!productId || prezzo <= 0) return { ok: false, errore: 'Dati incompleti.' }

    const { data: esistente } = await supabase
      .from('price_entries')
      .select('id')
      .eq('organization_id', org)
      .eq('product_id', productId)
      .eq('min_qty', 1)
      .maybeSingle()

    if (esistente) {
      await supabase.from('price_entries').update({ unit_price_cents: prezzo }).eq('id', esistente.id)
    } else {
      await supabase.from('price_entries').insert({
        organization_id: org,
        product_id: productId,
        unit_price_cents: prezzo,
        min_qty: 1,
      })
    }
  }

  if (dati.tipo === 'regola') {
    const customerId = String(dati.payload.customerId ?? '')
    const percentuale = Number(dati.payload.percentuale ?? 0)
    if (!customerId || percentuale <= 0) return { ok: false, errore: 'Dati incompleti.' }

    await supabase.from('pricing_rules').insert({
      organization_id: org,
      type: 'customer_discount',
      params: { customer_id: customerId, discount_bps: Math.round(percentuale * 100) } as never,
      priority: 100,
      active: true,
    })
  }

  if (dati.tipo === 'stile') {
    await supabase
      .from('commercial_terms')
      .upsert(
        {
          organization_id: org,
          notes_legal: `Stile delle email: ${String(dati.payload.registro ?? 'breve')} (circa ${String(dati.payload.lunghezzaMedia ?? '')} caratteri).`,
        },
        { onConflict: 'organization_id' },
      )
  }

  await supabase.from('audit_log').insert({
    organization_id: org,
    actor: sessione.utente.id,
    action: 'proposta_passato_accettata',
    entity: 'learning',
    entity_id: null,
    diff: { tipo: dati.tipo, payload: dati.payload } as never,
  })

  revalidatePath('/impara')
  revalidatePath('/knowledge')
  return { ok: true }
}

/** P28 · Accetta o rifiuta una proposta nata dalle correzioni. */
export async function decidiProposta(id: string, accettata: boolean): Promise<Risultato> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false, errore: 'Sessione non valida.' }

  const admin = clientAdmin()
  const org = sessione.organizzazione.id

  const { data: proposta } = await admin
    .from('learning_proposals')
    .select('id, payload, descrizione')
    .eq('id', id)
    .eq('organization_id', org)
    .maybeSingle()

  if (!proposta) return { ok: false, errore: 'Proposta non trovata.' }

  if (accettata) {
    const payload = (proposta.payload ?? {}) as { campo?: string; valore?: string }
    const supabase = await clientServer()

    await supabase.from('commercial_terms').upsert(
      {
        organization_id: org,
        notes_legal: `Preferenza appresa: ${payload.campo ?? 'valore'} → ${payload.valore ?? ''}`,
      },
      { onConflict: 'organization_id' },
    )
  }

  await admin
    .from('learning_proposals')
    .update({
      stato: accettata ? 'accettata' : 'rifiutata',
      snooze_until: accettata ? null : new Date(Date.now() + 30 * 86_400_000).toISOString(),
    })
    .eq('id', id)

  revalidatePath('/impara')
  return { ok: true }
}

/** Riesegue l'analisi delle correzioni su richiesta. */
export async function analizzaCorrezioni(): Promise<Risultato> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false, errore: 'Sessione non valida.' }

  const quante = await generaProposteDaCorrezioni(sessione.organizzazione.id)
  revalidatePath('/impara')
  return { ok: true, errore: quante ? undefined : 'Nessuna correzione ripetuta da proporre.' }
}
