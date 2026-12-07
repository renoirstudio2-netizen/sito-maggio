/**
 * Formattazione italiana.
 * Regola di progetto: gli importi viaggiano sempre in centesimi interi,
 * la conversione in euro avviene solo qui, al momento di mostrarli.
 */

const formattatoreEuro = new Intl.NumberFormat('it-IT', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const formattatoreNumero = new Intl.NumberFormat('it-IT', {
  maximumFractionDigits: 2,
})

const formattatoreIntero = new Intl.NumberFormat('it-IT', {
  maximumFractionDigits: 0,
})

/** 20880 → "208,80 €" */
export function formattaEuro(centesimi: number): string {
  if (!Number.isFinite(centesimi)) throw new Error('Importo non valido')
  if (!Number.isInteger(centesimi)) throw new Error('Gli importi sono in centesimi interi')
  return formattatoreEuro.format(centesimi / 100)
}

/** 20880 → "208,80 €" senza decimali superflui quando sono zero: 20000 → "200 €" */
export function formattaEuroCompatto(centesimi: number): string {
  if (!Number.isInteger(centesimi)) throw new Error('Gli importi sono in centesimi interi')
  return formattatoreIntero.format(Math.round(centesimi / 100)) + ' €'
}

/** 12.5 → "12,5" */
export function formattaNumero(valore: number): string {
  return formattatoreNumero.format(valore)
}

/** 0.9166 → "91,7%" */
export function formattaPercentuale(frazione: number, decimali = 1): string {
  const formattatore = new Intl.NumberFormat('it-IT', {
    style: 'percent',
    minimumFractionDigits: decimali,
    maximumFractionDigits: decimali,
  })
  return formattatore.format(frazione)
}

/** 917 → "9,17%" (punti base, come salvato in quotes.margin_bps) */
export function formattaPuntiBase(puntiBase: number): string {
  return formattaPercentuale(puntiBase / 10000, 2)
}

/** 12.5 → "12,5 m²" con unità di misura libera */
export function formattaQuantita(quantita: number, unita?: string | null): string {
  const numero = formattatoreNumero.format(quantita)
  return unita ? `${numero} ${unita}` : numero
}

const formattatoreData = new Intl.DateTimeFormat('it-IT', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
})

const formattatoreDataOra = new Intl.DateTimeFormat('it-IT', {
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

/** "07 dic 2026" */
export function formattaData(data: Date | string): string {
  const valore = typeof data === 'string' ? new Date(data) : data
  return formattatoreData.format(valore)
}

/** "07 dic, 11:20" */
export function formattaDataOra(data: Date | string): string {
  const valore = typeof data === 'string' ? new Date(data) : data
  return formattatoreDataOra.format(valore)
}

/** Giorni interi tra adesso e una data (negativo se passata). */
export function giorniDa(data: Date | string, adesso: Date = new Date()): number {
  const valore = typeof data === 'string' ? new Date(data) : data
  const unGiorno = 24 * 60 * 60 * 1000
  return Math.floor((adesso.getTime() - valore.getTime()) / unGiorno)
}

/** "oggi", "ieri", "3 giorni fa" */
export function daQuanto(data: Date | string, adesso: Date = new Date()): string {
  const giorni = giorniDa(data, adesso)
  if (giorni <= 0) return 'oggi'
  if (giorni === 1) return 'ieri'
  if (giorni < 30) return `${giorni} giorni fa`
  const mesi = Math.floor(giorni / 30)
  return mesi === 1 ? 'un mese fa' : `${mesi} mesi fa`
}
