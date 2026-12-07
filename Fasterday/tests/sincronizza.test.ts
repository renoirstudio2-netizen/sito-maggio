import { describe, expect, it } from 'vitest'

import type { MessaggioEmail } from '@/lib/mail/connector'
import { MESSAGGI_MOCK, MockConnector } from '@/lib/mail/mock'
import { sincronizza, type PortaSincronizzazione } from '@/lib/mail/sincronizza'
import type { StatoThread } from '@/lib/mail/thread'

/** Thread che nella casella finta sono vere richieste di preventivo. */
const RICHIESTE = new Set([
  't-rossi',
  't-aula',
  't-verdi',
  't-conti',
  't-albergo',
  't-galloro',
  't-comune',
  't-neri',
  't-palestra',
  't-ferrero',
])

function archivioInMemoria(stati: Record<string, StatoThread> = {}) {
  const stato = {
    cursoreSalvato: null as string | null,
    messaggi: [] as Array<{ oggetto: string; richiesta: boolean; requestId: string | null }>,
    richieste: [] as string[],
    risposte: [] as Array<{ threadId: string; annullaFollowup: boolean }>,
  }

  const porta: PortaSincronizzazione = {
    async cursore() {
      return stato.cursoreSalvato
    },
    async salvaCursore(cursore) {
      stato.cursoreSalvato = cursore
    },
    async salvaMessaggio(messaggio, dati) {
      stato.messaggi.push({
        oggetto: messaggio.subject,
        richiesta: dati.richiesta,
        requestId: dati.requestId,
      })
    },
    async creaRichiesta(messaggio) {
      const id = `req-${messaggio.providerMessageId}`
      stato.richieste.push(id)
      return id
    },
    async statoThread(threadId) {
      return stati[threadId] ?? { quoteId: null, followupPendenti: 0, stage: null }
    },
    async rispostaCliente(threadId, azione) {
      stato.risposte.push({ threadId, annullaFollowup: azione.annullaFollowup })
    },
  }

  return { porta, stato }
}

const classificaFinta = async (messaggio: MessaggioEmail) => ({
  richiesta: RICHIESTE.has(messaggio.threadId),
  motivo: RICHIESTE.has(messaggio.threadId) ? 'chiede un preventivo' : 'non è una richiesta',
  confidenza: 0.95,
  filtroLocale: false,
})

describe('sincronizzazione della casella', () => {
  it('salva solo le richieste e conta il resto come scartato', async () => {
    const { porta, stato } = archivioInMemoria()
    const connettore = new MockConnector()

    const esito = await sincronizza({ connettore, porta, classifica: classificaFinta })

    expect(esito.letti).toBe(20)
    expect(esito.richieste).toBe(10)
    expect(esito.scartati).toBe(10)
    expect(esito.risposte).toBe(0)
    expect(stato.richieste).toHaveLength(10)
    expect(stato.messaggi.filter((messaggio) => messaggio.richiesta)).toHaveLength(10)
  })

  it('alla seconda passata non rilegge nulla grazie al cursore', async () => {
    const { porta, stato } = archivioInMemoria()
    const connettore = new MockConnector()

    await sincronizza({ connettore, porta, classifica: classificaFinta })
    expect(stato.cursoreSalvato).toBe('20')

    const secondo = await sincronizza({ connettore, porta, classifica: classificaFinta })
    expect(secondo.letti).toBe(0)
    expect(secondo.richieste).toBe(0)
    expect(secondo.cursore).toBe('20')
  })

  it('riconosce la risposta del cliente e chiude i follow-up', async () => {
    const { porta, stato } = archivioInMemoria({
      't-rossi': { quoteId: 'q-1', followupPendenti: 2, stage: 'quote_sent' },
    })
    const connettore = new MockConnector()

    const esito = await sincronizza({ connettore, porta, classifica: classificaFinta })

    expect(esito.risposte).toBe(1)
    expect(esito.richieste).toBe(9)
    expect(stato.risposte[0]?.threadId).toBe('t-rossi')
    expect(stato.risposte[0]?.annullaFollowup).toBe(true)
    expect(esito.dettagli.find((voce) => voce.esito === 'risposta')?.motivo).toContain('follow-up')
  })

  it('collega ogni richiesta al messaggio che l’ha generata', async () => {
    const { porta, stato } = archivioInMemoria()

    await sincronizza({ connettore: new MockConnector(), porta, classifica: classificaFinta })

    const conRichiesta = stato.messaggi.filter((messaggio) => messaggio.requestId !== null)
    expect(conRichiesta).toHaveLength(10)
    expect(conRichiesta[0]?.requestId).toMatch(/^req-mock-/)
  })

  it('funziona anche col classificatore vero (filtro locale) senza chiamare il modello', async () => {
    const { porta } = archivioInMemoria()
    const chiamate: string[] = []

    const esito = await sincronizza({
      connettore: new MockConnector(MESSAGGI_MOCK.slice(0, 3)),
      porta,
      classifica: async (messaggio) => {
        chiamate.push(messaggio.subject)
        return { richiesta: true, motivo: 'forzata nel test', confidenza: 1, filtroLocale: false }
      },
    })

    expect(esito.letti).toBe(3)
    expect(chiamate).toHaveLength(3)
  })
})
