import { normalizza } from '@/lib/ai/abbinamento'
import { clientAdmin } from '@/lib/db/admin'

import type { CampiMappatura, Mappatura } from './importa'

export type EsitoImport = {
  ok: boolean
  nuovi: number
  aggiornati: number
  invariati: number
  scartati: number
  errore?: string
}

const numero = (valore: string) =>
  Number(
    String(valore ?? '')
      .replace(/[^\d,.-]/g, '')
      .replace(/\.(\d{3})/g, '$1')
      .replace(',', '.'),
  ) || 0

/**
 * P21 · Applica il listino mappato.
 * Ogni import lascia una versione con lo snapshot: si può sempre tornare.
 */
export async function applicaImport(dati: {
  organizzazioneId: string
  fonte: string
  righe: string[][]
  mappatura: Mappatura
}): Promise<EsitoImport> {
  const admin = clientAdmin()
  const { organizzazioneId, fonte, righe, mappatura } = dati

  const colonnaDi = (campo: CampiMappatura) =>
    Object.entries(mappatura).find(([, valore]) => valore === campo)?.[0]

  const colonnaSku = colonnaDi('sku')
  const colonnaNome = colonnaDi('nome')
  const colonnaPrezzo = colonnaDi('prezzo')
  const colonnaQty = colonnaDi('quantita')
  const colonnaCosto = colonnaDi('costo')

  if (!colonnaPrezzo || (!colonnaNome && !colonnaSku)) {
    return {
      ok: false,
      nuovi: 0,
      aggiornati: 0,
      invariati: 0,
      scartati: 0,
      errore: 'Servono almeno la colonna del nome (o SKU) e quella del prezzo.',
    }
  }

  const intestazioni = (righe[0] ?? []).map((voce) => String(voce ?? '').trim())
  const valoreDi = (riga: string[], intestazione: string | undefined) =>
    intestazione === undefined ? '' : String(riga[intestazioni.indexOf(intestazione)] ?? '')

  const corpo = righe
    .slice(1)
    .filter((riga) => riga.some((cella) => String(cella ?? '').trim()))

  const { data: esistenti } = await admin
    .from('products')
    .select('id, sku, name')
    .eq('organization_id', organizzazioneId)
    .limit(2000)

  const perSku = new Map((esistenti ?? []).map((prodotto) => [prodotto.sku.toLowerCase(), prodotto]))
  const perNome = new Map((esistenti ?? []).map((prodotto) => [normalizza(prodotto.name), prodotto]))

  const snapshot: Array<Record<string, unknown>> = []
  let nuovi = 0
  let aggiornati = 0
  let invariati = 0
  let scartati = 0

  for (const riga of corpo.slice(0, 500)) {
    const sku = valoreDi(riga, colonnaSku).trim()
    const nome = valoreDi(riga, colonnaNome).trim()
    const prezzo = Math.round(numero(valoreDi(riga, colonnaPrezzo)) * 100)
    const qty = Math.max(1, Number(numero(valoreDi(riga, colonnaQty))) || 1)
    const costo = colonnaCosto ? Math.round(numero(valoreDi(riga, colonnaCosto)) * 100) : 0

    if ((!sku && !nome) || prezzo <= 0) {
      scartati += 1
      continue
    }

    const esistente =
      (sku ? perSku.get(sku.toLowerCase()) : undefined) ?? perNome.get(normalizza(nome))

    let productId = esistente?.id ?? null

    if (!productId) {
      const { data: creato } = await admin
        .from('products')
        .insert({
          organization_id: organizzazioneId,
          sku: sku || `IMP-${Date.now()}-${snapshot.length}`,
          name: nome || sku,
          active: true,
          attributes: (costo ? { cost_cents: costo } : {}) as never,
        })
        .select('id')
        .single()

      productId = creato?.id ?? null
      if (productId) nuovi += 1
    }

    if (!productId) {
      scartati += 1
      continue
    }

    const { data: prezzoAttuale } = await admin
      .from('price_entries')
      .select('id, unit_price_cents')
      .eq('organization_id', organizzazioneId)
      .eq('product_id', productId)
      .eq('min_qty', qty)
      .maybeSingle()

    if (prezzoAttuale?.unit_price_cents === prezzo) {
      invariati += 1
    } else if (prezzoAttuale) {
      await admin
        .from('price_entries')
        .update({ unit_price_cents: prezzo })
        .eq('id', prezzoAttuale.id)
      aggiornati += 1
    } else {
      await admin.from('price_entries').insert({
        organization_id: organizzazioneId,
        product_id: productId,
        unit_price_cents: prezzo,
        min_qty: qty,
      })
      aggiornati += 1
    }

    snapshot.push({ sku, nome, prezzo, quantita: qty })
  }

  await admin.from('price_list_versions').insert({
    organization_id: organizzazioneId,
    source_name: fonte.slice(0, 120),
    product_count: snapshot.length,
    snapshot: snapshot as never,
    note: `${nuovi} nuovi, ${aggiornati} aggiornati, ${invariati} invariati`,
  })

  return { ok: true, nuovi, aggiornati, invariati, scartati }
}
