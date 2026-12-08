import { z } from 'zod'

import { normalizza } from '@/lib/ai/abbinamento'
import { clientAdmin } from '@/lib/db/admin'
import { registraCorrezione } from '@/lib/impara/correzioni'

export type Rischio = 'basso' | 'medio' | 'alto'

export type Azione = { etichetta: string; href: string }

export type Contesto = {
  organizzazioneId: string
  utenteId: string
  /** Pagina da cui è partita la domanda: serve a capire «aggiornami questo». */
  pagina?: string
  /** Entità selezionata, se c'è. */
  entita?: string
  filtri?: Record<string, unknown>
}

export type EsitoTool = {
  /** Riga breve per il modello: cosa è successo, con i numeri veri. */
  testo: string
  /** Dati strutturati per i blocchi visivi della chat. */
  dati: unknown
  azioni?: Azione[]
  /** Per le azioni: cosa cambia, mostrato nella card di conferma. */
  proposta?: { prima: string; dopo: string }
}

export type Definizione = {
  nome: string
  descrizione: string
  rischio: Rischio
  schema: z.ZodTypeAny
  esegui: (contesto: Contesto, argomenti: unknown) => Promise<EsitoTool>
}

const euro = (centesimi: number) =>
  new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(centesimi / 100)

const giorniFa = (data: string | null) =>
  data ? Math.max(0, Math.floor((Date.now() - new Date(data).getTime()) / 86_400_000)) : null

/* ---------------------------------------------------------------- LETTURA */

const searchOpportunities: Definizione = {
  nome: 'search_opportunities',
  descrizione: 'Cerca trattative per cliente o fase e riporta valore e giorni di fermo.',
  rischio: 'basso',
  schema: z.object({
    testo: z.string().optional(),
    fase: z.enum(['new', 'in_progress', 'quote_sent', 'negotiation', 'won', 'lost']).optional(),
  }),
  async esegui(contesto, argomenti) {
    const { testo, fase } = argomenti as { testo?: string; fase?: string }
    const admin = clientAdmin()

    let query = admin
      .from('opportunities')
      .select('id, stage, value_cents, customer_id, updated_at')
      .eq('organization_id', contesto.organizzazioneId)

    if (fase) query = query.eq('stage', fase as 'new')

    const { data } = await query.order('updated_at', { ascending: false }).limit(40)
    const clienti = await nomiClienti(contesto.organizzazioneId)

    const righe = (data ?? []).filter((voce) => {
      if (!testo) return true
      return normalizza(clienti.get(voce.customer_id ?? '') ?? '').includes(normalizza(testo))
    })

    return {
      testo: righe.length
        ? righe
            .slice(0, 10)
            .map(
              (voce) =>
                `${clienti.get(voce.customer_id ?? '') ?? 'senza nome'}: fase ${voce.stage}, ${euro(voce.value_cents ?? 0)}, ferma da ${giorniFa(voce.updated_at)} giorni`,
            )
            .join('\n')
        : 'Nessuna trattativa trovata con questi criteri.',
      dati: righe.map((voce) => ({
        id: voce.id,
        cliente: clienti.get(voce.customer_id ?? '') ?? 'senza nome',
        fase: voce.stage,
        valore: voce.value_cents ?? 0,
        fermoDaGiorni: giorniFa(voce.updated_at),
      })),
      azioni: [{ etichetta: 'Apri trattative', href: '/pipeline' }],
    }
  },
}

const pipelineStats: Definizione = {
  nome: 'pipeline_stats',
  descrizione: 'Totale per fase: quante trattative e quanto valgono.',
  rischio: 'basso',
  schema: z.object({}),
  async esegui(contesto) {
    const admin = clientAdmin()
    const { data } = await admin
      .from('opportunities')
      .select('stage, value_cents')
      .eq('organization_id', contesto.organizzazioneId)

    const perFase = new Map<string, { quanti: number; valore: number }>()
    for (const voce of data ?? []) {
      const attuale = perFase.get(voce.stage) ?? { quanti: 0, valore: 0 }
      perFase.set(voce.stage, {
        quanti: attuale.quanti + 1,
        valore: attuale.valore + (voce.value_cents ?? 0),
      })
    }

    const righe = [...perFase.entries()].map(([fase, dati]) => ({ fase, ...dati }))

    return {
      testo: righe.length
        ? righe.map((riga) => `${riga.fase}: ${riga.quanti} trattative, ${euro(riga.valore)}`).join('\n')
        : 'Nessuna trattativa in archivio.',
      dati: righe,
      azioni: [
        { etichetta: 'Pipeline', href: '/pipeline' },
        { etichetta: 'Dashboard', href: '/dashboard' },
      ],
    }
  },
}


