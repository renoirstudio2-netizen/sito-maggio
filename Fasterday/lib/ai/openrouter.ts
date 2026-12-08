/**
 * Client OpenRouter per l'estrazione strutturata.
 *
 * Modello predefinito: `nvidia/nemotron-3.5-lightning:free` (Nemotron 3.5,
 * variante gratuita: costo 0, verificato). Si cambia con OPENROUTER_MODEL.
 *
 * Attenzione: Nemotron è un modello di ragionamento e consuma molti token in
 * pensiero prima di rispondere. Per questo il tetto è alto: se lo si stringe,
 * il JSON arriva troncato.
 *
 * Regola del prodotto: l'LLM legge e propone, non calcola prezzi.
 */

const ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions'

/**
 * Un modello per compito (P16).
 *
 * Il modello piccolo e gratuito va bene per dire «è una richiesta di preventivo
 * o una newsletter?», dove basta un sì/no. Per scrivere testi e per l'agente
 * serve un modello forte: lì la differenza si sente tutta.
 */
export type Compito = 'agent' | 'extract' | 'classify' | 'write'

const PREDEFINITI: Record<Compito, string> = {
  // 550B: ragiona e parla italiano molto meglio del "lightning".
  agent: 'nvidia/nemotron-3-ultra-550b-a55b:free',
  extract: 'nvidia/nemotron-3-ultra-550b-a55b:free',
  write: 'nvidia/nemotron-3-ultra-550b-a55b:free',
  // Per classificare serve velocità, ma se è a corto di quota si usa l'Ultra.
  classify: 'nvidia/nemotron-3-ultra-550b-a55b:free',
}

/** Usato se il modello scelto non esiste più o è stato ritirato. */
export const MODELLO_DI_RIPIEGO = 'nvidia/nemotron-3.5-lightning:free'

export function modelloPer(compito: Compito): string {
  const daEnv = {
    agent: process.env.MODEL_AGENT,
    extract: process.env.MODEL_EXTRACT,
    classify: process.env.MODEL_CLASSIFY,
    write: process.env.MODEL_WRITE,
  }[compito]

  if (daEnv) return daEnv
  return PREDEFINITI[compito]
}

export type EsitoLlm<T> =
  | { ok: true; dati: T; modello: string }
  | { ok: false; errore: string; codice?: number }

export function modelloInUso(): string {
  return modelloPer('extract')
}

export function messaggioErrore(codice: number): string {
  if (codice === 401) return 'Chiave OpenRouter non valida.'
  if (codice === 402) return 'Credito OpenRouter esaurito: ricarica il piano.'
  if (codice === 429) return 'Troppe richieste a OpenRouter: riprova tra qualche secondo.'
  if (codice >= 500) return 'Il modello non risponde in questo momento.'
  return `Errore OpenRouter (${codice}).`
}

/**
 * Alcuni modelli incapsulano il JSON in ```json … ``` oppure aggiungono testo
 * attorno. Qui si tiene solo l'oggetto: senza questo, JSON.parse esplode.
 */
function senzaRecinti(testo: string): string {
  const pulito = testo.trim()
  const inizio = pulito.indexOf('{')
  const fine = pulito.lastIndexOf('}')
  if (inizio === -1 || fine === -1 || fine < inizio) return pulito
  return pulito.slice(inizio, fine + 1)
}

/** Chiede al modello un oggetto JSON e lo restituisce come stringa. */
export async function chiediJson(grezzo: {
  sistema: string
  utente: string
  maxTokens?: number
  compito?: Compito
  ripiego?: boolean
}): Promise<{ ok: true; testo: string } | { ok: false; errore: string; codice?: number }> {
  const chiave = process.env.OPENROUTER_API_KEY
  if (!chiave) return { ok: false, errore: 'OPENROUTER_API_KEY non configurata.' }

  const compito = grezzo.compito ?? 'extract'
  // Se il modello preferito è stato ritirato (400/404), si riprova col ripiego.
  const modello = grezzo.ripiego ? MODELLO_DI_RIPIEGO : modelloPer(compito)
  // I modelli di ragionamento consumano token anche per pensare.
  const tetto = grezzo.maxTokens ?? (compito === 'classify' ? 1200 : 4000)

  try {
    const risposta = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${chiave}`,
        'content-type': 'application/json',
        'HTTP-Referer': process.env.APP_URL ?? 'https://fasterday.renoir.site',
        'X-Title': 'Fasterday',
      },
      body: JSON.stringify({
        model: modello,
        temperature: 0,
        max_tokens: tetto,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: grezzo.sistema },
          { role: 'user', content: grezzo.utente },
        ],
      }),
      signal: AbortSignal.timeout(compito === 'classify' ? 20_000 : 45_000),
    })

    if (!risposta.ok) {
      if ([400, 404].includes(risposta.status) && !grezzo.ripiego) {
        return chiediJson({ ...grezzo, ripiego: true })
      }
      return { ok: false, errore: messaggioErrore(risposta.status), codice: risposta.status }
    }

    const corpo = (await risposta.json()) as {
      choices?: Array<{ message?: { content?: string } }>
      error?: { message?: string }
    }

    if (corpo.error?.message) return { ok: false, errore: corpo.error.message }

    const testo = corpo.choices?.[0]?.message?.content
    if (!testo) {
      if (!grezzo.ripiego) return chiediJson({ ...grezzo, ripiego: true })
      return { ok: false, errore: 'Risposta vuota dal modello.' }
    }

    return { ok: true, testo: senzaRecinti(testo) }
  } catch (errore) {
    return {
      ok: false,
      errore: `Rete non raggiungibile: ${errore instanceof Error ? errore.message : 'errore'}`,
    }
  }
}
