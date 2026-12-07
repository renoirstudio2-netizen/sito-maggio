import { describe, expect, it } from 'vitest'

import {
  daQuanto,
  formattaData,
  formattaEuro,
  formattaEuroCompatto,
  formattaPuntiBase,
  formattaPercentuale,
  formattaQuantita,
  giorniDa,
} from '@/lib/format'
import { cn } from '@/lib/utils'

describe('formattaEuro', () => {
  it('formatta i centesimi in euro italiani', () => {
    expect(formattaEuro(2088000).replace(/\u00a0/g, ' ')).toBe('20.880,00 €')
    expect(formattaEuro(5).replace(/\u00a0/g, ' ')).toBe('0,05 €')
    expect(formattaEuro(0).replace(/\u00a0/g, ' ')).toBe('0,00 €')
    expect(formattaEuro(-1500).replace(/\u00a0/g, ' ')).toBe('-15,00 €')
  })

  it('rifiuta importi non interi o non validi', () => {
    expect(() => formattaEuro(12.5)).toThrow(/centesimi interi/)
    expect(() => formattaEuro(Number.NaN)).toThrow(/Importo non valido/)
  })

  it('ha una versione compatta per le card', () => {
    expect(formattaEuroCompatto(1845000).replace(/\u00a0/g, ' ')).toBe('18.450 €')
  })
})

describe('percentuali e punti base', () => {
  it('converte i punti base in percentuale', () => {
    expect(formattaPuntiBase(1240).replace(/\u00a0/g, ' ')).toBe('12,40%')
    expect(formattaPuntiBase(0).replace(/\u00a0/g, ' ')).toBe('0,00%')
  })

  it('formatta le frazioni', () => {
    expect(formattaPercentuale(0.9166).replace(/\u00a0/g, ' ')).toBe('91,7%')
  })
})

describe('quantità e date', () => {
  it('mostra la quantità con unità di misura', () => {
    expect(formattaQuantita(12.5, 'm²')).toBe('12,5 m²')
    expect(formattaQuantita(3)).toBe('3')
  })

  it('formatta le date in italiano', () => {
    expect(formattaData('2026-12-07T09:00:00Z')).toMatch(/07 dic 2026/)
  })

  it('calcola i giorni trascorsi', () => {
    const adesso = new Date('2026-12-07T12:00:00Z')
    expect(giorniDa('2026-12-07T08:00:00Z', adesso)).toBe(0)
    expect(giorniDa('2026-12-04T08:00:00Z', adesso)).toBe(3)
    expect(daQuanto('2026-12-04T08:00:00Z', adesso)).toBe('3 giorni fa')
    expect(daQuanto('2026-12-06T08:00:00Z', adesso)).toBe('ieri')
  })
})

describe('cn', () => {
  it('unisce le classi e risolve i conflitti Tailwind', () => {
    expect(cn('px-2', 'px-5')).toBe('px-5')
    expect(cn('text-ink', false && 'hidden', 'text-meta')).toBe('text-meta')
  })
})
