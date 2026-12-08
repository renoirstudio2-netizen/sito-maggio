'use client'

import Link from 'next/link'
import { RotateCcw } from 'lucide-react'

/**
 * Rete di sicurezza (P15/P18).
 * Dopo un deploy capita che il browser tenga un pezzo vecchio del sito: invece
 * della pagina bianca si ricarica tutto, che è la cosa che funziona sempre.
 */
export default function ErroreApp({ error }: { error: Error & { digest?: string } }) {
  return (
    <main className="mx-auto flex w-full max-w-[640px] flex-col gap-3 px-5 py-16 md:px-8">
      <h1 className="text-page font-medium">Qualcosa non ha risposto</h1>
      <p className="text-base text-ink-2">
        Di solito è un pezzo del sito rimasto vecchio dopo un aggiornamento. Ricaricare basta.
      </p>
      {error.digest ? (
        <p className="text-meta text-ink-3">Codice: {error.digest}</p>
      ) : null}

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex h-9 items-center gap-1.5 rounded-pill bg-ink px-4 text-meta font-medium text-surface"
        >
          <RotateCcw size={14} strokeWidth={1.5} aria-hidden /> Ricarica
        </button>
        <Link
          href="/"
          className="inline-flex h-9 items-center rounded-pill border border-line bg-surface px-4 text-meta text-ink"
        >
          Torna alla home
        </Link>
      </div>
    </main>
  )
}
