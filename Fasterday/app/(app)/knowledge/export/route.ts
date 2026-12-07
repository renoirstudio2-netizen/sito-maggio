import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'

/** Esporta il listino in CSV, pronto per Excel italiano. */
export async function GET() {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') {
    return new Response('Non autorizzato', { status: 401 })
  }

  const supabase = await clientServer()
  const { data: prodotti } = await supabase
    .from('products')
    .select('id, sku, name, description, uom, attributes')
    .eq('organization_id', sessione.organizzazione.id)
    .order('name')

  const { data: prezzi } = await supabase
    .from('price_entries')
    .select('product_id, unit_price_cents, min_qty')
    .eq('organization_id', sessione.organizzazione.id)
    .order('min_qty')

  const perProdotto = new Map<string, Array<{ prezzo: number; minQty: number }>>()
  for (const prezzo of prezzi ?? []) {
    const elenco = perProdotto.get(prezzo.product_id) ?? []
    elenco.push({ prezzo: prezzo.unit_price_cents, minQty: Number(prezzo.min_qty) })
    perProdotto.set(prezzo.product_id, elenco)
  }

  const intestazione = ['sku', 'nome', 'descrizione', 'unita', 'prezzo', 'costo', 'min_qty']
  const righe = (prodotti ?? []).map((prodotto) => {
    const attributi = (prodotto.attributes ?? {}) as { cost_cents?: number }
    const primo = (perProdotto.get(prodotto.id) ?? [])[0]
    const cella = (valore: string | number | null | undefined) => {
      const testo = valore === null || valore === undefined ? '' : String(valore)
      return testo.includes(';') || testo.includes('"') || testo.includes('\n')
        ? `"${testo.replace(/"/g, '""')}"`
        : testo
    }
    return [
      prodotto.sku,
      prodotto.name,
      prodotto.description ?? '',
      prodotto.uom,
      primo ? (primo.prezzo / 100).toFixed(2).replace('.', ',') : '',
      typeof attributi.cost_cents === 'number'
        ? (attributi.cost_cents / 100).toFixed(2).replace('.', ',')
        : '',
      primo ? String(primo.minQty) : '1',
    ]
      .map(cella)
      .join(';')
  })

  const csv = `\uFEFF${[intestazione.join(';'), ...righe].join('\r\n')}`
  const nomeFile = `listino-${sessione.organizzazione.slug}.csv`

  return new Response(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${nomeFile}"`,
      'cache-control': 'no-store',
    },
  })
}
