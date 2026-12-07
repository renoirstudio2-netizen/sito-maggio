import { describe, expect, it } from 'vitest'

import { calcolaPreventivo } from '@/lib/pricing/engine'

import { ingresso, riga } from './fixtures/pricing'

describe('calcolaPreventivo — casi verdi', () => {
  it('calcola riga, spedizione, IVA e totale', () => {
    const esito = calcolaPreventivo(ingresso())
    expect(esito.righe[0]?.unitPriceCents).toBe(10000)
    expect(esito.righe[0]?.lineTotalCents).toBe(20000)
    expect(esito.subtotalCents).toBe(20000)
    expect(esito.shippingCents).toBe(9000)
    expect(esito.vatCents).toBe(6380)
    expect(esito.totalCents).toBe(35380)
  })

  it('dà semaforo verde quando tutto torna', () => {
    const esito = calcolaPreventivo(ingresso())
    expect(esito.trafficLight).toBe('green')
    expect(esito.motivi).toEqual([])
    expect(esito.domandaSuggerita).toBeNull()
  })

  it('cita sempre la voce di listino usata', () => {
    expect(calcolaPreventivo(ingresso()).righe[0]?.source.priceEntryId).toBe('p1')
  })

  it('applica lo scaglione di quantità', () => {
    const esito = calcolaPreventivo(ingresso({ righe: [riga({ qty: 10 })] }))
    expect(esito.righe[0]?.unitPriceCents).toBe(8370)
    expect(esito.righe[0]?.lineTotalCents).toBe(83700)
    expect(esito.righe[0]?.source.priceEntryId).toBe('p1-10')
  })

  it('somma sconto cliente e sconto quantità', () => {
    const esito = calcolaPreventivo(
      ingresso({ righe: [riga({ qty: 10 })], cliente: { id: 'c1', scontoBps: 500 } }),
    )
    expect(esito.righe[0]?.scontoBps).toBe(1200)
    expect(esito.righe[0]?.unitPriceCents).toBe(7920)
  })

  it('arrotonda al centesimo per riga', () => {
    const esito = calcolaPreventivo(
      ingresso({
        righe: [riga({ productId: 'C', description: 'Vetrocamera', qty: 3 })],
        cliente: { id: 'c2', scontoBps: 333 },
      }),
    )
    expect(esito.righe[0]?.unitPriceCents).toBe(3222)
    expect(esito.righe[0]?.lineTotalCents).toBe(9666)
  })

  it('gestisce quantità frazionarie sui metri quadri', () => {
    expect(calcolaPreventivo(ingresso({ righe: [riga({ qty: 12.5 })] })).righe[0]?.lineTotalCents).toBe(
      104625,
    )
  })

  it('azzera la spedizione sopra la soglia', () => {
    const esito = calcolaPreventivo(ingresso({ righe: [riga({ qty: 60 })] }))
    expect(esito.subtotalCents).toBe(502200)
    expect(esito.shippingCents).toBe(0)
  })

  it('rispetta un IVA diversa da quella predefinita', () => {
    const esito = calcolaPreventivo(ingresso({ ivaBps: 1000 }))
    expect(esito.vatCents).toBe(2900)
    expect(esito.totalCents).toBe(31900)
  })

  it('applica i supplementi', () => {
    const esito = calcolaPreventivo(
      ingresso({
        regole: [
          { id: 'supp', type: 'surcharge', params: { bps: 250 }, priority: 50 },
          { id: 'margine', type: 'margin_floor', params: { min_bps: 1000 }, priority: 10 },
        ],
      }),
    )
    expect(esito.righe[0]?.unitPriceCents).toBe(10250)
  })

  it('senza regola di margine non blocca nulla', () => {
    const esito = calcolaPreventivo(ingresso({ regole: [], costi: { A: 9900 } }))
    expect(esito.margineMinimoBps).toBe(0)
    expect(esito.trafficLight).toBe('green')
  })
})