const listFollowups: Definizione = {
  nome: 'list_followups',
  descrizione: 'Richieste di richiamo in attesa o già inviate.',
  rischio: 'basso',
  schema: z.object({ stato: z.enum(['pending', 'sent', 'skipped']).optional() }),
  async esegui(contesto, argomenti) {
    const { stato } = argomenti as { stato?: 'pending' | 'sent' | 'skipped' }
    const admin = clientAdmin()
    const { data } = await admin
      .from('followups')
      .select('id, due_at, status, quote_id, draft_body')
      .eq('organization_id', contesto.organizzazioneId)
      .eq('status', stato ?? 'pending')
      .order('due_at')
      .limit(20)

    return {
      testo: (data ?? []).length
        ? (data ?? [])
            .map(
              (voce) =>
                `Preventivo ${voce.quote_id.slice(0, 8)}: ${voce.status}, scadenza ${voce.due_at.slice(0, 10)}${voce.draft_body ? ', testo pronto' : ', testo da scrivere'}`,
            )
            .join('\n')
        : 'Nessun follow-up in questo stato.',
      dati: data ?? [],
      azioni: [{ etichetta: 'Follow-up', href: '/followups' }],
    }
  },
}

const searchPriceList: Definizione = {
  nome: 'search_price_list',
  descrizione: 'Cerca nel listino: prodotti e prezzi per quantità.',
  rischio: 'basso',
  schema: z.object({ testo: z.string().optional() }),
  async esegui(contesto, argomenti) {
    const { testo } = argomenti as { testo?: string }
    const admin = clientAdmin()

    const { data: prodotti } = await admin
      .from('products')
      .select('id, sku, name, uom')
      .eq('organization_id', contesto.organizzazioneId)
      .eq('active', true)
      .limit(200)

    const { data: prezzi } = await admin
      .from('price_entries')
      .select('product_id, unit_price_cents, min_qty')
      .eq('organization_id', contesto.organizzazioneId)
      .order('min_qty')

    const base = new Map<string, number>()
    for (const voce of prezzi ?? []) {
      if (Number(voce.min_qty) <= 1 && !base.has(voce.product_id)) {
        base.set(voce.product_id, voce.unit_price_cents)
      }
    }

    // Senza testo: classifica per prezzo. Serve a «qual è il più economico?».
    let trovati = (prodotti ?? []).filter((prodotto) =>
      testo ? normalizza(`${prodotto.sku} ${prodotto.name}`).includes(normalizza(testo)) : true,
    )

    if (!testo) {
      trovati = [...trovati]
        .filter((prodotto) => base.has(prodotto.id))
        .sort((a, b) => (base.get(a.id) ?? 0) - (base.get(b.id) ?? 0))
        .slice(0, 10)
    }

    return {
      testo: trovati.length
        ? trovati
            .slice(0, 8)
            .map((prodotto) => {
              const scaglioni = (prezzi ?? [])
                .filter((prezzo) => prezzo.product_id === prodotto.id)
                .map((prezzo) => `da ${prezzo.min_qty}: ${euro(prezzo.unit_price_cents)}`)
                .join(' · ')
              return `${prodotto.sku} ${prodotto.name} — ${scaglioni || 'senza prezzo'}`
            })
            .join('\n')
        : 'Nessun prodotto trovato nel listino.',
      dati: trovati.map((prodotto) => ({
        sku: prodotto.sku,
        nome: prodotto.name,
        prezzi: (prezzi ?? []).filter((prezzo) => prezzo.product_id === prodotto.id),
      })),
      azioni: [{ etichetta: 'Listino', href: '/knowledge' }],
    }
  },
}

const getRules: Definizione = {
  nome: 'get_rules',
  descrizione: 'Regole commerciali attive: sconti, scaglioni, spedizione, margine minimo.',
  rischio: 'basso',
  schema: z.object({}),
  async esegui(contesto) {
    const admin = clientAdmin()
    const { data } = await admin
      .from('pricing_rules')
      .select('id, type, params, priority, active')
      .eq('organization_id', contesto.organizzazioneId)
      .order('priority')

    return {
      testo: (data ?? []).length
        ? (data ?? [])
            .map(
              (regola) =>
                `${regola.type} (priorità ${regola.priority}${regola.active ? '' : ', spenta'}): ${JSON.stringify(regola.params)}`,
            )
            .join('\n')
        : 'Nessuna regola impostata.',
      dati: data ?? [],
      azioni: [{ etichetta: 'Regole', href: '/knowledge' }],
    }
  },
}

