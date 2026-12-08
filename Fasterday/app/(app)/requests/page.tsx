import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { AggiungiRichiesta } from '@/components/requests/aggiungi-richiesta'
import { TabellaRichieste, type RichiestaView } from '@/components/requests/tabella-richieste'
import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'
import { cn } from '@/lib/utils'

export const metadata: Metadata = { title: 'Richieste · Fasterday' }

const FILTRI = [
  { id: 'tutte', etichetta: 'Tutte' },
  { id: 'new', etichetta: 'Nuove' },
  { id: 'extracted', etichetta: 'Lette' },
  { id: 'needs_info', etichetta: 'Da chiarire' },
] as const

export default async function PaginaRichieste({
  searchParams,
}: {
  searchParams: Promise<{ stato?: string }>
}) {
  const sessione = await sessioneCorrente()
  if (sessione.stato === 'anonimo') redirect('/login')
  if (sessione.stato === 'senza_organizzazione') redirect('/onboarding')

  const { stato } = await searchParams
  const filtro = FILTRI.find((voce) => voce.id === stato)?.id ?? 'tutte'

  const supabase = await clientServer()
  let query = supabase
    .from('requests')
    .select('id, source, status, raw, received_at')
    .eq('organization_id', sessione.organizzazione.id)
    .order('received_at', { ascending: false })
    .limit(100)

  if (filtro !== 'tutte') query = query.eq('status', filtro)

  const { data } = await query

  const richieste: RichiestaView[] = (data ?? []).map((richiesta) => {
    const contenuto = (richiesta.raw ?? {}) as {
      oggetto?: string
      testo?: string
      estrazione?: {
        modello?: string
        righe?: Array<{
          description: string
          quantity: number | null
          abbinamento?: { nome: string | null; sku: string | null; confidenza: number }
        }>
        estrazione?: { missing_fields?: string[] }
      }
    }

    return {
      id: richiesta.id,
      oggetto: contenuto.oggetto ?? 'Richiesta senza oggetto',
      testo: (contenuto.testo ?? '').slice(0, 600),
      fonte: richiesta.source,
      stato: richiesta.status,
      ricevuta: richiesta.received_at,
      estrazione: contenuto.estrazione
        ? {
            modello: contenuto.estrazione.modello ?? '—',
            righe: (contenuto.estrazione.righe ?? []).map((riga) => ({
              description: riga.description,
              quantity: riga.quantity,
              prodotto: riga.abbinamento?.nome ?? null,
              sku: riga.abbinamento?.sku ?? null,
              confidenza: riga.abbinamento?.confidenza ?? 0,
            })),
            mancanti: contenuto.estrazione.estrazione?.missing_fields ?? [],
          }
        : null,
    }
  })

  return (
    <main className="mx-auto w-full max-w-[1100px] px-5 py-8 md:px-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-page font-medium">Richieste</h1>
          <p className="mt-1 max-w-[56ch] text-base text-ink-2">
            Ogni messaggio diventa un&apos;opportunità. Il modello legge, il codice calcola, tu
            approvi.
          </p>
        </div>
        <AggiungiRichiesta />
      </header>

      <nav className="mt-5 flex items-center gap-1.5">
        {FILTRI.map((voce) => (
          <Link
            key={voce.id}
            href={voce.id === 'tutte' ? '/requests' : `/requests?stato=${voce.id}`}
            className={cn(
              'rounded-pill px-3 py-1.5 text-meta font-medium transition',
              filtro === voce.id
                ? 'bg-ink text-surface'
                : 'bg-ink/[0.06] text-ink-2 hover:bg-ink/[0.1] hover:text-ink',
            )}
          >
            {voce.etichetta}
          </Link>
        ))}
      </nav>

      <div className="mt-5">
        <TabellaRichieste richieste={richieste} />
      </div>
    </main>
  )
}
