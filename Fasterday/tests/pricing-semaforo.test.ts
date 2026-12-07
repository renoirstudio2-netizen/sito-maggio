import { describe, expect, it } from 'vitest'

import { calcolaPreventivo } from '@/lib/pricing/engine'

import { ingresso, riga } from './fixtures/pricing'

describe('calcolaPreventivo — casi rossi', () => {
  it('blocca un articolo non riconosciuto', () => {
    const esito = calcolaPreventivo(ingresso({ righe: [riga({ productId: null })] }))
    expect(esito.trafficLight).toBe('red')
    expect(esito.motivi.join(' ')).toContain('non è in catalogo')
  })

  it('blocca un articolo senza prezzo a listino', () => {
    const esito = calcolaPreventivo(ingresso({ righe: [riga({ productId: 'Z' })] }))
    expect(esito.trafficLight).toBe('red')
    expect(esito.motivi.join(' ')).toContain('non ha un prezzo a listino')
  })

  it('blocca quando il margine è sotto la soglia', () => {
    const esito = calcolaPreventivo(ingresso({ costi: { A: 9000 } }))
    expect(esito.righe[0]?.margineBps).toBe(1000)
    expect(esito.trafficLight).toBe('red')
    expect(esito.motivi.join(' ')).toContain('sotto il margine minimo')
  })

  it('blocca una quantità mancante', () => {
    const esito = calcolaPreventivo(ingresso({ righe: [riga({ qty: 0 })] }))
    expect(esito.trafficLight).toBe('red')
    expect(esito.motivi.join(' ')).toContain('senza quantità')
  })

  it('blocca una richiesta senza righe', () => {
    const esito = calcolaPreventivo(ingresso({ righe: [] }))
    expect(esito.trafficLight).toBe('red')
    expect(esito.motivi).toContain('nessun articolo nella richiesta')
    expect(esito.totalCents).toBe(0)
  })

  it('blocca un totale a zero', () => {
    const esito = calcolaPreventivo(ingresso({ righe: [riga({ productId: 'Z', qty: 1 })] }))
    expect(esito.subtotalCents).toBe(0)
    expect(esito.trafficLight).toBe('red')
  })
})

describe('calcolaPreventivo — casi gialli', () => {
  it('chiede conferma quando l’abbinamento è incerto', () => {
    const esito = calcolaPreventivo(ingresso({ righe: [riga({ confidence: 0.6 })] }))
    expect(esito.trafficLight).toBe('yellow')
    expect(esito.domandaSuggerita).toContain('codice articolo')
  })

  it('chiede conferma quando la quantità è dedotta', () => {
    const esito = calcolaPreventivo(ingresso({ righe: [riga({ qtyEsplicita: false })] }))
    expect(esito.trafficLight).toBe('yellow')
    expect(esito.domandaSuggerita).toContain('confermare la quantità')
  })

  it('segnala i costi mancanti senza bloccare il preventivo', () => {
    const esito = calcolaPreventivo(ingresso({ costi: {} }))
    expect(esito.margineBps).toBeNull()
    expect(esito.trafficLight).toBe('yellow')
    expect(esito.motivi.join(' ')).toContain('mancano i costi')
  })

  it('cumula più domande in un solo messaggio', () => {
    const esito = calcolaPreventivo(
      ingresso({
        righe: [
          riga({ confidence: 0.5 }),
          riga({ productId: 'B', description: 'Portafinestra', qtyEsplicita: false }),
        ],
      }),
    )
    expect((esito.domandaSuggerita ?? '').split('·').length).toBeGreaterThan(2)
  })
})

describe('calcolaPreventivo — prezzi forzati e fonti', () => {
  it('il prezzo bloccato vince sul listino', () => {
    const esito = calcolaPreventivo(
      ingresso({ righe: [riga({ productId: 'Z', prezzoBloccatoCents: 12345 })] }),
    )
    expect(esito.righe[0]?.unitPriceCents).toBe(12345)
    expect(esito.righe[0]?.source.priceEntryId).toBeNull()
  })

  it('registra le regole applicate nella fonte', () => {
    const esito = calcolaPreventivo(ingresso({ righe: [riga({ qty: 10 })], cliente: { id: 'c1' } }))
    expect(esito.righe[0]?.source.ruleIds).toContain('volume')
    expect(esito.righe[0]?.source.ruleIds).toContain('sconto')
  })

  it('non produce mai un prezzo senza fonte', () => {
    const esito = calcolaPreventivo(ingresso({ righe: [riga({ productId: 'Z' })] }))
    expect(esito.righe[0]?.unitPriceCents).toBe(0)
    expect(esito.righe[0]?.source.priceEntryId).toBeNull()
    expect(esito.trafficLight).toBe('red')
  })

  it('ignora le regole disattivate', () => {
    const esito = calcolaPreventivo(
      ingresso({
        regole: [
          {
            id: 'margine',
            type: 'margin_floor',
            params: { min_bps: 9000 },
            priority: 1,
            active: false,
          },
        ],
      }),
    )
    expect(esito.margineMinimoBps).toBe(0)
    expect(esito.trafficLight).toBe('green')
  })
})
