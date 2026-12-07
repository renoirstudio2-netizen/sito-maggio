import { chiediJson } from '@/lib/ai/openrouter'

/**
 * Testi delle email di preventivo.
 *
 * Regola: il modello scrive le parole, non i numeri. Gli importi e i dati del
 * preventivo gli vengono passati come testo e gli è vietato modificarli: se li
 * cambia, il testo viene scartato.
 */

export type SchedaPreventivo = {
  azienda: string
  cliente: string
  numero: string
  totale: string
  validoFino: string | null
  righe: string[]
  referente: string | null
}

const SISTEMA = `Scrivi email commerciali in italiano per un'azienda italiana.
Tono: diretto, cortese, sobrio. Niente emoticon, niente frasi fatte, niente "gentile cliente" generico.
Massimo 120 parole. Firma con il nome del referente se c'è.
Vincolo assoluto: NON cambiare importi, date, numeri di preventivo o nomi. Copiali esattamente come te li do.
Rispondi SOLO con JSON: {"oggetto": string, "testo": string}.`

function scheda(dati: SchedaPreventivo): string {
  return [
    `Azienda che invia: ${dati.azienda}`,
    `Cliente: ${dati.cliente}`,
    `Preventivo numero: ${dati.numero}`,
    `Totale IVA inclusa: ${dati.totale}`,
    dati.validoFino ? `Valido fino al: ${dati.validoFino}` : '',
    `Righe: ${dati.righe.join('; ')}`,
    dati.referente ? `Firma: ${dati.referente}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

function numeriPresenti(testo: string, dati: SchedaPreventivo): boolean {
  const attesi = [dati.numero, dati.totale].filter(Boolean)
  return attesi.every((valore) => testo.includes(valore) || testo.includes(valore.replace(' €', '')))
}

export async function testoPreventivo(
  dati: SchedaPreventivo,
): Promise<{ ok: true; oggetto: string; testo: string } | { ok: false; errore: string }> {
  const risposta = await chiediJson({
    sistema: SISTEMA,
    utente: `Scrivi l'email che accompagna questo preventivo. Il PDF è allegato.\n\n${scheda(dati)}`,
    compito: 'write',
  })

  if (!risposta.ok) return { ok: false, errore: risposta.errore }

  try {
    const grezzo = JSON.parse(risposta.testo) as { oggetto?: unknown; testo?: unknown }
    const oggetto = typeof grezzo.oggetto === 'string' ? grezzo.oggetto.trim() : ''
    const testo = typeof grezzo.testo === 'string' ? grezzo.testo.trim() : ''

    if (!oggetto || !testo) return { ok: false, errore: 'Il modello non ha scritto oggetto e testo.' }
    if (!numeriPresenti(testo, dati)) {
      return { ok: false, errore: 'Il modello ha alterato i dati del preventivo: testo scartato.' }
    }

    return { ok: true, oggetto, testo }
  } catch {
    return { ok: false, errore: 'Risposta del modello non leggibile.' }
  }
}

export async function riscriviTesto(dati: {
  testoAttuale: string
  istruzione: string
  scheda: SchedaPreventivo
}): Promise<{ ok: true; testo: string } | { ok: false; errore: string }> {
  const risposta = await chiediJson({
    sistema: SISTEMA,
    utente: [
      'Riscrivi questa email seguendo l’istruzione, mantenendo identici i dati del preventivo.',
      `Istruzione: ${dati.istruzione}`,
      `Dati vincolanti:\n${scheda(dati.scheda)}`,
      `Email attuale:\n"""\n${dati.testoAttuale}\n"""`,
    ].join('\n\n'),
  })

  if (!risposta.ok) return { ok: false, errore: risposta.errore }

  try {
    const grezzo = JSON.parse(risposta.testo) as { testo?: unknown }
    const testo = typeof grezzo.testo === 'string' ? grezzo.testo.trim() : ''
    if (!testo) return { ok: false, errore: 'Riscrittura vuota.' }
    if (!numeriPresenti(testo, dati.scheda)) {
      return { ok: false, errore: 'La riscrittura ha alterato i dati del preventivo.' }
    }
    return { ok: true, testo }
  } catch {
    return { ok: false, errore: 'Risposta del modello non leggibile.' }
  }
}