const listRequests: Definizione = {
  nome: 'list_requests',
  descrizione: 'Richieste ricevute, con stato e oggetto.',
  rischio: 'basso',
  schema: z.object({ stato: z.enum(['new', 'processed', 'archived']).optional() }),
  async esegui(contesto, argomenti) {
    const { stato } = argomenti as { stato?: 'new' | 'processed' | 'archived' }
    const admin = clientAdmin()
    const { data } = await admin
      .from('requests')
      .select('id, status, received_at, raw, source')
      .eq('organization_id', contesto.organizzazioneId)
      .eq('status', stato ?? 'new')
      .order('received_at', { ascending: false })
      .limit(15)

    return {
      testo: (data ?? []).length
        ? (data ?? [])
            .map((voce) => {
              const oggetto = (voce.raw as { oggetto?: string } | null)?.oggetto ?? 'senza oggetto'
              return `${voce.received_at.slice(0, 10)} · ${voce.source} · ${oggetto}`
            })
            .join('\n')
        : 'Nessuna richiesta in questo stato.',
      dati: data ?? [],
      azioni: [{ etichetta: 'Richieste', href: '/requests' }],
    }
  },
}

const customer360: Definizione = {
  nome: 'customer_360',
  descrizione: 'Scheda cliente: trattative, valore aperto, ultimo contatto.',
  rischio: 'basso',
  schema: z.object({ cliente: z.string().min(1) }),
  async esegui(contesto, argomenti) {
    const { cliente } = argomenti as { cliente: string }
    const admin = clientAdmin()
    const { data: clienti } = await admin
      .from('customers')
      .select('id, name, email, domain')
      .eq('organization_id', contesto.organizzazioneId)
      .limit(200)

    const trovato = (clienti ?? []).find((voce) =>
      normalizza(voce.name).includes(normalizza(cliente)),
    )
    if (!trovato) {
      return {
        testo: `Nessun cliente che somigli a «${cliente}».`,
        dati: { trovato: false },
        azioni: [{ etichetta: 'Clienti', href: '/customers' }],
      }
    }

    const { data: trattative } = await admin
      .from('opportunities')
      .select('stage, value_cents, updated_at')
      .eq('organization_id', contesto.organizzazioneId)
      .eq('customer_id', trovato.id)

    const aperto = (trattative ?? [])
      .filter((voce) => voce.stage !== 'won' && voce.stage !== 'lost')
      .reduce((somma, voce) => somma + (voce.value_cents ?? 0), 0)

    return {
      testo: `${trovato.name}${trovato.email ? ` (${trovato.email})` : ''}: ${(trattative ?? []).length} trattative, ${euro(aperto)} aperto.`,
      dati: { cliente: trovato, trattative: trattative ?? [] },
      azioni: [{ etichetta: 'Apri clienti', href: '/customers' }],
    }
  },
}

const getActivityLog: Definizione = {
  nome: 'get_activity_log',
  descrizione: 'Ultime azioni registrate: cosa è stato fatto e quando.',
  rischio: 'basso',
  schema: z.object({ limite: z.number().int().min(1).max(50).optional() }),
  async esegui(contesto, argomenti) {
    const { limite } = argomenti as { limite?: number }
    const admin = clientAdmin()
    const { data } = await admin
      .from('audit_log')
      .select('action, entity, created_at')
      .eq('organization_id', contesto.organizzazioneId)
      .order('created_at', { ascending: false })
      .limit(limite ?? 10)

    return {
      testo:
        (data ?? [])
          .map((voce) => `${voce.created_at.slice(0, 16).replace('T', ' ')} · ${voce.action} · ${voce.entity}`)
          .join('\n') || 'Nessuna attività registrata.',
      dati: data ?? [],
    }
  },
}

const describeApp: Definizione = {
  nome: 'describe_app',
  descrizione: 'Spiega come funziona Fasterday: schermate, flusso, dove si fa cosa.',
  rischio: 'basso',
  schema: z.object({}),
  async esegui() {
    const testo = [
      'Fasterday legge le richieste di preventivo, prepara i preventivi e segue i richiami.',
      'Schermate: Richieste, Preventivi, Trattative (kanban), Clienti, Memoria aziendale (listino, regole, condizioni), Follow-up, Dashboard, Impostazioni.',
      'Flusso: richiesta → analisi AI → preventivo in bozza → approvazione → invio del PDF per email → follow-up a 3 e 7 giorni → risposta del cliente che chiude o sposta in negoziazione.',
      'Regola ferma: i prezzi li calcola il motore dai dati aziendali, mai l’AI. Nessuna email parte senza il tuo ok.',
    ].join('\n')

    return {
      testo,
      dati: {
        schermate: ['/', '/requests', '/quotes', '/pipeline', '/customers', '/knowledge', '/followups', '/dashboard', '/settings'],
      },
    }
  },
}

async function nomiClienti(organizzazioneId: string): Promise<Map<string, string>> {
  const admin = clientAdmin()
  const { data } = await admin
    .from('customers')
    .select('id, name')
    .eq('organization_id', organizzazioneId)
    .limit(300)

  const mappa = new Map<string, string>()
  for (const cliente of data ?? []) mappa.set(cliente.id, cliente.name)
  return mappa
}

/* ------------------------------------------------------------------ AZIONI */

