'use server'

import { revalidatePath } from 'next/cache'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'
import type { Json } from '@/lib/db/types'
import type { Regola } from '@/lib/pricing/engine'

export type Risultato = { ok: boolean; errore?: string }

async function contesto() {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false as const, errore: 'Sessione non valida.' }
  const supabase = await clientServer()
  return { ok: true as const, organizzazioneId: sessione.organizzazione.id, supabase }
}

/** Modifica inline di un prodotto: nome, prezzo base e costo. */
export async function aggiornaProdotto(dati: {
  id: string
  nome: string
  prezzoCents: number
  costoCents: number | null
  prezzoId: string | null
}): Promise<Risultato> {
  const base = await contesto()
  if (!base.ok) return base

  const nome = dati.nome.trim()
  if (nome.length < 2) return { ok: false, errore: 'Il nome è troppo corto.' }
  if (!Number.isInteger(dati.prezzoCents) || dati.prezzoCents < 0) {
    return { ok: false, errore: 'Prezzo non valido.' }
  }

  const { data: prodotto } = await base.supabase
    .from('products')
    .select('attributes')
    .eq('id', dati.id)
    .eq('organization_id', base.organizzazioneId)
    .maybeSingle()

  if (!prodotto) return { ok: false, errore: 'Prodotto non trovato.' }

  const attributi = { ...((prodotto.attributes ?? {}) as Record<string, unknown>) }
  if (dati.costoCents !== null && Number.isInteger(dati.costoCents) && dati.costoCents >= 0) {
    attributi.cost_cents = dati.costoCents
  }

  const { error: erroreProdotto } = await base.supabase
    .from('products')
    .update({ name: nome, attributes: attributi as Json })
    .eq('id', dati.id)
    .eq('organization_id', base.organizzazioneId)

  if (erroreProdotto) return { ok: false, errore: erroreProdotto.message }

  if (dati.prezzoId) {
    const { error } = await base.supabase
      .from('price_entries')
      .update({ unit_price_cents: dati.prezzoCents })
      .eq('id', dati.prezzoId)
      .eq('organization_id', base.organizzazioneId)
    if (error) return { ok: false, errore: error.message }
  } else {
    const { error } = await base.supabase.from('price_entries').insert({
      organization_id: base.organizzazioneId,
      product_id: dati.id,
      unit_price_cents: dati.prezzoCents,
      min_qty: 1,
    })
    if (error) return { ok: false, errore: error.message }
  }

  revalidatePath('/knowledge')
  return { ok: true }
}

/** Crea o aggiorna una regola di prezzo. */
export async function salvaRegola(dati: {
  id: string | null
  tipo: Regola['type']
  params: Record<string, unknown>
  priorita: number
  attiva: boolean
}): Promise<Risultato> {
  const base = await contesto()
  if (!base.ok) return base

  const valori = {
    organization_id: base.organizzazioneId,
    type: dati.tipo,
    params: dati.params as Json,
    priority: Number.isFinite(dati.priorita) ? Math.round(dati.priorita) : 100,
    active: dati.attiva,
  }

  const { error } = dati.id
    ? await base.supabase
        .from('pricing_rules')
        .update(valori)
        .eq('id', dati.id)
        .eq('organization_id', base.organizzazioneId)
    : await base.supabase.from('pricing_rules').insert(valori)

  if (error) return { ok: false, errore: error.message }

  revalidatePath('/knowledge')
  return { ok: true }
}

export async function eliminaRegola(id: string): Promise<Risultato> {
  const base = await contesto()
  if (!base.ok) return base

  const { error } = await base.supabase
    .from('pricing_rules')
    .delete()
    .eq('id', id)
    .eq('organization_id', base.organizzazioneId)

  if (error) return { ok: false, errore: error.message }

  revalidatePath('/knowledge')
  return { ok: true }
}

