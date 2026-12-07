/**
 * Abbinamento degli articoli al catalogo.
 *
 * È deterministico e vive fuori dall'LLM: il modello scrive le descrizioni,
 * il codice decide a quale prodotto corrispondono e con quanta confidenza.
 * Quando arriveranno gli embedding, questa funzione resta il riferimento
 * per i casi in cui la similarità testuale basta.
 */

export type ProdottoCatalogo = { id: string; sku: string; nome: string }

export type Abbinamento = {
  productId: string | null
  sku: string | null
  nome: string | null
  confidenza: number
  alternative: Array<{ id: string; sku: string; nome: string; confidenza: number }>
}

/** Minuscole, senza accenti, spazi normalizzati. */
export function normalizza(testo: string): string {
  return testo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const PAROLE_VUOTE = new Set([
  'di',
  'da',
  'per',
  'con',
  'del',
  'della',
  'dei',
  'delle',
  'il',
  'lo',
  'la',
  'i',
  'gli',
  'le',
  'un',
  'una',
  'e',
  'ed',
  'o',
  'a',
  'in',
  'su',
  'al',
  'alla',
  'ml',
  'mm',
  'cm',
])

function parole(testo: string): string[] {
  return normalizza(testo)
    .split(' ')
    .filter((parola) => parola.length > 2 && !PAROLE_VUOTE.has(parola))
}

/** 0..0.99: quanto il testo assomiglia al prodotto. */
export function punteggio(descrizione: string, prodotto: ProdottoCatalogo): number {
  const testo = normalizza(descrizione)
  const sku = normalizza(prodotto.sku)

  if (sku && testo.includes(sku)) return 0.99

  const cercate = parole(descrizione)
  if (cercate.length === 0) return 0

  const catalogo = new Set([...parole(prodotto.nome), ...parole(prodotto.sku)])
  let trovate = 0
  for (const parola of cercate) {
    if (catalogo.has(parola)) trovate += 1
  }

  const copertura = trovate / cercate.length
  return Math.min(0.95, Math.round(copertura * 100) / 100)
}

export function abbinaArticoli(
  descrizioni: string[],
  prodotti: ProdottoCatalogo[],
): Abbinamento[] {
  return descrizioni.map((descrizione) => {
    const classificati = prodotti
      .map((prodotto) => ({
        id: prodotto.id,
        sku: prodotto.sku,
        nome: prodotto.nome,
        confidenza: punteggio(descrizione, prodotto),
      }))
      .sort((a, b) => b.confidenza - a.confidenza)

    const migliore = classificati[0]

    if (!migliore || migliore.confidenza < 0.5) {
      return {
        productId: null,
        sku: null,
        nome: null,
        confidenza: migliore?.confidenza ?? 0,
        alternative: classificati.slice(0, 3).filter((voce) => voce.confidenza > 0),
      }
    }

    return {
      productId: migliore.id,
      sku: migliore.sku,
      nome: migliore.nome,
      confidenza: migliore.confidenza,
      alternative: classificati
        .slice(1, 4)
        .filter((voce) => voce.confidenza > 0)
        .map((voce) => ({ id: voce.id, sku: voce.sku, nome: voce.nome, confidenza: voce.confidenza })),
    }
  })
}