async function scriviLog(
  contesto: Contesto,
  azione: string,
  entita: string,
  entitaId: string | null,
  diff: Record<string, unknown>,
) {
  await clientAdmin()
    .from('audit_log')
    .insert({
      organization_id: contesto.organizzazioneId,
      actor: contesto.utenteId,
      action: azione,
      entity: entita,
      entity_id: entitaId,
      diff: diff as never,
    })
}

const updateOpportunityStage: Definizione = {
  nome: 'update_opportunity_stage',
  descrizione: 'Sposta una trattativa in un’altra fase. Chiede conferma prima.',
  rischio: 'medio',
  schema: z.object({
    cliente: z.string().min(1),
    fase: z.enum(['new', 'in_progress', 'quote_sent', 'negotiation', 'won', 'lost']),
    motivo: z.string().optional(),
  }),
  async esegui(contesto, argomenti) {
    const { cliente, fase, motivo } = argomenti as {
      cliente: string
      fase: 'new' | 'in_progress' | 'quote_sent' | 'negotiation' | 'won' | 'lost'
      motivo?: string
    }
    const admin = clientAdmin()
    const clienti = await nomiClienti(contesto.organizzazioneId)
    const trovato = [...clienti.entries()].find(([, nome]) =>
      normalizza(nome).includes(normalizza(cliente)),
    )

    if (!trovato) {
      return { testo: `Non trovo un cliente che somigli a «${cliente}».`, dati: { ok: false } }
    }

    const [clienteId, nome] = trovato
    const { data: trattativa } = await admin
      .from('opportunities')
      .select('id, stage')
      .eq('organization_id', contesto.organizzazioneId)
      .eq('customer_id', clienteId)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (!trattativa) {
      return { testo: `${nome} non ha trattative aperte.`, dati: { ok: false } }
    }

    const { error } = await admin
      .from('opportunities')
      .update({ stage: fase, lost_reason: fase === 'lost' ? (motivo ?? 'non indicato') : null })
      .eq('id', trattativa.id)
      .eq('organization_id', contesto.organizzazioneId)

    if (error) return { testo: `Non riesco a spostarla: ${error.message}`, dati: { ok: false } }

    await scriviLog(contesto, 'trattativa_spostata_da_agente', 'opportunities', trattativa.id, {
      da: trattativa.stage,
      a: fase,
    })

    return {
      testo: `${nome}: da ${trattativa.stage} a ${fase}.`,
      dati: { ok: true, cliente: nome, da: trattativa.stage, a: fase },
      azioni: [{ etichetta: 'Apri trattative', href: '/pipeline' }],
      proposta: { prima: trattativa.stage, dopo: fase },
    }
  },
}

const updatePriceEntry: Definizione = {
  nome: 'update_price_entry',
  descrizione: 'Cambia il prezzo di un prodotto nel listino. Tocca i preventivi futuri.',
  rischio: 'alto',
  schema: z.object({
    prodotto: z.string().min(1),
    prezzoCents: z.number().int().min(0),
    minQty: z.number().min(0).optional(),
  }),
  async esegui(contesto, argomenti) {
    const { prodotto, prezzoCents, minQty } = argomenti as {
      prodotto: string
      prezzoCents: number
      minQty?: number
    }
    const admin = clientAdmin()

    const { data: prodotti } = await admin
      .from('products')
      .select('id, sku, name')
      .eq('organization_id', contesto.organizzazioneId)
      .limit(300)

    const trovato = (prodotti ?? []).find((voce) =>
      normalizza(`${voce.sku} ${voce.name}`).includes(normalizza(prodotto)),
    )
    if (!trovato) return { testo: `Prodotto «${prodotto}» non trovato.`, dati: { ok: false } }

    const { data: voce } = await admin
      .from('price_entries')
      .select('id, unit_price_cents')
      .eq('organization_id', contesto.organizzazioneId)
      .eq('product_id', trovato.id)
      .order('min_qty')
      .limit(1)
      .maybeSingle()

    if (!voce) {
      return { testo: `${trovato.name} non ha prezzi a listino.`, dati: { ok: false } }
    }

    await admin
      .from('price_entries')
      .update({ unit_price_cents: prezzoCents })
      .eq('id', voce.id)
      .eq('organization_id', contesto.organizzazioneId)

    await scriviLog(contesto, 'prezzo_modificato_da_agente', 'price_entries', voce.id, {
      prodotto: trovato.name,
      da: voce.unit_price_cents,
      a: prezzoCents,
    })

    return {
      testo: `${trovato.name}: da ${euro(voce.unit_price_cents)} a ${euro(prezzoCents)}.`,
      dati: { ok: true, prodotto: trovato.name, da: voce.unit_price_cents, a: prezzoCents },
      azioni: [{ etichetta: 'Listino', href: '/knowledge' }],
      proposta: { prima: euro(voce.unit_price_cents), dopo: euro(prezzoCents) },
    }
  },
}