/** Condizioni commerciali: una riga per organizzazione. */
export async function salvaCondizioni(dati: {
  pagamento: string
  validitaGiorni: number
  resa: string
  noteLegali: string
}): Promise<Risultato> {
  const base = await contesto()
  if (!base.ok) return base

  const { error: pulizia } = await base.supabase
    .from('commercial_terms')
    .delete()
    .eq('organization_id', base.organizzazioneId)

  if (pulizia) return { ok: false, errore: pulizia.message }

  const { error } = await base.supabase.from('commercial_terms').insert({
    organization_id: base.organizzazioneId,
    payment_terms: dati.pagamento || null,
    validity_days: Math.max(1, Math.round(dati.validitaGiorni)),
    delivery_terms: dati.resa || null,
    notes_legal: dati.noteLegali || null,
  })

  if (error) return { ok: false, errore: error.message }

  revalidatePath('/knowledge')
  return { ok: true }
}

export type EsitoSimulazione = {
  unitPriceCents: number
  lineTotalCents: number
  margineBps: number | null
  scontoBps: number
  trafficLight: 'green' | 'yellow' | 'red'
  motivi: string[]
  domandaSuggerita: string | null
  priceEntryId: string | null
  ruleIds: string[]
}

/** Prova una riga sul motore prezzi: alimenta il simulatore dell'editor regole. */
export async function simula(dati: {
  productId: string
  qty: number
  scontoClienteBps: number
}): Promise<{ ok: boolean; errore?: string; esito?: EsitoSimulazione }> {
  const base = await contesto()
  if (!base.ok) return base

  const { calcolaPreventivo } = await import('@/lib/pricing/engine')

  const [prodotto, prezzi, regole] = await Promise.all([
    base.supabase
      .from('products')
      .select('id, name, attributes')
      .eq('id', dati.productId)
      .eq('organization_id', base.organizzazioneId)
      .maybeSingle(),
    base.supabase
      .from('price_entries')
      .select('id, product_id, unit_price_cents, min_qty, valid_from, valid_to')
      .eq('organization_id', base.organizzazioneId),
    base.supabase
      .from('pricing_rules')
      .select('id, type, params, priority, active')
      .eq('organization_id', base.organizzazioneId),
  ])

  if (!prodotto.data) return { ok: false, errore: 'Prodotto non trovato.' }

  const attributi = (prodotto.data.attributes ?? {}) as { cost_cents?: number }

  const risultato = calcolaPreventivo({
    righe: [
      {
        productId: prodotto.data.id,
        description: prodotto.data.name,
        qty: dati.qty,
        confidence: 1,
        qtyEsplicita: true,
      },
    ],
    listino: (prezzi.data ?? []).map((voce) => ({
      id: voce.id,
      productId: voce.product_id,
      unitPriceCents: voce.unit_price_cents,
      minQty: Number(voce.min_qty),
      validFrom: voce.valid_from,
      validTo: voce.valid_to,
    })),
    regole: (regole.data ?? []).map((regola) => ({
      id: regola.id,
      type: regola.type as Regola['type'],
      params: (regola.params ?? {}) as Record<string, unknown>,
      priority: regola.priority,
      active: regola.active,
    })),
    cliente: { id: 'prova', scontoBps: dati.scontoClienteBps },
    costi: { [prodotto.data.id]: attributi.cost_cents },
  })

  const riga = risultato.righe[0]

  return {
    ok: true,
    esito: {
      unitPriceCents: riga?.unitPriceCents ?? 0,
      lineTotalCents: riga?.lineTotalCents ?? 0,
      margineBps: riga?.margineBps ?? null,
      scontoBps: riga?.scontoBps ?? 0,
      trafficLight: risultato.trafficLight,
      motivi: risultato.motivi,
      domandaSuggerita: risultato.domandaSuggerita,
      priceEntryId: riga?.source.priceEntryId ?? null,
      ruleIds: riga?.source.ruleIds ?? [],
    },
  }
}
