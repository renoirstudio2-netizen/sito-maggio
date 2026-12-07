import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { abbinaArticoli, normalizza, punteggio } from '@/lib/ai/abbinamento'
import { estraiRichiesta } from '@/lib/ai/extract'

const PRODOTTI = [
  { id: 'p1', sku: 'FIN-70-BIA', nome: 'Finestra PVC 70 mm bianca' },
  { id: 'p2', sku: 'PFIN-70-ANT', nome: 'Portafinestra PVC 70 mm antracite' },
  { id: 'p3', sku: 'ZAN-PLIS', nome: 'Zanzariera plissettata' },
]

const ESTRAZIONE_VALIDA = JSON.stringify({
  is_quote_request: true,
  language: 'it',
  customer: { name: 'Rossi Costruzioni', vat: null, contact: null },
  items: [
    {
      description: 'Finestra PVC 70 mm bianca',
      quantity: 12,
      uom: 'm²',
      dimensions: null,
      material: 'PVC',
      notes: null,
      requested_delivery: null,
    },
  ],
  global: { deadline: null, budget: null, delivery_place: 'Via Roma 4' },
  missing_fields: ['customer.vat'],
})

function rispostaFinta(contenuto: string, stato = 200) {
  return {
    ok: stato < 400,
    status: stato,
    json: async () => ({ choices: [{ message: { content: contenuto } }] }),
  } as unknown as Response
}

beforeEach(() => {
  vi.stubEnv('OPENROUTER_API_KEY', 'chiave-di-prova')
  vi.stubEnv('OPENROUTER_MODEL', 'nvidia/nemotron-3.5-lightning:free')
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('normalizza e punteggio', () => {
  it('toglie accenti, maiuscole e punteggiatura', () => {
    expect(normalizza('Finèstra  PVC-70!')).toBe('finestra pvc 70')
  })

  it('riconosce il codice articolo dentro il testo', () => {
    expect(punteggio('vorrei la FIN-70-BIA bianca', PRODOTTI[0]!)).toBe(0.99)
  })

  it('misura la sovrapposizione delle parole', () => {
    const valore = punteggio('finestra pvc bianca 70', PRODOTTI[0]!)
    expect(valore).toBeGreaterThan(0.5)
    expect(valore).toBeLessThanOrEqual(0.95)
  })

  it('dà zero quando non c’entra nulla', () => {
    expect(punteggio('piastrelle per bagno', PRODOTTI[0]!)).toBe(0)
  })
})

describe('abbinaArticoli', () => {
  it('aggancia il prodotto giusto con confidenza alta', () => {
    const [esito] = abbinaArticoli(['Finestra PVC 70 mm bianca'], PRODOTTI)
    expect(esito?.productId).toBe('p1')
    expect(esito?.confidenza).toBeGreaterThanOrEqual(0.9)
  })

  it('lascia vuoto quando è troppo incerto', () => {
    const [esito] = abbinaArticoli(['cose varie per il cantiere'], PRODOTTI)
    expect(esito?.productId).toBeNull()
    expect(esito?.confidenza).toBeLessThan(0.5)
  })

  it('propone le alternative in ordine di confidenza', () => {
    const [esito] = abbinaArticoli(['portafinestra pvc antracite'], PRODOTTI)
    expect(esito?.productId).toBe('p2')
    expect(esito?.alternative.every((voce) => voce.confidenza > 0)).toBe(true)
  })
})

describe('estraiRichiesta', () => {
  it('legge una risposta valida e la abbina al catalogo', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => rispostaFinta(ESTRAZIONE_VALIDA)))

    const esito = await estraiRichiesta({
      testo: 'Buongiorno, mi servono 12 m² di finestre PIN-70 bianche per Via Roma 4. Rossi Costruzioni.',
      prodotti: PRODOTTI,
    })

    expect(esito.ok).toBe(true)
    if (!esito.ok) return
    expect(esito.esito.estrazione.customer.name).toBe('Rossi Costruzioni')
    expect(esito.esito.righe[0]?.quantity).toBe(12)
    expect(esito.esito.righe[0]?.abbinamento.productId).toBe('p1')
    expect(esito.esito.modello).toBe('nvidia/nemotron-3.5-lightning:free')
  })

  it('preserva i campi mancanti dichiarati dal modello', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => rispostaFinta(ESTRAZIONE_VALIDA)))

    const esito = await estraiRichiesta({ testo: 'Richiesta di prova per il cantiere', prodotti: PRODOTTI })

    expect(esito.ok).toBe(true)
    if (!esito.ok) return
    expect(esito.esito.estrazione.missing_fields).toContain('customer.vat')
  })

  it('riprova una volta se il modello sbaglia lo schema', async () => {
    const chiamate: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, opzioni: { body: string }) => {
        chiamate.push(opzioni.body)
        return chiamate.length === 1
          ? rispostaFinta(JSON.stringify({ items: 'boh' }))
          : rispostaFinta(ESTRAZIONE_VALIDA)
      }),
    )

    const esito = await estraiRichiesta({ testo: 'Mi servono 4 finestre bianche', prodotti: PRODOTTI })

    expect(esito.ok).toBe(true)
    expect(chiamate).toHaveLength(2)
    expect(chiamate[1]).toContain('non rispettava lo schema')
  })

  it('si ferma dopo due tentativi sbagliati', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => rispostaFinta('{"items": "boh"}')))

    const esito = await estraiRichiesta({ testo: 'Mi servono 4 finestre bianche', prodotti: PRODOTTI })

    expect(esito.ok).toBe(false)
    if (esito.ok) return
    expect(esito.errore).toContain('non ha rispettato lo schema')
  })

  it('traduce il 402 in un messaggio comprensibile', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => rispostaFinta('', 402)))

    const esito = await estraiRichiesta({ testo: 'Mi servono 4 finestre bianche', prodotti: PRODOTTI })

    expect(esito.ok).toBe(false)
    if (esito.ok) return
    expect(esito.errore).toContain('Credito OpenRouter esaurito')
  })

  it('rifiuta un messaggio troppo corto senza chiamare il modello', async () => {
    const finta = vi.fn()
    vi.stubGlobal('fetch', finta)

    const esito = await estraiRichiesta({ testo: 'ciao', prodotti: PRODOTTI })

    expect(esito.ok).toBe(false)
    expect(finta).not.toHaveBeenCalled()
  })

  it('senza chiave non prova nemmeno', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', '')
    const finta = vi.fn()
    vi.stubGlobal('fetch', finta)

    const esito = await estraiRichiesta({ testo: 'Mi servono 4 finestre bianche', prodotti: PRODOTTI })

    expect(esito.ok).toBe(false)
    expect(finta).not.toHaveBeenCalled()
  })
})
