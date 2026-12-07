import { abbinaArticoli, type Abbinamento, type ProdottoCatalogo } from './abbinamento'
import { chiediJson, modelloInUso } from './openrouter'
import { SISTEMA_ESTRAZIONE, promptUtente, schemaEstrazione, type Estrazione } from './schema'

export type RigaEstratta = {
  description: string
  quantity: number | null
  uom: string | null
  abbinamento: Abbinamento
}

export type EsitoEstrazione = {
  estrazione: Estrazione
  righe: RigaEstratta[]
  modello: string
}

export type RisultatoEstrazione =
  | { ok: true; esito: EsitoEstrazione }
  | { ok: false; errore: string }

/**
 * Legge una richiesta e restituisce dati strutturati + abbinamento al catalogo.
 * Un solo ritentativo, con l'errore di validazione nel prompt: se sbaglia due
 * volte preferiamo un errore esplicito a un preventivo inventato.
 */
export async function estraiRichiesta(dati: {
  testo: string
  prodotti: ProdottoCatalogo[]
}): Promise<RisultatoEstrazione> {
  const testo = dati.testo.trim()
  if (testo.length < 10) return { ok: false, errore: 'Messaggio troppo corto per essere letto.' }

  let errorePrecedente: string | undefined

  for (let tentativo = 0; tentativo < 2; tentativo += 1) {
    const risposta = await chiediJson({
      sistema: SISTEMA_ESTRAZIONE,
      utente: promptUtente(testo, errorePrecedente),
      compito: 'extract',
    })

    if (!risposta.ok) return { ok: false, errore: risposta.errore }

    let grezzo: unknown
    try {
      grezzo = JSON.parse(risposta.testo)
    } catch {
      errorePrecedente = 'il testo non era JSON'
      continue
    }

    const validato = schemaEstrazione.safeParse(grezzo)

    if (!validato.success) {
      errorePrecedente = validato.error.issues
        .slice(0, 3)
        .map((problema) => `${problema.path.join('.') || 'radice'}: ${problema.message}`)
        .join('; ')
      continue
    }

    const estrazione = validato.data
    const abbinamenti = abbinaArticoli(
      estrazione.items.map((riga) => riga.description),
      dati.prodotti,
    )

    return {
      ok: true,
      esito: {
        estrazione,
        righe: estrazione.items.map((riga, indice) => ({
          description: riga.description,
          quantity: riga.quantity,
          uom: riga.uom,
          abbinamento: abbinamenti[indice] ?? {
            productId: null,
            sku: null,
            nome: null,
            confidenza: 0,
            alternative: [],
          },
        })),
        modello: modelloInUso(),
      },
    }
  }

  return {
    ok: false,
    errore: `Il modello non ha rispettato lo schema (${errorePrecedente ?? 'motivo ignoto'}).`,
  }
}
