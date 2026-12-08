import { normalizza } from '@/lib/ai/abbinamento'
import { chiediJson } from '@/lib/ai/openrouter'

export type CampiMappatura = 'sku' | 'nome' | 'prezzo' | 'quantita' | 'costo' | 'ignora'

export type Mappatura = Record<string, CampiMappatura>

export type Proposta = {
  mappatura: Mappatura
  confidenza: number
  intestazioni: string[]
  righe: string[][]
}

const CAMPI: CampiMappatura[] = ['sku', 'nome', 'prezzo', 'quantita', 'costo', 'ignora']

/**
 * P21 · Mappatura del listino.
 * L'AI propone a quale campo corrisponde ogni colonna; se non risponde, si
 * prova con i nomi delle intestazioni. La conferma resta sempre all'utente.
 */
export async function proponiMappatura(righe: string[][]): Promise<Proposta> {
  const intestazioni = (righe[0] ?? []).map((voce) => String(voce ?? '').trim())
  const corpo = righe.slice(1, 11)

  const risposta = await chiediJson({
    sistema:
      'Sei un mappatore di listini. Ricevi le intestazioni di un file e proponi a quale campo di ' +
      'Fasterday corrisponde ogni colonna. Campi possibili: sku, nome, prezzo, quantita, costo, ignora. ' +
      'Rispondi SOLO con JSON: {"mappatura": {"<intestazione>": "<campo>"}, "confidenza": number 0..1}.',
    utente: JSON.stringify({ intestazioni, esempio: corpo }),
    compito: 'classify',
    maxTokens: 1500,
  })

  if (!risposta.ok) {
    return { mappatura: mappaturaEURistica(intestazioni), confidenza: 0.3, intestazioni, righe: corpo }
  }

  try {
    const letto = JSON.parse(risposta.testo) as {
      mappatura?: Record<string, string>
      confidenza?: number
    }
    const mappatura: Mappatura = {}

    for (const intestazione of intestazioni) {
      const campo = letto.mappatura?.[intestazione]
      mappatura[intestazione] = CAMPI.includes(campo as CampiMappatura)
        ? (campo as CampiMappatura)
        : 'ignora'
    }

    return {
      mappatura,
      confidenza: Number(letto.confidenza ?? 0.5),
      intestazioni,
      righe: corpo,
    }
  } catch {
    return { mappatura: mappaturaEURistica(intestazioni), confidenza: 0.3, intestazioni, righe: corpo }
  }
}

/** Se l'AI non risponde, si guardano i nomi delle colonne. */
export function mappaturaEURistica(intestazioni: string[]): Mappatura {
  const mappatura: Mappatura = {}

  for (const intestazione of intestazioni) {
    const chiave = normalizza(intestazione)
    if (/sku|codice|code|articolo/.test(chiave)) mappatura[intestazione] = 'sku'
    else if (/prezzo|price|listino|euro/.test(chiave)) mappatura[intestazione] = 'prezzo'
    else if (/qta|quantita|qty|min|scaglion/.test(chiave)) mappatura[intestazione] = 'quantita'
    else if (/costo|cost/.test(chiave)) mappatura[intestazione] = 'costo'
    else if (/nome|descrizion|prodotto/.test(chiave)) mappatura[intestazione] = 'nome'
    else mappatura[intestazione] = 'ignora'
  }

  return mappatura
}
