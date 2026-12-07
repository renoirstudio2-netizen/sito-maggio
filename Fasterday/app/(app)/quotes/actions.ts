'use server'

import { revalidatePath } from 'next/cache'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'
import { calcolaPreventivo, type Regola, type VocePrezzo } from '@/lib/pricing/engine'

export type Risultato = { ok: boolean; errore?: string; quoteId?: string }

async function contesto() {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false as const, errore: 'Sessione non valida.' }
  const supabase = await clientServer()
  return {
    ok: true as const,
    organizzazioneId: sessione.organizzazione.id,
    utenteId: sessione.utente.id,
    supabase,
  }
}

type EstrazioneSalvata = {
  righe?: Array<{
    description: string
    quantity: number | null
    abbinamento?: { productId: string | null; confidenza: number }
  }>
}

/**
 * Da richiesta letta a bozza di preventivo:
 * righe estratte → motore prezzi → quote + quote_lines con la fonte.
 */
export async function preparaPreventivo(requestId: string): Promise<Risultato> {
  const base = await contesto()
  if (!base.ok) return base

  const supabase = base.supabase
  const org = base.organizzazioneId

  const { data: richiesta } = await supabase
    .from('requests')
    .select('id, raw, customer_id')
    .eq('id', requestId)
    .eq('organization_id', org)
    .maybeSingle()

  if (!richiesta) return { ok: false, errore: 'Richiesta non trovata.' }

  const contenuto = (richiesta.raw ?? {}) as { estrazione?: EstrazioneSalvata }
  const estratte = contenuto.estrazione?.righe ?? []
  if (estratte.length === 0) return { ok: false, errore: 'Prima leggi la richiesta con l’AI.' }

  const [prezzi, regole, prodotti, opportunita] = await Promise.all([
    supabase
      .from('price_entries')
      .select('id, product_id, unit_price_cents, min_qty, valid_from, valid_to')
      .eq('organization_id', org),
    supabase
      .from('pricing_rules')
      .select('id, type, params, priority, active')
      .eq('organization_id', org),
    supabase.from('products').select('id, attributes').eq('organization_id', org),
    supabase
      .from('opportunities')
      .select('id')
      .eq('organization_id', org)
      .eq('request_id', requestId)
      .maybeSingle(),
  ])

  const costi: Record<string, number | undefined> = {}
  for (const prodotto of prodotti.data ?? []) {
    const attributi = (prodotto.attributes ?? {}) as { cost_cents?: number }
    if (typeof attributi.cost_cents === 'number') costi[prodotto.id] = attributi.cost_cents
  }

  const esito = calcolaPreventivo({
    righe: estratte.map((riga) => ({
      productId: riga.abbinamento?.productId ?? null,
      description: riga.description,
      qty: riga.quantity ?? 0,
      confidence: riga.abbinamento?.confidenza ?? 0,
      qtyEsplicita: riga.quantity !== null,
    })),
    listino: (prezzi.data ?? []).map<VocePrezzo>((voce) => ({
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
    cliente: richiesta.customer_id ? { id: richiesta.customer_id } : undefined,
    costi,
  })

  let opportunitaId = opportunita.data?.id

  if (!opportunitaId) {
    const { data: nuova } = await supabase
      .from('opportunities')
      .insert({
        organization_id: org,
        request_id: requestId,
        customer_id: richiesta.customer_id,
        stage: 'in_progress',
        value_cents: esito.totalCents,
        owner_id: base.utenteId,
      })
      .select('id')
      .single()
    opportunitaId = nuova?.id
  }

  if (!opportunitaId) return { ok: false, errore: 'Opportunità non creata.' }

  const { count: versioni } = await supabase
    .from('quotes')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', org)
    .eq('opportunity_id', opportunitaId)

  const { data: preventivo, error: errorePreventivo } = await supabase
    .from('quotes')
    .insert({
      organization_id: org,
      opportunity_id: opportunitaId,
      version: (versioni ?? 0) + 1,
      status: 'draft',
      traffic_light: esito.trafficLight,
      subtotal_cents: esito.subtotalCents,
      vat_cents: esito.vatCents,
      total_cents: esito.totalCents,
      margin_bps: esito.margineBps,
      valid_until: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    })
    .select('id')
    .single()

  if (errorePreventivo || !preventivo) {
    return { ok: false, errore: errorePreventivo?.message ?? 'Preventivo non creato.' }
  }

  const righe = esito.righe.map((riga, indice) => ({
    organization_id: org,
    quote_id: preventivo.id,
    product_id: riga.productId,
    description: riga.description,
    qty: riga.qty,
    unit_price_cents: riga.unitPriceCents,
    line_total_cents: riga.lineTotalCents,
    cost_cents: riga.costCents,
    source: {
      price_entry_id: riga.source.priceEntryId,
      rule_ids: riga.source.ruleIds,
      motivi: riga.problemi,
      sconto_bps: riga.scontoBps,
    },
    confidence: Math.min(1, Math.max(0, riga.confidence)),
    position: indice,
  }))

  const { error: erroreRighe } = await supabase.from('quote_lines').insert(righe)
  if (erroreRighe) return { ok: false, errore: erroreRighe.message }

  await supabase.from('audit_log').insert({
    organization_id: org,
    actor: base.utenteId,
    action: 'preventivo_creato',
    entity: 'quotes',
    entity_id: preventivo.id,
    diff: { righe: righe.length, semaforo: esito.trafficLight, motivi: esito.motivi },
  })

  revalidatePath('/quotes')
  revalidatePath('/requests')
  return { ok: true, quoteId: preventivo.id }
}

/** Modifica una riga e ricalcola i totali del preventivo (sempre col motore). */
export async function aggiornaRiga(dati: {
  lineId: string
  quoteId: string
  qty: number
  prezzoCents: number
}): Promise<Risultato> {
  const base = await contesto()
  if (!base.ok) return base

  if (!Number.isFinite(dati.qty) || dati.qty <= 0) return { ok: false, errore: 'Quantità non valida.' }
  if (!Number.isInteger(dati.prezzoCents) || dati.prezzoCents < 0) {
    return { ok: false, errore: 'Prezzo non valido.' }
  }

  const totaleRiga = Math.round(dati.prezzoCents * dati.qty)

  const { error: erroreRiga } = await base.supabase
    .from('quote_lines')
    .update({ qty: dati.qty, unit_price_cents: dati.prezzoCents, line_total_cents: totaleRiga })
    .eq('id', dati.lineId)
    .eq('organization_id', base.organizzazioneId)

  if (erroreRiga) return { ok: false, errore: erroreRiga.message }

  const { data: righe } = await base.supabase
    .from('quote_lines')
    .select('line_total_cents, cost_cents')
    .eq('quote_id', dati.quoteId)
    .eq('organization_id', base.organizzazioneId)

  const subtotal = (righe ?? []).reduce((totale, riga) => totale + riga.line_total_cents, 0)
  const costi = (righe ?? []).reduce((totale, riga) => totale + (riga.cost_cents ?? 0), 0)
  const vat = Math.round(subtotal * 0.22)
  const margine = subtotal > 0 ? Math.round(((subtotal - costi) / subtotal) * 10000) : null

  const { error: errorePreventivo } = await base.supabase
    .from('quotes')
    .update({
      subtotal_cents: subtotal,
      vat_cents: vat,
      total_cents: subtotal + vat,
      margin_bps: margine,
    })
    .eq('id', dati.quoteId)
    .eq('organization_id', base.organizzazioneId)

  if (errorePreventivo) return { ok: false, errore: errorePreventivo.message }

  revalidatePath(`/quotes/${dati.quoteId}`)
  return { ok: true }
}

/** Approva, salva bozza o rifiuta. L'invio (P10) parte solo da qui. */
export async function cambiaStatoPreventivo(
  quoteId: string,
  stato: 'draft' | 'approved' | 'rejected',
): Promise<Risultato> {
  const base = await contesto()
  if (!base.ok) return base

  const { error } = await base.supabase
    .from('quotes')
    .update({
      status: stato,
      approved_by: stato === 'approved' ? base.utenteId : null,
      approved_at: stato === 'approved' ? new Date().toISOString() : null,
    })
    .eq('id', quoteId)
    .eq('organization_id', base.organizzazioneId)

  if (error) return { ok: false, errore: error.message }

  await base.supabase.from('audit_log').insert({
    organization_id: base.organizzazioneId,
    actor: base.utenteId,
    action: `preventivo_${stato}`,
    entity: 'quotes',
    entity_id: quoteId,
    diff: {},
  })

  revalidatePath(`/quotes/${quoteId}`)
  revalidatePath('/quotes')
  return { ok: true }
}
