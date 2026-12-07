import { describe, expect, it } from 'vitest'

import {
  calcolaSpedizione,
  margineMinimoBps,
  scegliVocePrezzo,
  scontoClienteBps,
  scontoVolumeBps,
  supplementoBps,
  type Regola,
  type VocePrezzo,
} from '@/lib/pricing/engine'

const OGGI = new Date('2026-12-07T10:00:00Z')

function voce(parziale: Partial<VocePrezzo> & { id: string }): VocePrezzo {
  return {
    productId: 'A',
    unitPriceCents: 10000,
    minQty: 1,
    validFrom: null,
    validTo: null,
    ...parziale,
  }
}

function regola(parziale: Partial<Regola> & { id: string; type: Regola['type'] }): Regola {
  return { params: {}, priority: 10, active: true, ...parziale }
}

describe('scegliVocePrezzo', () => {
  it('prende la soglia più alta applicabile alla quantità', () => {
    const listino = [
      voce({ id: 'base', minQty: 1, unitPriceCents: 24900 }),
      voce({ id: 'dieci', minQty: 10, unitPriceCents: 23100 }),
    ]
    expect(scegliVocePrezzo(listino, 'A', 12, OGGI)?.id).toBe('dieci')
  })

  it('sotto la soglia usa il prezzo base', () => {
    const listino = [voce({ id: 'base', minQty: 1 }), voce({ id: 'dieci', minQty: 10 })]
    expect(scegliVocePrezzo(listino, 'A', 3, OGGI)?.id).toBe('base')
  })

  it('alla soglia esatta applica lo scaglione', () => {
    const listino = [voce({ id: 'base' }), voce({ id: 'dieci', minQty: 10 })]
    expect(scegliVocePrezzo(listino, 'A', 10, OGGI)?.id).toBe('dieci')
  })

  it('scarta le voci scadute', () => {
    expect(scegliVocePrezzo([voce({ id: 'v', validTo: '2026-01-01' })], 'A', 1, OGGI)).toBeNull()
  })

  it('scarta le voci non ancora valide', () => {
    expect(scegliVocePrezzo([voce({ id: 'f', validFrom: '2027-01-01' })], 'A', 1, OGGI)).toBeNull()
  })

  it('restituisce null se il prodotto non ha prezzi', () => {
    expect(scegliVocePrezzo([voce({ id: 'x', productId: 'B' })], 'A', 1, OGGI)).toBeNull()
  })

  it('con quantità zero non trova nulla', () => {
    expect(scegliVocePrezzo([voce({ id: 'base', minQty: 1 })], 'A', 0, OGGI)).toBeNull()
  })
})

describe('scontoClienteBps', () => {
  it('usa lo sconto scritto sul cliente', () => {
    expect(scontoClienteBps([], { id: 'c1', scontoBps: 500 })).toEqual({ bps: 500, regolaId: null })
  })

  it('usa lo sconto specifico per cliente dalla regola', () => {
    const regole = [
      regola({
        id: 'r1',
        type: 'customer_discount',
        params: { default_bps: 200, by_customer: { c9: 800 } },
      }),
    ]
    expect(scontoClienteBps(regole, { id: 'c9' })).toEqual({ bps: 800, regolaId: 'r1' })
  })

  it('ricade sul predefinito della regola', () => {
    const regole = [regola({ id: 'r1', type: 'customer_discount', params: { default_bps: 250 } })]
    expect(scontoClienteBps(regole, { id: 'altro' })).toEqual({ bps: 250, regolaId: 'r1' })
  })

  it('senza cliente non sconta nulla', () => {
    const regole = [regola({ id: 'r1', type: 'customer_discount', params: { default_bps: 250 } })]
    expect(scontoClienteBps(regole, undefined)).toEqual({ bps: 0, regolaId: null })
  })
})

describe('scontoVolumeBps', () => {
  const regole = [
    regola({
      id: 'v1',
      type: 'volume_tier',
      params: {
        tiers: [
          { min_qty: 10, discount_bps: 700 },
          { min_qty: 25, discount_bps: 1200 },
        ],
      },
    }),
  ]

  it('sotto il primo scaglione non sconta', () => {
    expect(scontoVolumeBps(regole, 5)).toEqual({ bps: 0, regolaId: null })
  })

  it('applica lo scaglione raggiunto', () => {
    expect(scontoVolumeBps(regole, 10)).toEqual({ bps: 700, regolaId: 'v1' })
  })

  it('applica lo scaglione più alto', () => {
    expect(scontoVolumeBps(regole, 40)).toEqual({ bps: 1200, regolaId: 'v1' })
  })

  it('tollera scaglioni malformati', () => {
    const storte = [regola({ id: 'v2', type: 'volume_tier', params: { tiers: 'boh' } })]
    expect(scontoVolumeBps(storte, 30)).toEqual({ bps: 0, regolaId: null })
  })

  it('senza regola non sconta', () => {
    expect(scontoVolumeBps([], 100)).toEqual({ bps: 0, regolaId: null })
  })
})

describe('supplementi, spedizione e margine minimo', () => {
  it('legge i punti base del supplemento', () => {
    const regole = [regola({ id: 's1', type: 'surcharge', params: { bps: 250 } })]
    expect(supplementoBps(regole)).toEqual({ bps: 250, regolaId: 's1' })
  })

  it('senza supplemento restituisce zero', () => {
    expect(supplementoBps([])).toEqual({ bps: 0, regolaId: null })
  })

  it('addebita la spedizione sotto la soglia', () => {
    const regole = [
      regola({ id: 'sp', type: 'shipping', params: { base_cents: 9000, free_over_cents: 500000 } }),
    ]
    expect(calcolaSpedizione(regole, 20000)).toEqual({ cents: 9000, regolaId: 'sp' })
  })

  it('azzera la spedizione sopra la soglia', () => {
    const regole = [
      regola({ id: 'sp', type: 'shipping', params: { base_cents: 9000, free_over_cents: 500000 } }),
    ]
    expect(calcolaSpedizione(regole, 500000)).toEqual({ cents: 0, regolaId: 'sp' })
  })

  it('non addebita spedizione su un carrello vuoto', () => {
    const regole = [regola({ id: 'sp', type: 'shipping', params: { base_cents: 9000 } })]
    expect(calcolaSpedizione(regole, 0).cents).toBe(0)
  })

  it('senza regola di spedizione non addebita nulla', () => {
    expect(calcolaSpedizione([], 1000)).toEqual({ cents: 0, regolaId: null })
  })

  it('legge il margine minimo', () => {
    const regole = [regola({ id: 'm', type: 'margin_floor', params: { min_bps: 1500 } })]
    expect(margineMinimoBps(regole)).toBe(1500)
  })

  it('senza regola il margine minimo è zero', () => {
    expect(margineMinimoBps([])).toBe(0)
  })
})
