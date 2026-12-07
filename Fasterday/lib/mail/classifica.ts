import { chiediJson } from '@/lib/ai/openrouter'
import type { MessaggioEmail } from './connector'

export type Classificazione = {
  richiesta: boolean
  motivo: string
  confidenza: number
  /** true se non è servito il modello (mittente automatico, newsletter…) */
  filtroLocale: boolean
}

const MITTENTI_AUTOMATICI = /(no-?reply|noreply|newsletter|promo|notifiche?|avvisi?|tracking|marketing|mailer)@/i
const OGGETTI_AUTOMATICI =
  /(newsletter|offerta|sconto|promo|backup|fattura|spedizione|consegna|estratto conto|conferma ordine|riunione)/i

/**
 * Decide se un messaggio è una richiesta di preventivo.
 *
 * Prima si prova a scartarlo senza spendere token (mittenti automatici, oggetti
 * tipici delle notifiche): sono i falsi positivi più frequenti. Se il dubbio
 * resta, decide il modello con un JSON piccolo e motivato.
 */
export async function classificaMessaggio(
  messaggio: Pick<MessaggioEmail, 'from' | 'subject' | 'bodyText'>,
  chiedi: typeof chiediJson = chiediJson,
): Promise<Classificazione> {
  const mittente = messaggio.from.email
  const oggetto = messaggio.subject ?? ''

  if (MITTENTI_AUTOMATICI.test(mittente)) {
    return { richiesta: false, motivo: 'mittente automatico', confidenza: 0.99, filtroLocale: true }
  }

  if (OGGETTI_AUTOMATICI.test(oggetto)) {
    return { richiesta: false, motivo: 'oggetto di notifica', confidenza: 0.9, filtroLocale: true }
  }

  if (messaggio.bodyText.trim().length < 20) {
    return { richiesta: false, motivo: 'testo troppo corto', confidenza: 0.8, filtroLocale: true }
  }

  const risposta = await chiedi({
    sistema:
      'Classifichi email di un ufficio commerciale italiano. Rispondi SOLO con JSON: ' +
      '{"richiesta": boolean, "motivo": string, "confidenza": number fra 0 e 1}. ' +
      'È una richiesta di preventivo se un cliente chiede un prezzo, un offerta o la disponibilità ' +
      'di prodotti o lavori. NON lo è: newsletter, notifiche automatiche, messaggi interni, ' +
      'fornitori che inviano listini, spam commerciale. Nel dubbio, richiesta=false e confidenza bassa.',
    utente: `Da: ${messaggio.from.name ?? ''} <${mittente}>\nOggetto: ${oggetto}\n\n${messaggio.bodyText.slice(0, 3000)}`,
    compito: 'classify',
      maxTokens: 1500,
  })

  if (!risposta.ok) {
    return { richiesta: false, motivo: `classificazione non disponibile: ${risposta.errore}`, confidenza: 0, filtroLocale: false }
  }

  try {
    const grezzo = JSON.parse(risposta.testo) as { richiesta?: unknown; motivo?: unknown; confidenza?: unknown }
    const confidenza = typeof grezzo.confidenza === 'number' ? Math.min(1, Math.max(0, grezzo.confidenza)) : 0.5
    return {
      richiesta: grezzo.richiesta === true,
      motivo: typeof grezzo.motivo === 'string' ? grezzo.motivo : '',
      confidenza,
      filtroLocale: false,
    }
  } catch {
    return { richiesta: false, motivo: 'risposta non leggibile', confidenza: 0, filtroLocale: false }
  }
}
