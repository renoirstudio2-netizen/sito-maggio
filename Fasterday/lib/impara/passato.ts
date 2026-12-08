import { clientAdmin } from '@/lib/db/admin'

export type PropostaPassato = {
  chiave: string
  tipo: 'listino' | 'regola' | 'stile'
  titolo: string
  descrizione: string
  fonte: string
  payload: Record<string, unknown>
}

/**
 * P27 · Impara dal passato.
 * Legge i preventivi già inviati e ne ricava proposte: prezzi usati davvero,
 * sconti ricorrenti, stile delle email. Niente si applica da solo.
 */
export async function proposteDalPassato(organizzazioneId: string): Promise<PropostaPassato[]> {
  const admin = clientAdmin()

  const [{ data: preventivi }, { data: righe }, { data: bozze }, { data: prodotti }, { data: listino }] =
    await Promise.all([
      admin
        .from('quotes')
        .select('id, opportunity_id, subtotal_cents, sent_at')
        .eq('organization_id', organizzazioneId)
        .not('sent_at', 'is', null)
        .order('sent_at', { ascending: false })
        .limit(200),
      admin
        .from('quote_lines')
        .select('quote_id, product_id, description, unit_price_cents, qty')
        .eq('organization_id', organizzazioneId)
        .limit(2000),
      admin
        .from('email_drafts')
        .select('body')
        .eq('organization_id', organizzazioneId)
        .eq('status', 'sent')
        .limit(50),
      admin.from('products').select('id, name, sku').eq('organization_id', organizzazioneId).limit(500),
      admin
        .from('price_entries')
        .select('product_id, unit_price_cents, min_qty')
        .eq('organizzazione_id' as never, organizzazioneId),
    ])

  const proposte: PropostaPassato[] = []
  const perProdotto = new Map<string, { somma: number; quante: number; nome: string }>()

  for (const riga of righe ?? []) {
    if (!riga.product_id) continue
    const attuale = perProdotto.get(riga.product_id) ?? { somma: 0, quante: 0, nome: riga.description }
    attuale.somma += riga.unit_price_cents
    attuale.quante += 1
    perProdotto.set(riga.product_id, attuale)
  }

  const nomeProdotto = new Map((prodotti ?? []).map((prodotto) => [prodotto.id, prodotto]))

  for (const [productId, dati] of perProdotto) {
    if (dati.quante < 2) continue
    const medio = Math.round(dati.somma / dati.quante)
    const prodotto = nomeProdotto.get(productId)

    proposte.push({
      chiave: `listino-${productId}`,
      tipo: 'listino',
      titolo: `Prezzo medio di ${prodotto?.name ?? dati.nome}`,
      descrizione: `Usato ${dati.quante} volte a una media di ${(medio / 100).toFixed(2)} €. Se è il prezzo giusto, lo fisso a listino.`,
      fonte: `preventivi inviati (${dati.quante} righe)`,
      payload: { productId, unitPriceCents: medio },
    })
  }

  const prezzoListino = new Map<string, number>()
  for (const voce of listino ?? []) {
    if (Number(voce.min_qty) <= 1 && !prezzoListino.has(voce.product_id)) {
      prezzoListino.set(voce.product_id, voce.unit_price_cents)
    }
  }

  const scontiPerTrattativa = new Map<string, number[]>()
  for (const preventivo of preventivi ?? []) {
    if (!preventivo.opportunity_id) continue
    const sue = (righe ?? []).filter((riga) => riga.quote_id === preventivo.id)
    if (!sue.length) continue

    const pieno = sue.reduce((somma, riga) => {
      const base = prezzoListino.get(riga.product_id ?? '') ?? riga.unit_price_cents
      return somma + base * Number(riga.qty)
    }, 0)
    if (pieno <= 0) continue

    const sconto = Math.round((1 - (preventivo.subtotal_cents ?? 0) / pieno) * 100)
    if (sconto < 2) continue

    scontiPerTrattativa.set(preventivo.opportunity_id, [
      ...(scontiPerTrattativa.get(preventivo.opportunity_id) ?? []),
      sconto,
    ])
  }

  if (scontiPerTrattativa.size) {
    const { data: trattative } = await admin
      .from('opportunities')
      .select('id, customer_id')
      .eq('organization_id', organizzazioneId)
      .in('id', [...scontiPerTrattativa.keys()])

    const ids = (trattative ?? []).map((voce) => voce.customer_id).filter(Boolean) as string[]
    const { data: clienti } = ids.length
      ? await admin.from('customers').select('id, name').in('id', ids)
      : { data: [] as Array<{ id: string; name: string }> }

    const nomeCliente = new Map((clienti ?? []).map((cliente) => [cliente.id, cliente.name]))

    for (const trattativa of trattative ?? []) {
      const valori = scontiPerTrattativa.get(trattativa.id) ?? []
      if (valori.length < 2) continue
      const medio = Math.round(valori.reduce((a, b) => a + b, 0) / valori.length)
      if (medio < 2) continue

      proposte.push({
        chiave: `regola-${trattativa.customer_id}`,
        tipo: 'regola',
        titolo: `Sconto abituale per ${nomeCliente.get(trattativa.customer_id ?? '') ?? 'cliente'}`,
        descrizione: `Nei preventivi è comparso uno sconto medio del ${medio}%. Diventa lo sconto di quel cliente?`,
        fonte: `${valori.length} preventivi inviati`,
        payload: { customerId: trattativa.customer_id, percentuale: medio },
      })
    }
  }

  if ((bozze ?? []).length >= 3) {
    const lunghezze = (bozze ?? []).map((bozza) => (bozza.body ?? '').length)
    const media = Math.round(lunghezze.reduce((a, b) => a + b, 0) / lunghezze.length)

    proposte.push({
      chiave: 'stile-lunghezza',
      tipo: 'stile',
      titolo: 'Lo stile delle tue email',
      descrizione: `Le email di preventivo sono lunghe in media ${media} caratteri. Salvo questo come tono aziendale e lo uso nelle bozze.`,
      fonte: `${(bozze ?? []).length} email inviate`,
      payload: { lunghezzaMedia: media, registro: media < 400 ? 'breve' : 'disteso' },
    })
  }

  return proposte.slice(0, 12)
}
