import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'

import { EditorPreventivo, type RigaEditor } from '@/components/quotes/editor'
import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'

import type { Blocco } from './actions'

export const metadata: Metadata = { title: 'Editor preventivo · Fasterday' }

const PREDEFINITI: Blocco[] = [
  { id: 'b-righe', tipo: 'righe', titolo: 'Righe', testo: '', nascosto: false },
  {
    id: 'b-condizioni',
    tipo: 'condizioni',
    titolo: 'Condizioni',
    testo: 'Pagamento, consegna, garanzia.',
    nascosto: false,
  },
  { id: 'b-firma', tipo: 'firma', titolo: 'Firma', testo: 'Firma e timbro', nascosto: false },
]

/** P23 · Editor: documento a blocchi, righe dal motore, salvataggio esplicito. */
export default async function PaginaEditor({ params }: { params: Promise<{ id: string }> }) {
  const sessione = await sessioneCorrente()
  if (sessione.stato === 'anonimo') redirect('/login')
  if (sessione.stato === 'senza_organizzazione') redirect('/onboarding')

  const { id } = await params
  const supabase = await clientServer()
  const org = sessione.organizzazione.id

  const { data: preventivo } = await supabase
    .from('quotes')
    .select('id, version, total_cents, opportunity_id')
    .eq('id', id)
    .eq('organization_id', org)
    .maybeSingle()

  if (!preventivo) notFound()

  const [{ data: righe }, { data: documento }, { data: opportunita }] = await Promise.all([
    supabase
      .from('quote_lines')
      .select('description, qty, unit_price_cents')
      .eq('quote_id', id)
      .order('position'),
    supabase.from('quote_documents').select('document').eq('quote_id', id).maybeSingle(),
    supabase
      .from('opportunities')
      .select('customer_id')
      .eq('id', preventivo.opportunity_id)
      .maybeSingle(),
  ])

  const { data: cliente } = opportunita?.customer_id
    ? await supabase.from('customers').select('name').eq('id', opportunita.customer_id).maybeSingle()
    : { data: null }

  const salvati = (documento?.document as { blocchi?: Blocco[] } | null)?.blocchi

  return (
    <main className="mx-auto w-full max-w-[1400px] px-5 py-6 md:px-8">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-page font-medium">Editor preventivo v{preventivo.version}</h1>
          <p className="text-meta text-ink-3">
            I prezzi restano quelli del motore: qui cambi testi, blocchi e ordine.
          </p>
        </div>
        <Link href={`/quotes/${id}`} className="text-meta text-ink-2 underline decoration-ink-3">
          Torna al preventivo
        </Link>
      </header>

      <div className="mt-5">
        <EditorPreventivo
          quoteId={id}
          blocchiIniziali={salvati?.length ? salvati : PREDEFINITI}
          righe={(righe ?? []).map((riga) => ({
            description: riga.description,
            qty: Number(riga.qty),
            unitPriceCents: riga.unit_price_cents,
          })) satisfies RigaEditor[]}
          totaleCents={preventivo.total_cents}
          cliente={cliente?.name ?? 'Cliente'}
        />
      </div>
    </main>
  )
}
