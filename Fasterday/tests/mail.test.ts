import { describe, expect, it, vi } from 'vitest'

import { classificaMessaggio } from '@/lib/mail/classifica'
import { MESSAGGI_MOCK, MockConnector } from '@/lib/mail/mock'
import { decidiAzioneThread } from '@/lib/mail/thread'

describe('MockConnector', () => {
  it('ha venti messaggi in italiano', () => {
    expect(MESSAGGI_MOCK).toHaveLength(20)
    expect(MESSAGGI_MOCK.every((messaggio) => messaggio.bodyText.length > 10)).toBe(true)
  })

  it('con il cursore non ripete i messaggi già letti', async () => {
    const connettore = new MockConnector()
    const primo = await connettore.listNewMessages(null)
    expect(primo.messaggi).toHaveLength(20)

    const secondo = await connettore.listNewMessages(primo.cursor)
    expect(secondo.messaggi).toHaveLength(0)
    expect(secondo.cursor).toBe(primo.cursor)
  })

  it('restituisce i messaggi di un thread', async () => {
    const thread = await new MockConnector().getThread('t-aula')
    expect(thread).toHaveLength(1)
    expect(thread[0]?.subject).toContain('aula magna')
  })

  it('invia dentro il thread richiesto', async () => {
    const connettore = new MockConnector()
    const esito = await connettore.send(
      { to: ['cliente@example.it'], subject: 'Preventivo', body: 'Ecco il preventivo', attachments: [] },
      't-rossi',
    )
    expect(esito.threadId).toBe('t-rossi')
    expect(connettore.inviate[0]?.threadId).toBe('t-rossi')
  })

  it('crea bozze con identificativo crescente', async () => {
    const connettore = new MockConnector()
    const prima = await connettore.createDraft({ to: [], subject: '', body: '', attachments: [] })
    const seconda = await connettore.createDraft({ to: [], subject: '', body: '', attachments: [] })
    expect(prima.providerDraftId).not.toBe(seconda.providerDraftId)
  })
})

describe('classificazione dei messaggi', () => {
  it('scarta un mittente automatico senza chiamare il modello', async () => {
    const chiedi = vi.fn()
    const esito = await classificaMessaggio(
      { from: { email: 'noreply@fattureincloud.it' }, subject: 'Fattura', bodyText: 'Testo lungo qualsiasi' },
      chiedi,
    )
    expect(esito.richiesta).toBe(false)
    expect(esito.filtroLocale).toBe(true)
    expect(chiedi).not.toHaveBeenCalled()
  })

  it('scarta una newsletter dall’oggetto', async () => {
    const chiedi = vi.fn()
    const esito = await classificaMessaggio(
      { from: { email: 'info@edilportale.it' }, subject: 'Newsletter di dicembre', bodyText: 'Testo lungo qualsiasi' },
      chiedi,
    )
    expect(esito.richiesta).toBe(false)
    expect(chiedi).not.toHaveBeenCalled()
  })

  it('chiede al modello quando il dubbio resta', async () => {
    const chiedi = vi.fn(async () => ({
      ok: true as const,
      testo: JSON.stringify({ richiesta: true, motivo: 'chiede un preventivo', confidenza: 0.93 }),
    }))

    const esito = await classificaMessaggio(
      {
        from: { email: 'ufficio@rossicostruzioni.it', name: 'Rossi' },
        subject: 'Preventivo finestre',
        bodyText: 'Buongiorno, ci servono 12 m² di finestre PVC bianche per una villetta a Vercelli.',
      },
      chiedi,
    )

    expect(chiedi).toHaveBeenCalledTimes(1)
    expect(esito.richiesta).toBe(true)
    expect(esito.confidenza).toBeGreaterThan(0.9)
    expect(esito.filtroLocale).toBe(false)
  })

  it('in caso di errore del modello non inventa una richiesta', async () => {
    const chiedi = vi.fn(async () => ({ ok: false as const, errore: 'Credito OpenRouter esaurito' }))
    const esito = await classificaMessaggio(
      {
        from: { email: 'cliente@example.it' },
        subject: 'Informazioni',
        bodyText: 'Vorrei sapere se avete disponibilità di finestre bianche per il mio appartamento.',
      },
      chiedi,
    )
    expect(esito.richiesta).toBe(false)
    expect(esito.confidenza).toBe(0)
  })
})

describe('decisione sul thread', () => {
  it('ignora i messaggi nostri', () => {
    const azione = decidiAzioneThread({ quoteId: 'q1', followupPendenti: 2, stage: 'quote_sent' }, 'outbound')
    expect(azione.tipo).toBe('ignora')
  })

  it('ignora i thread senza preventivo inviato', () => {
    const azione = decidiAzioneThread({ quoteId: null, followupPendenti: 0, stage: 'new' }, 'inbound')
    expect(azione.tipo).toBe('ignora')
  })

  it('alla risposta del cliente annulla i follow-up e porta in negoziazione', () => {
    const azione = decidiAzioneThread({ quoteId: 'q1', followupPendenti: 2, stage: 'quote_sent' }, 'inbound')
    expect(azione.tipo).toBe('risposta_cliente')
    if (azione.tipo !== 'risposta_cliente') return
    expect(azione.annullaFollowup).toBe(true)
    expect(azione.spostaInNegoziazione).toBe(true)
    expect(azione.notifica).toContain('follow-up annullati')
  })

  it('se è già in negoziazione non lo sposta di nuovo', () => {
    const azione = decidiAzioneThread({ quoteId: 'q1', followupPendenti: 0, stage: 'negotiation' }, 'inbound')
    if (azione.tipo !== 'risposta_cliente') return
    expect(azione.spostaInNegoziazione).toBe(false)
  })
})