const draftEmail: Definizione = {
  nome: 'draft_email',
  descrizione: 'Prepara una bozza di email. Non la invia: resta da approvare.',
  rischio: 'medio',
  schema: z.object({
    cliente: z.string().min(1),
    oggetto: z.string().min(2),
    testo: z.string().min(10),
  }),
  async esegui(contesto, argomenti) {
    const { cliente, oggetto, testo } = argomenti as {
      cliente: string
      oggetto: string
      testo: string
    }
    const admin = clientAdmin()
    const clienti = await nomiClienti(contesto.organizzazioneId)
    const trovato = [...clienti.entries()].find(([, nome]) =>
      normalizza(nome).includes(normalizza(cliente)),
    )
    if (!trovato) return { testo: `Cliente «${cliente}» non trovato.`, dati: { ok: false } }

    // La bozza va agganciata a un preventivo: senza, non c'è un thread a cui
    // rispondere e l'email partirebbe fuori conversazione.
    const { data: trattativa } = await admin
      .from('opportunities')
      .select('id')
      .eq('organization_id', contesto.organizzazioneId)
      .eq('customer_id', trovato[0])
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    const { data: preventivo } = trattativa
      ? await admin
          .from('quotes')
          .select('id')
          .eq('opportunity_id', trattativa.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()
      : { data: null }

    if (!preventivo) {
      return {
        testo: `${trovato[1]} non ha ancora un preventivo: la bozza va agganciata a uno.`,
        dati: { ok: false },
      }
    }

    const { data, error } = await admin
      .from('email_drafts')
      .insert({
        organization_id: contesto.organizzazioneId,
        quote_id: preventivo.id,
        subject: oggetto,
        body: testo,
        status: 'draft',
      })
      .select('id')
      .single()

    if (error) return { testo: `Bozza non creata: ${error.message}`, dati: { ok: false } }

    return {
      testo: `Bozza pronta per ${trovato[1]}: «${oggetto}». Non è stata inviata.`,
      dati: { ok: true, id: data.id, oggetto },
      azioni: [{ etichetta: 'Apri preventivi', href: '/quotes' }],
    }
  },
}

const updateQuoteLine: Definizione = {
  nome: 'update_quote_line',
  descrizione: 'Cambia quantità o prezzo di una riga di preventivo, con i totali ricalcolati.',
  rischio: 'medio',
  schema: z.object({
    preventivo: z.string().uuid(),
    riga: z.number().int().min(0),
    quantita: z.number().min(0).optional(),
    prezzoCents: z.number().int().min(0).optional(),
  }),
  async esegui(contesto, argomenti) {
    const { preventivo, riga, quantita, prezzoCents } = argomenti as {
      preventivo: string
      riga: number
      quantita?: number
      prezzoCents?: number
    }
    const admin = clientAdmin()

    const { data: quote } = await admin
      .from('quotes')
      .select('id, status')
      .eq('id', preventivo)
      .eq('organization_id', contesto.organizzazioneId)
      .maybeSingle()

    if (!quote) return { testo: 'Preventivo non trovato.', dati: { ok: false } }
    if (quote.status === 'sent' || quote.status === 'accepted') {
      return {
        testo: 'Il preventivo è già partito: non si tocca, va creata una nuova versione.',
        dati: { ok: false },
      }
    }

    const { data: righe } = await admin
      .from('quote_lines')
      .select('id, description, qty, unit_price_cents, position')
      .eq('quote_id', preventivo)
      .order('position')

    const voce = (righe ?? [])[riga]
    if (!voce) return { testo: `La riga ${riga + 1} non esiste.`, dati: { ok: false } }

    const nuovaQty = quantita ?? Number(voce.qty)
    const nuovoPrezzo = prezzoCents ?? voce.unit_price_cents
    const totale = Math.round(nuovaQty * nuovoPrezzo)

    await admin
      .from('quote_lines')
      .update({
        qty: nuovaQty,
        unit_price_cents: nuovoPrezzo,
        line_total_cents: totale,
        source: { ...(voce as unknown as { source?: Record<string, unknown> }).source, modificato_da: 'agente' } as never,
      })
      .eq('id', voce.id)

    const totalePreventivo = (righe ?? []).reduce((somma, corrente) => {
      const qt = corrente.id === voce.id ? nuovaQty : Number(corrente.qty)
      const prezzo = corrente.id === voce.id ? nuovoPrezzo : corrente.unit_price_cents
      return somma + Math.round(qt * prezzo)
    }, 0)

    await admin
      .from('quotes')
      .update({ subtotal_cents: totalePreventivo, total_cents: totalePreventivo })
      .eq('id', preventivo)

    await scriviLog(contesto, 'riga_modificata_da_agente', 'quote_lines', voce.id, {
      da: { qty: voce.qty, prezzo: voce.unit_price_cents },
      a: { qty: nuovaQty, prezzo: nuovoPrezzo },
    })

    // P28: la correzione diventa un segnale per le proposte future.
    await registraCorrezione({
      organizzazioneId: contesto.organizzazioneId,
      utenteId: contesto.utenteId,
      entita: 'quote_lines',
      entitaId: voce.id,
      campo: `prezzo ${voce.description}`,
      prima: String(voce.unit_price_cents),
      dopo: String(nuovoPrezzo),
    })

    return {
      testo: `Riga ${riga + 1} «${voce.description}»: ${nuovaQty} × ${euro(nuovoPrezzo)} = ${euro(totale)}. Totale preventivo ${euro(totalePreventivo)}.`,
      dati: { ok: true, totalePreventivo },
      azioni: [{ etichetta: 'Apri preventivo', href: `/quotes/${preventivo}` }],
      proposta: {
        prima: `${voce.qty} × ${euro(voce.unit_price_cents)}`,
        dopo: `${nuovaQty} × ${euro(nuovoPrezzo)}`,
      },
    }
  },
}

const linkCustomer: Definizione = {
  nome: 'link_customer',
  descrizione: 'Aggancia una richiesta al cliente giusto.',
  rischio: 'basso',
  schema: z.object({ richiesta: z.string().uuid(), cliente: z.string().min(1) }),
  async esegui(contesto, argomenti) {
    const { richiesta, cliente } = argomenti as { richiesta: string; cliente: string }
    const admin = clientAdmin()
    const clienti = await nomiClienti(contesto.organizzazioneId)
    const trovato = [...clienti.entries()].find(([, nome]) =>
      normalizza(nome).includes(normalizza(cliente)),
    )
    if (!trovato) return { testo: `Cliente «${cliente}» non trovato.`, dati: { ok: false } }

    await admin
      .from('requests')
      .update({ customer_id: trovato[0] })
      .eq('id', richiesta)
      .eq('organization_id', contesto.organizzazioneId)

    await admin
      .from('opportunities')
      .update({ customer_id: trovato[0] })
      .eq('request_id', richiesta)
      .eq('organization_id', contesto.organizzazioneId)

    return {
      testo: `Richiesta agganciata a ${trovato[1]}.`,
      dati: { ok: true, cliente: trovato[1] },
      azioni: [{ etichetta: 'Apri richieste', href: '/requests' }],
    }
  },
}

const applyDiscount: Definizione = {
  nome: 'apply_discount',
  descrizione: 'Imposta lo sconto abituale di un cliente (percentuale) per i prossimi preventivi.',
  rischio: 'alto',
  schema: z.object({ cliente: z.string().min(1), percentuale: z.number().min(0).max(60) }),
  async esegui(contesto, argomenti) {
    const { cliente, percentuale } = argomenti as { cliente: string; percentuale: number }
    const admin = clientAdmin()
    const clienti = await nomiClienti(contesto.organizzazioneId)
    const trovato = [...clienti.entries()].find(([, nome]) =>
      normalizza(nome).includes(normalizza(cliente)),
    )
    if (!trovato) return { testo: `Cliente «${cliente}» non trovato.`, dati: { ok: false } }

    const bps = Math.round(percentuale * 100)

    const { data: esistenti } = await admin
      .from('pricing_rules')
      .select('id, params')
      .eq('organization_id', contesto.organizzazioneId)
      .eq('type', 'customer_discount')
      .limit(50)

    const regola = (esistenti ?? []).find(
      (voce) => (voce.params as { customer_id?: string } | null)?.customer_id === trovato[0],
    )

    if (regola) {
      await admin
        .from('pricing_rules')
        .update({ params: { customer_id: trovato[0], discount_bps: bps } as never, active: true })
        .eq('id', regola.id)
    } else {
      await admin.from('pricing_rules').insert({
        organization_id: contesto.organizzazioneId,
        type: 'customer_discount',
        params: { customer_id: trovato[0], discount_bps: bps } as never,
        priority: 100,
        active: true,
      })
    }

    await scriviLog(contesto, 'sconto_cliente_da_agente', 'pricing_rules', regola?.id ?? null, {
      cliente: trovato[1],
      percentuale,
    })

    return {
      testo: `Sconto ${percentuale}% impostato per ${trovato[1]}.`,
      dati: { ok: true, cliente: trovato[1], percentuale },
      azioni: [{ etichetta: 'Regole', href: '/knowledge' }],
      proposta: { prima: regola ? 'sconto precedente' : 'nessuno sconto', dopo: `${percentuale}%` },
    }
  },
}

const createFollowupSequence: Definizione = {
  nome: 'create_followup_sequence',
  descrizione: 'Programma i richiami per i preventivi inviati e senza risposta.',
  rischio: 'medio',
  schema: z.object({ giorni: z.array(z.number().int().min(1).max(60)).min(1).max(5).optional() }),
  async esegui(contesto, argomenti) {
    const { giorni } = argomenti as { giorni?: number[] }
    const admin = clientAdmin()
    const passi = giorni ?? [3, 7]

    const { data: preventivi } = await admin
      .from('quotes')
      .select('id, sent_at')
      .eq('organization_id', contesto.organizzazioneId)
      .eq('status', 'sent')
      .not('sent_at', 'is', null)
      .limit(50)

    let creati = 0
    for (const preventivo of preventivi ?? []) {
      const { data: esistente } = await admin
        .from('followups')
        .select('id')
        .eq('quote_id', preventivo.id)
        .eq('status', 'pending')
        .maybeSingle()
      if (esistente) continue

      await admin.from('followups').insert({
        organization_id: contesto.organizzazioneId,
        quote_id: preventivo.id,
        due_at: new Date(
          new Date(preventivo.sent_at!).getTime() + passi[0] * 86_400_000,
        ).toISOString(),
        status: 'pending',
      })
      creati += 1
    }

    return {
      testo: `${creati} richiami programmati (${passi.join(' e ')} giorni). Restano da approvare.`,
      dati: { ok: true, creati, giorni: passi },
      azioni: [{ etichetta: 'Follow-up', href: '/followups' }],
    }
  },
}

const pauseSequence: Definizione = {
  nome: 'pause_sequence',
  descrizione: 'Mette in pausa i richiami in attesa, per un cliente o per tutti.',
  rischio: 'medio',
  schema: z.object({ cliente: z.string().optional() }),
  async esegui(contesto, argomenti) {
    const { cliente } = argomenti as { cliente?: string }
    const admin = clientAdmin()

    const { data: inAttesa } = await admin
      .from('followups')
      .select('id, quote_id')
      .eq('organization_id', contesto.organizzazioneId)
      .eq('status', 'pending')

    let daFermare = inAttesa ?? []

    if (cliente) {
      const clienti = await nomiClienti(contesto.organizzazioneId)
      const trovato = [...clienti.entries()].find(([, nome]) =>
        normalizza(nome).includes(normalizza(cliente)),
      )
      if (!trovato) return { testo: `Cliente «${cliente}» non trovato.`, dati: { ok: false } }

      const { data: trattative } = await admin
        .from('opportunities')
        .select('id')
        .eq('organization_id', contesto.organizzazioneId)
        .eq('customer_id', trovato[0])

      const ids = (trattative ?? []).map((voce) => voce.id)
      const { data: quoteCliente } = ids.length
        ? await admin.from('quotes').select('id').in('opportunity_id', ids)
        : { data: [] as Array<{ id: string }> }

      const ammessi = new Set((quoteCliente ?? []).map((voce) => voce.id))
      daFermare = daFermare.filter((voce) => ammessi.has(voce.quote_id))
    }

    for (const voce of daFermare) {
      await admin.from('followups').update({ status: 'skipped' }).eq('id', voce.id)
    }

    return {
      testo: `${daFermare.length} richiami in pausa${cliente ? ` per ${cliente}` : ''}.`,
      dati: { ok: true, fermati: daFermare.length },
      azioni: [{ etichetta: 'Follow-up', href: '/followups' }],
    }
  },
}

const getMailThread: Definizione = {
  nome: 'get_mail_thread',
  descrizione: 'Legge le ultime email di un cliente (oggetto, data, mittente).',
  rischio: 'basso',
  schema: z.object({ cliente: z.string().min(1) }),
  async esegui(contesto, argomenti) {
    const { cliente } = argomenti as { cliente: string }
    const admin = clientAdmin()
    const { data } = await admin
      .from('mail_messages')
      .select('subject, from_email, received_at, is_request')
      .eq('organization_id', contesto.organizzazioneId)
      .ilike('from_email', `%${cliente}%`)
      .order('received_at', { ascending: false })
      .limit(10)

    return {
      testo: (data ?? []).length
        ? (data ?? [])
            .map(
              (voce) =>
                `${voce.received_at.slice(0, 10)} · ${voce.from_email} · ${voce.subject ?? 'senza oggetto'}`,
            )
            .join('\n')
        : `Nessuna email da «${cliente}».`,
      dati: data ?? [],
      azioni: [{ etichetta: 'Richieste', href: '/requests' }],
    }
  },
}

const updateRule: Definizione = {
  nome: 'update_rule',
  descrizione: 'Modifica o attiva/disattiva una regola commerciale esistente. Chiede conferma.',
  rischio: 'alto',
  schema: z.object({
    tipo: z
      .enum(['customer_discount', 'volume_tier', 'shipping', 'surcharge', 'margin_floor'])
      .optional(),
    id: z.string().uuid().optional(),
    percentuale: z.number().min(0).max(100).optional(),
    attiva: z.boolean().optional(),
    parametri: z.record(z.string(), z.unknown()).optional(),
  }),
  async esegui(contesto, argomenti) {
    const { tipo, id, percentuale, attiva, parametri } = argomenti as {
      tipo?: 'customer_discount' | 'volume_tier' | 'shipping' | 'surcharge' | 'margin_floor'
      id?: string
      percentuale?: number
      attiva?: boolean
      parametri?: Record<string, unknown>
    }
    const admin = clientAdmin()

    let trovata = id ? { id } : null
    if (!trovata && tipo) {
      const { data } = await admin
        .from('pricing_rules')
        .select('id, params, active')
        .eq('organization_id', contesto.organizzazioneId)
        .eq('type', tipo)
        .order('priority')
        .limit(1)
      trovata = (data ?? [])[0] ?? null
    }

    if (!trovata) {
      return { testo: 'Non ho trovato la regola da aggiornare.', dati: { ok: false } }
    }

    const { data: regola } = await admin
      .from('pricing_rules')
      .select('id, type, params, active')
      .eq('id', trovata.id)
      .eq('organization_id', contesto.organizzazioneId)
      .maybeSingle()

    if (!regola) return { testo: 'Regola non trovata.', dati: { ok: false } }

    const nuovi: Record<string, unknown> = {
      ...((regola.params ?? {}) as Record<string, unknown>),
      ...(parametri ?? {}),
    }
    if (percentuale !== undefined) nuovi.discount_bps = Math.round(percentuale * 100)

    await admin
      .from('pricing_rules')
      .update({ params: nuovi as never, active: attiva ?? regola.active })
      .eq('id', regola.id)
      .eq('organization_id', contesto.organizzazioneId)

    await scriviLog(contesto, 'regola_modificata_da_agente', 'pricing_rules', regola.id, {
      tipo: regola.type,
      prima: regola.params,
      dopo: nuovi,
      attiva: attiva ?? regola.active,
    })

    return {
      testo: `Regola ${regola.type} aggiornata${attiva !== undefined ? (attiva ? ' e riattivata' : ' e disattivata') : ''}.`,
      dati: { ok: true, tipo: regola.type, prima: regola.params, dopo: nuovi },
      azioni: [{ etichetta: 'Regole', href: '/knowledge' }],
      proposta: {
        prima: JSON.stringify(regola.params),
        dopo: JSON.stringify(nuovi),
      },
    }
  },
}

export const REGISTRO: Definizione[] = [
  searchOpportunities,
  pipelineStats,
  listFollowups,
  searchPriceList,
  getRules,
  listRequests,
  customer360,
  getActivityLog,
  describeApp,
  updateOpportunityStage,
  updateQuoteLine,
  updatePriceEntry,
  updateRule,
  draftEmail,
  linkCustomer,
  applyDiscount,
  createFollowupSequence,
  pauseSequence,
  getMailThread,
]

export function trovaTool(nome: string): Definizione | undefined {
  return REGISTRO.find((voce) => voce.nome === nome)
}

/** Catalogo compatto per il prompt: nome, rischio, descrizione. */
export function catalogoPerModello(): string {
  return REGISTRO.map(
    (voce) => `- ${voce.nome} (${voce.rischio}): ${voce.descrizione}`,
  ).join('\n')
}

export type EsitoEsecuzione =
  | { tipo: 'eseguito'; esito: EsitoTool; rischio: Rischio }
  | { tipo: 'conferma'; rischio: Rischio; descrizione: string; argomenti: Record<string, unknown> }
  | { tipo: 'errore'; errore: string }

/**
 * Esegue un tool.
 *
 * Le azioni a rischio medio o alto non partono da sole: tornano una richiesta
 * di conferma con gli argomenti, e solo dopo il secondo sì si scrive sul
 * database. È la regola «proponi, conferma, esegui» del piano.
 */
export async function eseguiTool(
  nome: string,
  contesto: Contesto,
  argomenti: unknown,
  confermato = false,
): Promise<EsitoEsecuzione> {
  const definizione = trovaTool(nome)
  if (!definizione) return { tipo: 'errore', errore: `Strumento «${nome}» inesistente.` }

  const letto = definizione.schema.safeParse(argomenti ?? {})
  if (!letto.success) {
    return {
      tipo: 'errore',
      errore: `Argomenti non validi: ${letto.error.issues.map((problema) => `${problema.path.join('.')} ${problema.message}`).join('; ')}`,
    }
  }

  if (definizione.rischio !== 'basso' && !confermato) {
    return {
      tipo: 'conferma',
      rischio: definizione.rischio,
      descrizione: definizione.descrizione,
      argomenti: letto.data as Record<string, unknown>,
    }
  }

  try {
    const esito = await definizione.esegui(contesto, letto.data)
    return { tipo: 'eseguito', esito, rischio: definizione.rischio }
  } catch (errore) {
    return {
      tipo: 'errore',
      errore: errore instanceof Error ? errore.message : 'errore sconosciuto',
    }
  }
}
