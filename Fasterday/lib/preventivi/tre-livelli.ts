import { normalizza } from '@/lib/ai/abbinamento'
import { clientAdmin } from '@/lib/db/admin'
import { calcolaPreventivo, type Regola, type VocePrezzo } from '@/lib/pricing/engine'

export type Livello = 'base' | 'consigliata' | 'premium'

export type Opzione = {
  livello: Livello
  nome: string
  perche: string
  totalCents: number
  marginBps: number | null
  trafficLight: 'green' | 'yellow' | 'red'
  righe: Array<{ productId: string | null; description: string; qty: number; unitPriceCents: number }>
}

type Voce = { productId: string | null; description: string; qty: number; unitPriceCents: number }

/**
 * P25 · Tre livelli dello stesso preventivo.
 *
 * Base: com'è adesso. Consigliata: alternativa migliore per rapporto qualità
 * prezzo. Premium: alternativa superiore. I prezzi vengono **solo** dal listino
 * e dal motore. Se il catalogo non offre alternative valide, l'opzione non nasce.
 */
export async function generaTreLivelli(
  organizzazioneId: string,
  quoteId: string,
): Promise<Opzione[]> {
  const admin = clientAdmin()

  const [{ data: quote }, { data: righe }, { data: prodotti }, { data: prezzi }, { data: regole }] =
    await Promise.all([
      admin.from('quotes').select('id').eq('id', quoteId).maybeSingle(),
      admin
        .from('quote_lines')
        .select('product_id, description, qty, unit_price_cents, position')
        .eq('quote_id', quoteId)
        .order('position'),
      admin
        .from('products')
        .select('id, sku, name, active, attributes')
        .eq('organization_id', organizzazioneId),
      admin
        .from('price_entries')
        .select('id, product_id, unit_price_cents, min_qty, valid_from, valid_to')
        .eq('organization_id', organizzazioneId),
      admin
        .from('pricing_rules')
        .select('id, type, params, priority, active')
        .eq('organization_id', organizzazioneId),
    ])

  if (!quote || !righe?.length) return []

  const attivi = (prodotti ?? []).filter((prodotto) => prodotto.active !== false)
  const prezzoDi = new Map<string, number>()
  for (const voce of prezzi ?? []) {
    if (Number(voce.min_qty) <= 1 && !prezzoDi.has(voce.product_id)) {
      prezzoDi.set(voce.product_id, voce.unit_price_cents)
    }
  }

  const costi: Record<string, number | undefined> = {}
  for (const prodotto of attivi) {
    const attributi = (prodotto.attributes ?? {}) as { cost_cents?: number }
    costi[prodotto.id] = attributi.cost_cents ?? undefined
  }

  const listino: VocePrezzo[] = (prezzi ?? []).map((voce) => ({
    id: voce.id,
    productId: voce.product_id,
    unitPriceCents: voce.unit_price_cents,
    minQty: Number(voce.min_qty),
    validFrom: voce.valid_from,
    validTo: voce.valid_to,
  }))

  const regoleMotore: Regola[] = (regole ?? [])
    .filter((regola) => regola.active !== false)
    .map((regola) => ({
      id: regola.id,
      type: regola.type as Regola['type'],
      params: (regola.params ?? {}) as Record<string, unknown>,
      priority: regola.priority ?? 0,
    }))

  const calcola = (voci: Voce[]) => {
    const esito = calcolaPreventivo({
      righe: voci.map((voce) => ({
        productId: voce.productId,
        description: voce.description,
        qty: voce.qty,
        confidence: 1,
        qtyEsplicita: true,
      })),
      listino,
      regole: regoleMotore,
      costi,
    })

    return {
      totalCents: esito.totalCents,
      marginBps: esito.margineBps,
      trafficLight: esito.trafficLight,
      righe: voci.map((voce, indice) => ({
        ...voce,
        unitPriceCents: esito.righe[indice]?.unitPriceCents ?? voce.unitPriceCents,
      })),
    }
  }

  const vociBase: Voce[] = (righe ?? []).map((voce) => ({
    productId: voce.product_id,
    description: voce.description,
    qty: Number(voce.qty),
    unitPriceCents: voce.unit_price_cents,
  }))

  const base: Opzione = {
    livello: 'base',
    nome: 'Base',
    perche: 'Quello che ha chiesto, al prezzo più basso che possiamo fare.',
    ...calcola(vociBase),
  }

  // Famiglia del prodotto: le prime due parole del nome, normalizzate.
  const famiglia = (nome: string) => normalizza(nome).split(' ').slice(0, 2).join(' ')

  const alternativePer = (prodottoId: string | null) => {
    const sorgente = attivi.find((prodotto) => prodotto.id === prodottoId)
    if (!sorgente) return []
    const chiave = famiglia(sorgente.name)

    return attivi
      .filter(
        (prodotto) =>
          prodotto.id !== sorgente.id &&
          famiglia(prodotto.name) === chiave &&
          prezzoDi.has(prodotto.id),
      )
      .map((prodotto) => ({ prodotto, prezzo: prezzoDi.get(prodotto.id)! }))
  }

  const variante = (tipo: 'consigliata' | 'premium'): Opzione | null => {
    const voci: Voce[] = []
    let sostituite = 0

    for (const riga of righe ?? []) {
      const prezzoAttuale = Number(riga.unit_price_cents)
      const alternative = alternativePer(riga.product_id)

      if (!alternative.length) {
        voci.push({
          productId: riga.product_id,
          description: riga.description,
          qty: Number(riga.qty),
          unitPriceCents: prezzoAttuale,
        })
        continue
      }

      alternative.sort((a, b) => a.prezzo - b.prezzo)

      const scelta =
        tipo === 'consigliata'
          ? (alternative.find((voce) => voce.prezzo >= prezzoAttuale * 0.95) ?? alternative[0])
          : alternative[alternative.length - 1]

      voci.push({
        productId: scelta.prodotto.id,
        description: scelta.prodotto.name,
        qty: Number(riga.qty),
        unitPriceCents: scelta.prezzo,
      })
      sostituite += 1
    }

    if (sostituite === 0) return null

    return {
      livello: tipo,
      nome: tipo === 'consigliata' ? 'Consigliata' : 'Premium',
      perche:
        tipo === 'consigliata'
          ? 'Le alternative con il miglior rapporto qualità prezzo.'
          : 'Le versioni superiori: più prestazioni, stesso lavoro.',
      ...calcola(voci),
    }
  }

  const opzioni = [base, variante('consigliata'), variante('premium')].filter(
    (voce): voce is Opzione => voce !== null,
  )

  if (opzioni.length < 2) return []

  await admin.from('quote_options').upsert(
    opzioni.map((opzione) => ({
      organization_id: organizzazioneId,
      quote_id: quoteId,
      livello: opzione.livello,
      nome: opzione.nome,
      perche: opzione.perche,
      righe: opzione.righe as never,
      total_cents: opzione.totalCents,
      margin_bps: opzione.marginBps,
      attiva: true,
    })),
    { onConflict: 'quote_id,livello' },
  )

  return opzioni
}
