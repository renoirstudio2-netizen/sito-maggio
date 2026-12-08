import { describe, expect, it } from 'vitest'

import { fasePerIntento, type Intento } from '@/lib/pipeline/classifica-risposta'

/**
 * P20 · Le regole di movimento devono essere prevedibili senza chiamare l'AI.
 * «Accetta» fa vincere, «rifiuta» fa perdere, il resto va in negoziazione,
 * e il fuori tema non muove niente.
 */
describe('fase per intento', () => {
  const attese: Array<[Intento, string | null]> = [
    ['accetta', 'won'],
    ['rifiuta', 'lost'],
    ['chiede_modifiche', 'negotiation'],
    ['chiede_sconto', 'negotiation'],
    ['chiede_informazioni', 'negotiation'],
    ['fuori_tema', null],
  ]

  for (const [intento, fase] of attese) {
    it(`${intento} → ${fase ?? 'nessun movimento'}`, () => {
      expect(fasePerIntento(intento)).toBe(fase)
    })
  }

  it('il fuori tema non sposta mai una trattativa', () => {
    expect(fasePerIntento('fuori_tema')).toBeNull()
  })
})
