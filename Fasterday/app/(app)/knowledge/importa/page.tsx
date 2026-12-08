import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { ImportaListino } from '@/components/knowledge/importa-listino'
import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'

export const metadata: Metadata = { title: 'Importa listino · Fasterday' }

/** P21 · Mappatore dei listini: qualunque formato tabellare. */
export default async function PaginaImporta() {
  const sessione = await sessioneCorrente()
  if (sessione.stato === 'anonimo') redirect('/login')
  if (sessione.stato === 'senza_organizzazione') redirect('/onboarding')

  const supabase = await clientServer()
  const { data: versioni } = await supabase
    .from('price_list_versions')
    .select('id, source_name, product_count, note, created_at')
    .eq('organization_id', sessione.organizzazione.id)
    .order('created_at', { ascending: false })
    .limit(5)

  return (
    <main className="mx-auto w-full max-w-[900px] px-5 py-8 md:px-8">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-page font-medium">Importa listino</h1>
          <p className="mt-1 max-w-[52ch] text-base text-ink-2">
            Excel o CSV. Fasterday propone la mappatura delle colonne, tu la confermi: niente entra
            senza il tuo ok.
          </p>
        </div>
        <Link href="/knowledge" className="text-meta text-ink-2 underline decoration-ink-3">
          Memoria aziendale
        </Link>
      </header>

      <div className="mt-6">
        <ImportaListino />
      </div>

      {(versioni ?? []).length ? (
        <section className="mt-8">
          <h2 className="text-card font-medium">Versioni del listino</h2>
          <ul className="mt-2 flex flex-col gap-1">
            {(versioni ?? []).map((versione) => (
              <li key={versione.id} className="flex flex-wrap items-center gap-2 text-meta text-ink-2">
                <span>{new Date(versione.created_at).toLocaleDateString('it-IT')}</span>
                <span className="min-w-0 flex-1 truncate">{versione.source_name}</span>
                <span className="text-ink-3">{versione.product_count} prodotti</span>
                <span className="text-ink-3">{versione.note}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  )
}
