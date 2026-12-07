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

export type EsitoLlm<T> =
  | { ok: true; dati: T; modello: string }
  | { ok: false; errore: string; codice?: number }

export function modelloInUso(): string {
  return process.env.OPENROUTER_MODEL ?? 'nvidia/nemotron-3.5-lightning:free'
}

export function messaggioErrore(codice: number): string {
  if (codice === 401) return 'Chiave OpenRouter non valida.'
  if (codice === 402) return 'Credito OpenRouter esaurito: ricarica il piano.'
  if (codice === 429) return 'Troppe richieste a OpenRouter: riprova tra qualche secondo.'
  if (codice >= 500) return 'Il modello non risponde in questo momento.'
  return `Errore OpenRouter (${codice}).`
}

/** Chiede al modello un oggetto JSON e lo restituisce come stringa. */
export async function chiediJson(grezzo: {
  sistema: string
  utente: string
  maxTokens?: number
}): Promise<{ ok: true; testo: string } | { ok: false; errore: string; codice?: number }> {
  const chiave = process.env.OPENROUTER_API_KEY
  if (!chiave) return { ok: false, errore: 'OPENROUTER_API_KEY non configurata.' }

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
        model: modelloInUso(),
        temperature: 0,
        max_tokens: grezzo.maxTokens ?? 4000,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: grezzo.sistema },
          { role: 'user', content: grezzo.utente },
        ],
      }),
    })

    if (!risposta.ok) {
      return { ok: false, errore: messaggioErrore(risposta.status), codice: risposta.status }
    }

    const corpo = (await risposta.json()) as {
      choices?: Array<{ message?: { content?: string } }>
      error?: { message?: string }
    }

    if (corpo.error?.message) return { ok: false, errore: corpo.error.message }

    const testo = corpo.choices?.[0]?.message?.content
    if (!testo) return { ok: false, errore: 'Risposta vuota dal modello.' }

    return { ok: true, testo }
  } catch (errore) {
    return {
      ok: false,
      errore: `Rete non raggiungibile: ${errore instanceof Error ? errore.message : 'errore'}`,
    }
  }
}
