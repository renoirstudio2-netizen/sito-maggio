/**
 * Client Mistral per l'estrazione strutturata.
 *
 * Modello predefinito: `ministral-3b-latest`, il più economico disponibile
 * sull'account. Si cambia con MISTRAL_MODEL senza toccare il codice.
 *
 * Regola del prodotto: l'LLM legge e propone, non calcola prezzi. Questo file
 * restituisce solo JSON validato, nient'altro.
 */

const ENDPOINT = 'https://api.mistral.ai/v1/chat/completions'

export type EsitoLlm<T> =
  | { ok: true; dati: T; modello: string }
  | { ok: false; errore: string; codice?: number }

export function modelloInUso(): string {
  return process.env.MISTRAL_MODEL ?? 'ministral-3b-latest'
}

export function messaggioErrore(codice: number): string {
  if (codice === 401) return 'Chiave Mistral non valida.'
  if (codice === 402) return 'Credito Mistral esaurito: ricarica il piano per usare l’estrazione.'
  if (codice === 429) return 'Troppe richieste a Mistral: riprova tra qualche secondo.'
  if (codice >= 500) return 'Mistral non risponde in questo momento.'
  return `Errore Mistral (${codice}).`
}

/** Chiede al modello un oggetto JSON e lo restituisce come stringa. */
export async function chiediJson(grezzo: {
  sistema: string
  utente: string
  maxTokens?: number
}): Promise<{ ok: true; testo: string } | { ok: false; errore: string; codice?: number }> {
  const chiave = process.env.MISTRAL_API_KEY
  if (!chiave) return { ok: false, errore: 'MISTRAL_API_KEY non configurata.' }

  try {
    const risposta = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${chiave}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: modelloInUso(),
        temperature: 0,
        max_tokens: grezzo.maxTokens ?? 1500,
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
    }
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
