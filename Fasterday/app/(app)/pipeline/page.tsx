import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Trattative · Fasterday' }

/**
 * Sezione prevista dal piano (Pipeline), ancora da costruire.
 * La rotta esiste perché la navigazione non porti mai a un 404.
 */
export default function Pagina() {
  return (
    <main className="mx-auto w-full max-w-[1100px] px-5 py-8 md:px-8">
      <h1 className="text-page font-medium">Trattative</h1>
      <p className="mt-1 max-w-[52ch] text-base text-ink-2">Nuova, in lavorazione, preventivo inviato, negoziazione, vinta o persa.</p>
      <p className="mt-6 inline-flex items-center rounded-pill bg-ink/[0.06] px-3 py-1 text-meta text-ink-2">
        In costruzione
      </p>
    </main>
  )
}
