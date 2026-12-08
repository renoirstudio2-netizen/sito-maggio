import type { BozzaEmail, MailConnector, MessaggioEmail } from './connector'
import { classificaMessaggio, type Classificazione } from './classifica'
import { decidiAzioneThread, type StatoThread } from './thread'

/**
 * Orchestratore della sincronizzazione.
 *
 * Regola: si scaricano solo i messaggi nuovi (cursore del provider), si
 * classificano, e si salva **solo** ciò che serve. La casella non viene copiata.
 *
 * Tutta la persistenza passa da `PortaSincronizzazione`: così la logica si testa
 * con il MockConnector e un archivio in memoria, e domani si collega a Supabase
 * senza toccare una riga qui dentro.
 */

export type PortaSincronizzazione = {
  cursore(): Promise<string | null>
  salvaCursore(cursore: string | null): Promise<void>
  salvaMessaggio(
    messaggio: MessaggioEmail,
    dati: { richiesta: boolean; requestId: string | null; classificazione: Classificazione },
  ): Promise<void>
  creaRichiesta(messaggio: MessaggioEmail): Promise<string>
  statoThread(threadId: string): Promise<StatoThread>
  /** P20: legge la risposta e decide se spostare la trattativa. */
  valutaRisposta?(messaggio: MessaggioEmail): Promise<void>
  rispostaCliente(threadId: string, azione: { annullaFollowup: boolean; spostaInNegoziazione: boolean; notifica: string }): Promise<void>
}

export type EsitoSync = {
  letti: number
  richieste: number
  risposte: number
  scartati: number
  cursore: string | null
  dettagli: Array<{ oggetto: string; esito: 'richiesta' | 'risposta' | 'scartato'; motivo: string }>
}

export async function sincronizza(dati: {
  connettore: MailConnector
  porta: PortaSincronizzazione
  classifica?: (messaggio: MessaggioEmail) => Promise<Classificazione>
  /*
   * Il cron di Vercel viene ucciso a tempo: con questi due limiti il giro
   * finisce sempre, e il cursore avanza solo fino all'ultimo messaggio davvero
   * elaborato. Senza, la funzione moriva a metà e il giro dopo rileggeva tutto.
   */
  limiteMessaggi?: number
  budgetMs?: number
}): Promise<EsitoSync> {
  const classifica = dati.classifica ?? classificaMessaggio
  const cursoreIniziale = await dati.porta.cursore()
  const { messaggi, cursor } = await dati.connettore.listNewMessages(cursoreIniziale)

  const daLeggere = dati.limiteMessaggi ? messaggi.slice(0, dati.limiteMessaggi) : messaggi
  const inizio = Date.now()
  let ultimoProcessato: string | null = null
  let scaduto = false

  const esito: EsitoSync = {
    letti: messaggi.length,
    richieste: 0,
    risposte: 0,
    scartati: 0,
    cursore: cursor,
    dettagli: [],
  }

  for (const messaggio of daLeggere) {
    if (dati.budgetMs && Date.now() - inizio > dati.budgetMs) {
      scaduto = true
      break
    }
    ultimoProcessato = messaggio.providerMessageId
    // 1. È un thread che conosciamo già? Allora può essere la risposta del cliente.
    const stato = await dati.porta.statoThread(messaggio.threadId)
    const azione = decidiAzioneThread(stato, 'inbound')

    if (azione.tipo === 'risposta_cliente') {
      await dati.porta.rispostaCliente(messaggio.threadId, {
        annullaFollowup: azione.annullaFollowup,
        spostaInNegoziazione: azione.spostaInNegoziazione,
        notifica: azione.notifica,
      })
      // P20: la risposta può anche far vincere o perdere la trattativa.
      await dati.porta.valutaRisposta?.(messaggio)
      await dati.porta.salvaMessaggio(messaggio, {
        richiesta: false,
        requestId: null,
        classificazione: { richiesta: false, motivo: 'risposta del cliente', confidenza: 1, filtroLocale: true },
      })
      esito.risposte += 1
      esito.dettagli.push({ oggetto: messaggio.subject, esito: 'risposta', motivo: azione.notifica })
      continue
    }

    // 2. È una richiesta di preventivo?
    const classificazione = await classifica(messaggio)

    if (classificazione.richiesta) {
      const requestId = await dati.porta.creaRichiesta(messaggio)
      await dati.porta.salvaMessaggio(messaggio, { richiesta: true, requestId, classificazione })
      esito.richieste += 1
      esito.dettagli.push({ oggetto: messaggio.subject, esito: 'richiesta', motivo: classificazione.motivo })
      continue
    }

    // 3. Tutto il resto: newsletter, notifiche, mail interne.
    await dati.porta.salvaMessaggio(messaggio, { richiesta: false, requestId: null, classificazione })
    esito.scartati += 1
    esito.dettagli.push({ oggetto: messaggio.subject, esito: 'scartato', motivo: classificazione.motivo })
  }

  /*
   * Se il giro si è fermato prima (limite o tempo), il cursore avanza solo
   * fino all'ultimo messaggio elaborato: i successivi tornano al prossimo giro.
   */
  const parziale = scaduto || daLeggere.length < messaggi.length
  await dati.porta.salvaCursore(parziale && ultimoProcessato ? ultimoProcessato : cursor)

  return esito
}

/** Bozza di risposta a un thread esistente, senza cambiare i dati del preventivo. */
export function bozzaRispostaThread(dati: {
  a: string[]
  oggetto: string
  testo: string
  allegati: BozzaEmail['attachments']
}): BozzaEmail {
  return {
    to: dati.a,
    subject: dati.oggetto.startsWith('Re:') ? dati.oggetto : `Re: ${dati.oggetto}`,
    body: dati.testo,
    attachments: dati.allegati,
  }
}
