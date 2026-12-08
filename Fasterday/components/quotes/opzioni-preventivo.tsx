import { generaOpzioni } from '@/app/(app)/quotes/[id]/opzioni'
import { formattaEuro } from '@/lib/format'

export type OpzioneView = {
  id: string
  livello: string
  nome: string
  perche: string
  totalCents: number
  marginBps: number | null
}

/**
 * P25 · I tre livelli affiancati. L'utente può rigenerarli quando cambia il
 * catalogo; il margine è visibile solo qui, mai nel PDF inviato al cliente.
 */
export function OpzioniPreventivo({
  quoteId,
  opzioni,
}: {
  quoteId: string
  opzioni: OpzioneView[]
}) {
  return (
    <section className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-card font-medium">Tre livelli</h2>
          <p className="text-meta text-ink-3">
            Base, Consigliata e Premium. I prezzi vengono dal listino, non dall&apos;AI.
          </p>
        </div>
        <form
          action={async () => {
            'use server'
            await generaOpzioni(quoteId)
          }}
        >
          <button
            type="submit"
            className="inline-flex h-9 items-center rounded-pill border border-line bg-surface px-4 text-meta font-medium text-ink"
          >
            {opzioni.length ? 'Rigenera i livelli' : 'Genera i livelli'}
          </button>
        </form>
      </div>

      {opzioni.length === 0 ? (
        <p className="mt-3 rounded-card border border-line bg-surface p-4 text-meta text-ink-2">
          Nessun livello ancora. Se il catalogo non ha alternative nella stessa famiglia, Fasterday
          non inventa opzioni riempitive.
        </p>
      ) : (
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          {opzioni.map((opzione) => (
            <article
              key={opzione.id}
              className={`rounded-card border p-4 ${
                opzione.livello === 'consigliata'
                  ? 'border-ink/30 bg-surface'
                  : 'border-line bg-surface/70'
              }`}
            >
              <p className="text-meta text-ink-3">{opzione.nome}</p>
              <p className="mt-1 tabular text-hero font-medium">
                {formattaEuro(opzione.totalCents)}
              </p>
              <p className="mt-2 text-meta leading-relaxed text-ink-2">{opzione.perche}</p>
              {opzione.marginBps !== null ? (
                <p className="mt-2 text-meta text-ink-3">
                  margine {Math.round(opzione.marginBps / 100)}%
                </p>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
