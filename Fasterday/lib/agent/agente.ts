import { chiediJson } from '@/lib/ai/openrouter'
import { clientAdmin } from '@/lib/db/admin'

import { catalogoPerModello, eseguiTool, type Azione, type Contesto } from './tools'

export type Passo = {
  strumento: string
  argomenti: Record<string, unknown>
  esito: string
  /** Dati strutturati per i blocchi visivi della chat. */
  dati?: unknown
}

export type RispostaAgente = {
  testo: string
  azioni: Azione[]
  passi: Passo[]
  /** Se c'è, c'è un'azione che aspetta un sì. */
  conferma: {
    strumento: string
    rischio: string
    descrizione: string
    argomenti: Record<string, unknown>
  } | null
}

/**
 * Il commerciale (P17).
 *
 * Ciclo: il modello sceglie uno strumento per volta, si esegue, si aggiunge il
 * risultato al contesto, e si continua finché non ha abbastanza per rispondere
 * (massimo 8 passi). Le azioni rischiose si fermano al primo passo e tornano
 * al chiamante come richiesta di conferma.
 */
export async function rispondi(dati: {
  domanda: string
  contesto: Contesto
  storia?: Array<{ ruolo: 'utente' | 'agente'; testo: string }>
}): Promise<RispostaAgente> {
  const { domanda, contesto } = dati

  const memoria = await memoriaAziendale(contesto.organizzazioneId)

  const sistema = [
    'Sei il commerciale di un’azienda italiana che usa Fasterday. Rispondi in italiano, breve e concreto.',
    'Conosci il software: richieste, preventivi, trattative, follow-up, listino, regole, clienti.',
    'Regole di precisione: usa solo i dati che ottieni dagli strumenti; se un dato manca dillo; non inventare mai numeri, prezzi, sconti o margini.',
    'I prezzi li calcola il motore dai dati aziendali: tu li riporti, non li stimi.',
    'Non inviare mai email: al massimo prepari una bozza con draft_email.',
    memoria ? `Memoria aziendale: ${memoria}` : '',
    'Strumenti disponibili (usa il nome esatto):',
    catalogoPerModello(),
    'Casi tipici: «qual è il prodotto più economico/caro?» → search_price_list SENZA testo (ordina per prezzo);',
    '«quanto ho in trattativa?» → pipeline_stats; «cosa è fermo?» → list_stale_quotes o search_opportunities;',
    '«sposta Rossi in negoziazione» → update_opportunity_stage; «cambia il prezzo delle viti» → update_price_entry.',
    'Rispondi SOLO con JSON: {"strumento": string|null, "argomenti": object, "risposta": string|null}.',
    'Se hai già i dati per rispondere, metti strumento null e scrivi la risposta (massimo 90 parole).',
    'Se ti serve un altro dato, compila strumento e argomenti e lascia risposta null.',
  ]
    .filter(Boolean)
    .join('\n')

  const passi: Passo[] = []
  const risultati: string[] = []
  let conferma: RispostaAgente['conferma'] = null
  let rispostaFinale = ''

  for (let giro = 0; giro < 8; giro += 1) {
    const utente = [
      `Pagina corrente: ${contesto.pagina ?? 'non indicata'}`,
      contesto.entita ? `Entità selezionata: ${contesto.entita}` : '',
      contesto.filtri ? `Filtri attivi: ${JSON.stringify(contesto.filtri)}` : '',
      dati.storia?.length
        ? `Conversazione finora:\n${dati.storia.map((voce) => `${voce.ruolo}: ${voce.testo}`).join('\n')}`
        : '',
      `Domanda: ${domanda}`,
      risultati.length ? `Dati raccolti finora:\n${risultati.join('\n---\n')}` : '',
    ]
      .filter(Boolean)
      .join('\n')

    const risposta = await chiediJson({ sistema, utente, compito: 'agent', maxTokens: 1500 })
    if (!risposta.ok) {
      return {
        testo: `Non riesco a ragionare sulla richiesta: ${risposta.errore}`,
        azioni: [],
        passi,
        conferma: null,
      }
    }

    let letto: { strumento?: string | null; argomenti?: unknown; risposta?: string | null }
    try {
      letto = JSON.parse(risposta.testo) as typeof letto
    } catch {
      return { testo: 'Non ho capito la risposta del modello.', azioni: [], passi, conferma: null }
    }

    if (!letto.strumento) {
      rispostaFinale = (letto.risposta ?? '').trim()
      break
    }

    const esito = await eseguiTool(
      letto.strumento,
      contesto,
      letto.argomenti ?? {},
    )

    if (esito.tipo === 'conferma') {
      conferma = {
        strumento: letto.strumento,
        rischio: esito.rischio,
        descrizione: esito.descrizione,
        argomenti: esito.argomenti,
      }
      rispostaFinale =
        letto.risposta?.trim() ||
        `Posso farlo: ${esito.descrizione.toLowerCase()}. Confermi?`
      break
    }

    if (esito.tipo === 'errore') {
      risultati.push(`Strumento ${letto.strumento}: ${esito.errore}`)
      passi.push({ strumento: letto.strumento, argomenti: {}, esito: `errore: ${esito.errore}` })
      continue
    }

    passi.push({
      strumento: letto.strumento,
      argomenti: (letto.argomenti ?? {}) as Record<string, unknown>,
      esito: esito.esito.testo,
      dati: esito.esito.dati,
    })
    risultati.push(`${letto.strumento} → ${esito.esito.testo}`)

    const ultimo = esito.esito
    if (ultimo.azioni?.length) {
      rispostaFinale = rispostaFinale || ''
    }

    // Se è un'azione già eseguita (rischio basso) si risponde subito.
    if (esito.rischio === 'basso' && letto.risposta) {
      rispostaFinale = letto.risposta.trim()
      break
    }
  }

  if (!rispostaFinale) {
    rispostaFinale =
      passi.length > 0
        ? passi[passi.length - 1].esito
        : 'Non ho trovato il dato che cercavi. Prova a chiedermelo in un altro modo.'
  }

  return {
    testo: rispostaFinale,
    azioni: [],
    passi,
    conferma,
  }
}

/** Condizioni e note dell'azienda: due righe, quel che basta al modello. */
async function memoriaAziendale(organizzazioneId: string): Promise<string> {
  const admin = clientAdmin()
  const { data } = await admin
    .from('commercial_terms')
    .select('payment_terms, delivery_terms, validity_days, notes_legal')
    .eq('organization_id', organizzazioneId)
    .maybeSingle()

  if (!data) return ''

  return [
    data.payment_terms ? `Pagamenti: ${data.payment_terms}` : '',
    data.delivery_terms ? `Consegna: ${data.delivery_terms}` : '',
    data.validity_days ? `Validità preventivo: ${data.validity_days} giorni` : '',
    data.notes_legal ? `Note: ${data.notes_legal}` : '',
  ]
    .filter(Boolean)
    .join(' · ')
    .slice(0, 600)
}
