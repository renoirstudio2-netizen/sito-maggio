import * as XLSX from 'xlsx'

/** Campi che sappiamo importare da un listino. */
export type CampoListino =
  | 'sku'
  | 'nome'
  | 'descrizione'
  | 'unita'
  | 'prezzo'
  | 'quantitaMinima'
  | 'costo'

export const CAMPI: Array<{ valore: CampoListino; etichetta: string; obbligatorio: boolean }> = [
  { valore: 'sku', etichetta: 'Codice articolo', obbligatorio: true },
  { valore: 'nome', etichetta: 'Nome', obbligatorio: true },
  { valore: 'prezzo', etichetta: 'Prezzo unitario', obbligatorio: true },
  { valore: 'descrizione', etichetta: 'Descrizione', obbligatorio: false },
  { valore: 'unita', etichetta: 'Unità di misura', obbligatorio: false },
  { valore: 'quantitaMinima', etichetta: 'Quantità minima', obbligatorio: false },
  { valore: 'costo', etichetta: 'Costo di acquisto', obbligatorio: false },
]

export type RigaListino = {
  sku: string
  nome: string
  descrizione: string | null
  unita: string
  prezzoCentesimi: number
  quantitaMinima: number
  costoCentesimi: number | null
}

export type Mappatura = Partial<Record<CampoListino, string>>

export type AnalisiListino = {
  colonne: string[]
  mappatura: Mappatura
  righe: RigaListino[]
  totaleRighe: number
  nonValide: Array<{ riga: number; motivo: string }>
}

const INDIZI: Record<CampoListino, RegExp> = {
  sku: /(^|\s)(sku|cod(ice)?|articolo|art\.?)(\s|$)/i,
  nome: /(nome|prodotto|articolo|descrizione breve|titolo)/i,
  descrizione: /(descrizione|note|dettagli)/i,
  unita: /(unit|uom|um|misura|um di vendita)/i,
  prezzo: /(prezzo|price|listino|unitario|importo)/i,
  quantitaMinima: /(min|minimo|scaglione|qta|quantità minima)/i,
  costo: /(costo|cost|acquisto)/i,
}

/** "1.234,56" → 123456 · "1234.56" → 123456 · "12,5" → 1250 */
export function prezzoInCentesimi(valore: unknown): number | null {
  if (valore === null || valore === undefined || valore === '') return null

  const testo = String(valore)
    .replace(/[€\s]/g, '')
    .replace(/\.(?=\d{3}\b)/g, '')
    .replace(',', '.')

  const numero = Number(testo)
  if (!Number.isFinite(numero)) return null
  return Math.round(numero * 100)
}

function numero(valore: unknown, predefinito: number): number {
  if (valore === null || valore === undefined || valore === '') return predefinito
  const pulito = String(valore).replace(/\.(?=\d{3}\b)/g, '').replace(',', '.')
  const numeroLetto = Number(pulito)
  return Number.isFinite(numeroLetto) ? numeroLetto : predefinito
}

function testo(valore: unknown): string {
  return valore === null || valore === undefined ? '' : String(valore).trim()
}

function mappaturaAutomatica(colonne: string[]): Mappatura {
  const mappatura: Mappatura = {}

  for (const colonna of colonne) {
    for (const campo of CAMPI) {
      if (mappatura[campo.valore]) continue
      if (INDIZI[campo.valore].test(colonna)) {
        // "descrizione" non deve rubare la colonna del nome
        if (campo.valore === 'descrizione' && /nome|prodotto|titolo/i.test(colonna)) continue
        if (campo.valore === 'nome' && /descrizione/i.test(colonna) && !/breve/i.test(colonna)) continue
        mappatura[campo.valore] = colonna
        break
      }
    }
  }

  return mappatura
}

export function analizzaListino(buffer: ArrayBuffer): AnalisiListino {
  const cartella = XLSX.read(buffer, { type: 'array' })
  const foglio = cartella.Sheets[cartella.SheetNames[0]]
  if (!foglio) throw new Error('Il file non contiene nessun foglio')

  const righeGrezze = XLSX.utils.sheet_to_json<Record<string, unknown>>(foglio, {
    defval: '',
    raw: false,
  })

  const colonne = righeGrezze.length
    ? Object.keys(righeGrezze[0])
    : (XLSX.utils.sheet_to_json<string[]>(foglio, { header: 1 })[0] ?? []).map(String)

  const mappatura = mappaturaAutomatica(colonne)
  return applicaMappatura(righeGrezze, colonne, mappatura)
}

/** Rilegge lo stesso file applicando una mappatura scelta a mano. */
export function analizzaConMappatura(buffer: ArrayBuffer, mappatura: Mappatura): AnalisiListino {
  const cartella = XLSX.read(buffer, { type: 'array' })
  const foglio = cartella.Sheets[cartella.SheetNames[0]]
  if (!foglio) throw new Error('Il file non contiene nessun foglio')

  const righeGrezze = XLSX.utils.sheet_to_json<Record<string, unknown>>(foglio, {
    defval: '',
    raw: false,
  })

  const colonne = righeGrezze.length ? Object.keys(righeGrezze[0]) : []
  return applicaMappatura(righeGrezze, colonne, mappatura)
}

export function applicaMappatura(
  righeGrezze: Array<Record<string, unknown>>,
  colonne: string[],
  mappatura: Mappatura,
): AnalisiListino {
  const righe: RigaListino[] = []
  const nonValide: Array<{ riga: number; motivo: string }> = []

  const leggi = (riga: Record<string, unknown>, campo: CampoListino) => {
    const colonna = mappatura[campo]
    return colonna ? riga[colonna] : ''
  }

  righeGrezze.forEach((riga, indice) => {
    const numeroRiga = indice + 2 // +1 per l'intestazione, +1 perché si parte da 1
    const sku = testo(leggi(riga, 'sku'))
    const nome = testo(leggi(riga, 'nome'))
    const prezzo = prezzoInCentesimi(leggi(riga, 'prezzo'))

    if (!sku && !nome) return // riga vuota
    if (!sku) return nonValide.push({ riga: numeroRiga, motivo: 'manca il codice articolo' })
    if (!nome) return nonValide.push({ riga: numeroRiga, motivo: 'manca il nome' })
    if (prezzo === null) return nonValide.push({ riga: numeroRiga, motivo: 'prezzo non leggibile' })
    if (prezzo <= 0) return nonValide.push({ riga: numeroRiga, motivo: 'prezzo a zero' })

    const costo = prezzoInCentesimi(leggi(riga, 'costo'))

    righe.push({
      sku,
      nome,
      descrizione: testo(leggi(riga, 'descrizione')) || null,
      unita: testo(leggi(riga, 'unita')) || 'pz',
      prezzoCentesimi: prezzo,
      quantitaMinima: numero(leggi(riga, 'quantitaMinima'), 1) || 1,
      costoCentesimi: costo && costo > 0 ? costo : null,
    })
  })

  return {
    colonne,
    mappatura,
    righe: righe.slice(0, 500),
    totaleRighe: righe.length,
    nonValide: nonValide.slice(0, 20),
  }
}
