import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { Condizioni } from '@/components/knowledge/condizioni'
import { Regole } from '@/components/knowledge/regole'
import { TabellaProdotti } from '@/components/knowledge/tabella-prodotti'
import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Memoria aziendale · Fasterday' }

const SCHEDE = [
  { id: 'prodotti', etichetta: 'Prodotti' },
  { id: 'regole', etichetta: 'Regole' },
  { id: 'condizioni', etichetta: 'Condizioni' },
] as const

export default async function PaginaMemoria({
  searchParams,
}: {
  searchParams: Promise<{ scheda?: string }>
}) {
  const sessione = await sessioneCorrente()
  if (sessione.stato === 'anonimo') redirect('/login')
  if (sessione.stato === 'senza_organizzazione') redirect('/onboarding')

  const { scheda } = await searchParams
  const attiva = SCHEDE.find((voce) => voce.id === scheda)?.id ?? 'prodotti'

  const supabase = await clientServer()
  const organizzazioneId = sessione.organizzazione.id

  const [prodotti, prezzi, regole, condizioni] = await Promise.all([
    supabase
      .from('products')
      .select('id, sku, name, description, uom, attributes, active')
      .eq('organization_id', organizzazioneId)
      .order('name')
      .limit(500),
    supabase
      .from('price_entries')
      .select('id, product_id, unit_price_cents, min_qty')
      .eq('organization_id', organizzazioneId)
      .order('min_qty'),
    supabase
      .from('pricing_rules')
      .select('id, type, params, priority, active')
      .eq('organization_id', organizzazioneId)
      .order('priority'),
    supabase
      .from('commercial_terms')
      .select('payment_terms, validity_days, delivery_terms, notes_legal')
      .eq('organization_id', organizzazioneId)
      .maybeSingle(),
  ])

  const prezziPerProdotto = new Map<string, Array<{ id: string; prezzo: number; minQty: number }>>()
  for (const prezzo of prezzi.data ?? []) {
    const elenco = prezziPerProdotto.get(prezzo.product_id) ?? []
    elenco.push({ id: prezzo.id, prezzo: prezzo.unit_price_cents, minQty: Number(prezzo.min_qty) })
    prezziPerProdotto.set(prezzo.product_id, elenco)
  }

  const righeProdotti = (prodotti.data ?? []).map((prodotto) => {
    const attributi = (prodotto.attributes ?? {}) as { cost_cents?: number }
    return {
      id: prodotto.id,
      sku: prodotto.sku,
      nome: prodotto.name,
      descrizione: prodotto.description,
      unita: prodotto.uom,
      attivo: prodotto.active,
      costo: typeof attributi.cost_cents === 'number' ? attributi.cost_cents : null,
      prezzi: (prezziPerProdotto.get(prodotto.id) ?? []).sort((a, b) => a.minQty - b.minQty),
    }
  })

  return (
    <main className="mx-auto w-full max-w-[1100px] px-5 py-8 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-page font-medium">Memoria aziendale</h1>
          <p className="mt-1 max-w-[56ch] text-base text-ink-2">
            Listini, regole di prezzo e condizioni: è ciò che il motore usa per fare i preventivi.
            L&apos;AI legge, questi numeri li decide il codice.
          </p>
        </div>
        <a
          href="/knowledge/export"
          className="inline-flex h-9 items-center rounded-pill border border-line bg-surface px-4 text-meta font-medium text-ink transition hover:bg-ink/[0.03]"
        >
          Esporta listino CSV
        </a>
      </header>

      <nav className="mt-6 flex items-center gap-1 border-b border-line pb-px">
        {SCHEDE.map((voce) => (
          <Link
            key={voce.id}
            href={`/knowledge?scheda=${voce.id}`}
            className={cn(
              'rounded-t-input px-3 py-2 text-base font-medium transition',
              attiva === voce.id
                ? 'bg-white/70 text-ink'
                : 'text-ink-2 hover:bg-white/40 hover:text-ink',
            )}
          >
            {voce.etichetta}
          </Link>
        ))}
      </nav>

      <div className="mt-5">
        {attiva === 'prodotti' ? <TabellaProdotti prodotti={righeProdotti} /> : null}

        {attiva === 'regole' ? (
          <Regole
            regole={(regole.data ?? []).map((regola) => ({
              id: regola.id,
              tipo: regola.type,
              params: (regola.params ?? {}) as Record<string, unknown>,
              priorita: regola.priority,
              attiva: regola.active,
            }))}
            prodotti={righeProdotti.slice(0, 100).map((prodotto) => ({
              id: prodotto.id,
              nome: prodotto.nome,
              sku: prodotto.sku,
            }))}
          />
        ) : null}

        {attiva === 'condizioni' ? (
          <Condizioni
            iniziali={{
              pagamento: condizioni.data?.payment_terms ?? '',
              validitaGiorni: String(condizioni.data?.validity_days ?? 30),
              resa: condizioni.data?.delivery_terms ?? '',
              noteLegali: condizioni.data?.notes_legal ?? '',
            }}
          />
        ) : null}
      </div>
    </main>
  )
}
