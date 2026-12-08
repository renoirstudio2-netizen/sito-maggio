import { chiediJson } from '@/lib/ai/openrouter'

export type Intento =
  | 'accetta'
  | 'chiede_modifiche'
  | 'chiede_sconto'
  | 'chiede_informazioni'
  | 'rifiuta'
  | 'fuori_tema'

export type ClassificazioneRisposta = {
  intento: Intento
  confidenza: number
  frase: string
}

const INTENTI: Intento[] = [
  'accetta',
  'chiede_modifiche',
  'chiede_sconto',
  'chiede_informazioni',
  'rifiuta',
  'fuori_tema',
]

/**
 * P20 · Che cosa ha detto il cliente.
 *
 * Serve a muovere la trattativa: «va bene ma…» non è un'accettazione, e
 * «ci sentiamo» non è un rifiuto. Sotto la soglia non si sposta niente.
 */
export async function classificaRisposta(testo: string): Promise<ClassificazioneRisposta> {
  const pulito = testo.trim().slice(0, 3000)
  if (pulito.length < 10) {
    return { intento: 'fuori_tema', confidenza: 0, frase: 'Risposta troppo corta.' }
  }

  const risposta = await chiediJson({
    sistema:
      'Classifichi la risposta di un cliente a un preventivo. Scegli UN intento tra: ' +
      INTENTI.join(', ') +
      '. Attenzione: «va bene ma…» è chiede_modifiche, «ci sentiamo» è chiede_informazioni, ' +
      'un sì chiaro è accetta. Rispondi SOLO con JSON: ' +
      '{"intento": string, "confidenza": number tra 0 e 1, "frase": string (citazione breve che motiva)}.',
    utente: pulito,
    compito: 'classify',
    maxTokens: 1200,
  })

  if (!risposta.ok) return { intento: 'fuori_tema', confidenza: 0, frase: risposta.errore }

  try {
    const letto = JSON.parse(risposta.testo) as {
      intento?: string
      confidenza?: number
      frase?: string
    }
    const intento = INTENTI.includes(letto.intento as Intento)
      ? (letto.intento as Intento)
      : 'fuori_tema'
    const confidenza = Math.min(1, Math.max(0, Number(letto.confidenza ?? 0)))

    return {
      intento,
      confidenza: Number.isFinite(confidenza) ? confidenza : 0,
      frase: typeof letto.frase === 'string' ? letto.frase.slice(0, 200) : '',
    }
  } catch {
    return { intento: 'fuori_tema', confidenza: 0, frase: 'Risposta non interpretabile.' }
  }
}

/** Fase verso cui tende ogni intento, secondo le regole del piano. */
export function fasePerIntento(intento: Intento): 'negotiation' | 'won' | 'lost' | null {
  if (intento === 'accetta') return 'won'
  if (intento === 'rifiuta') return 'lost'
  if (
    intento === 'chiede_modifiche' ||
    intento === 'chiede_sconto' ||
    intento === 'chiede_informazioni'
  ) {
    return 'negotiation'
  }
  return null
}
