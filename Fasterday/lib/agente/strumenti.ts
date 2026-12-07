import { clientAdmin } from '@/lib/db/admin'

export type Azione = { etichetta: string; href: string }
export type EsitoStrumento = { dati: unknown; azioni: Azione[] }

export type Strumento =
  | 'search_opportunities'
  | 'get_quote'
  | 'list_stale_quotes'
  | 'customer_summary'
  | 'pipeline_stats'
  | 'draft_followup'

/**
 * Strumenti dell'agente (P13). Tutti in sola lettura tranne draft_followup, che
 * crea solo una bozza in stato pending: nessuna email parte da qui.
 * Ogni funzione filtra per organizzazione: non esiste modo di leggere altro.
 */
export async function eseguiStrumento(
  organizzazioneId: string,
  strumento: Strumento,
  argomenti: Record<string, unknown>,
): Promise<EsitoStrumento> {
  const admin = clientAdmin()
  const testo = (chiave: string) => String(argomenti[chiave] ?? '').trim()

  if (strumento === 'search_opportunities') {
    const cerca = testo('testo')
    const { data } = await admin
      .from('opportunities')
      .select('id, stage, value_cents, customer_id, updated_at')
      .eq('organization_id', organizzazioneId)
      .order('updated_at', { ascending: false })
      .limit(30)

    const clienti = await nomiClienti(organizzazioneId)
    const filtrate = (data ?? []).filter((voce) => {
      if (!cerca) return true
      const nome = (clienti.get(voce.customer_id ?? '') ?? '').toLowerCase()
      return nome.includes(cerca.toLowerCase())
    })

    return {
      dati: filtrate.map((voce) => ({
        cliente: clienti.get(voce.customer_id ?? '') ?? 'senza nome',
        fase: voce.stage,
        valore: voce.value_cents,
        fermoDaGiorni: giorniDa(voce.updated_at),
      })),
      azioni: [{ etichetta: 'Apri trattative', href: '/pipeline' }],
    }
  }

  if (strumento === 'get_quote') {
    const id = testo('id')
    const { data } = await admin
      .from('quotes')
      .select('id, version, status, total_cents, margin_bps, traffic_light, sent_at')
      .eq('organization_id', organizzazioneId)
      .eq('status', id ? 'sent' : 'draft')
      .limit(5)

    return {
      dati: (data ?? []).map((voce) => ({
        id: voce.id,
        versione: voce.version,
        stato: voce.status,
        totale: voce.total_cents,
        margineBps: voce.margin_bps,
        semaforo: voce.traffic_light,
        inviatoIl: voce.sent_at,
      })),
      azioni: (data ?? []).slice(0, 3).map((voce) => ({
        etichetta: `Preventivo v${voce.version}`,
        href: `/quotes/${voce.id}`,
      })),
    }
  }

  if (strumento === 'list_stale_quotes') {
    const soglia = new Date(Date.now() - 5 * 86_400_000).toISOString()
    const { data } = await admin
      .from('quotes')
      .select('id, version, status, total_cents, sent_at')
      .eq('organization_id', organizzazioneId)
      .eq('status', 'sent')
      .lte('sent_at', soglia)
      .order('sent_at')
      .limit(20)

    return {
      dati: (data ?? []).map((voce) => ({
        id: voce.id,
        versione: voce.version,
        totale: voce.total_cents,
        senzaRispostaDaGiorni: giorniDa(voce.sent_at),
      })),
      azioni: [{ etichetta: 'Vai ai follow-up', href: '/followups' }],
    }
  }


  if (strumento === 'customer_summary') {
    const cerca = testo('cliente').toLowerCase()
    const clienti = await nomiClienti(organizzazioneId)
    const trovato = [...clienti.entries()].find(([, nome]) => nome.toLowerCase().includes(cerca))

    if (!trovato) {
      return {
        dati: { trovato: false, cercato: testo('cliente') },
        azioni: [{ etichetta: 'Clienti', href: '/customers' }],
      }
    }

    const [id, nome] = trovato
    const { data: opportunita } = await admin
      .from('opportunities')
      .select('stage, value_cents, updated_at')
      .eq('organization_id', organizzazioneId)
      .eq('customer_id', id)

    return {
      dati: { nome, trattative: opportunita ?? [] },
      azioni: [{ etichetta: `Apri ${nome}`, href: '/customers' }],
    }
  }

  if (strumento === 'pipeline_stats') {
    const { data } = await admin
      .from('opportunities')
      .select('stage, value_cents')
      .eq('organization_id', organizzazioneId)

    const perFase = new Map<string, { quanti: number; valore: number }>()
    for (const voce of data ?? []) {
      const attuale = perFase.get(voce.stage) ?? { quanti: 0, valore: 0 }
      perFase.set(voce.stage, {
        quanti: attuale.quanti + 1,
        valore: attuale.valore + (voce.value_cents ?? 0),
      })
    }

    return {
      dati: Object.fromEntries(perFase),
      azioni: [
        { etichetta: 'Pipeline', href: '/pipeline' },
        { etichetta: 'Dashboard', href: '/dashboard' },
      ],
    }
  }

  // draft_followup: crea solo bozze da approvare, non invia nulla.
  const { data: fermi } = await admin
    .from('quotes')
    .select('id')
    .eq('organization_id', organizzazioneId)
    .eq('status', 'sent')
    .lte('sent_at', new Date(Date.now() - 3 * 86_400_000).toISOString())
    .limit(10)

  let create = 0
  for (const preventivo of fermi ?? []) {
    const { data: esistente } = await admin
      .from('followups')
      .select('id')
      .eq('quote_id', preventivo.id)
      .eq('status', 'pending')
      .maybeSingle()
    if (esistente) continue

    await admin.from('followups').insert({
      organization_id: organizzazioneId,
      quote_id: preventivo.id,
      due_at: new Date().toISOString(),
      status: 'pending',
    })
    create += 1
  }

  return {
    dati: { bozzeCreate: create },
    azioni: [{ etichetta: 'Rivedi i follow-up', href: '/followups' }],
  }
}

async function nomiClienti(organizzazioneId: string): Promise<Map<string, string>> {
  const admin = clientAdmin()
  const { data } = await admin
    .from('customers')
    .select('id, name')
    .eq('organization_id', organizzazioneId)
    .limit(200)

  const mappa = new Map<string, string>()
  for (const cliente of data ?? []) mappa.set(cliente.id, cliente.name)
  return mappa
}

function giorniDa(data: string | null): number | null {
  if (!data) return null
  return Math.max(0, Math.floor((Date.now() - new Date(data).getTime()) / 86_400_000))
}
