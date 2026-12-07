/**
 * Cosa fare quando arriva un messaggio in un thread già conosciuto.
 *
 * È una funzione pura: decide, non scrive. La sincronizzazione si limita a
 * eseguire le azioni restituite, così le regole si possono testare da sole.
 */

export type StatoThread = {
  /** Thread collegato a un preventivo già inviato al cliente. */
  quoteId: string | null
  /** Follow-up ancora in attesa di approvazione per quel preventivo. */
  followupPendenti: number
  /** Stadio attuale dell'opportunità collegata. */
  stage: string | null
}

export type AzioneThread =
  | { tipo: 'ignora'; motivo: string }
  | {
      tipo: 'risposta_cliente'
      annullaFollowup: boolean
      spostaInNegoziazione: boolean
      notifica: string
    }

export function decidiAzioneThread(stato: StatoThread, direzione: 'inbound' | 'outbound'): AzioneThread {
  if (direzione === 'outbound') {
    return { tipo: 'ignora', motivo: 'messaggio nostro' }
  }

  if (!stato.quoteId) {
    return { tipo: 'ignora', motivo: 'thread senza preventivo inviato' }
  }

  return {
    tipo: 'risposta_cliente',
    annullaFollowup: stato.followupPendenti > 0,
    spostaInNegoziazione: stato.stage !== 'negotiation',
    notifica:
      stato.followupPendenti > 0
        ? 'Il cliente ha risposto: follow-up annullati'
        : 'Il cliente ha risposto al preventivo',
  }
}
