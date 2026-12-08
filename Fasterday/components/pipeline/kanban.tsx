'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'

import { formattaEuro } from '@/lib/format'

import { annullaMovimento, cambiaFase, type Fase } from '@/app/(app)/pipeline/actions'

export type SchedaTrattativa = {
  id: string
  cliente: string
  valoreCents: number
  fase: Fase
  giorniFermo: number
  preventivoId: string | null
  /** P20: se c'è, la mossa l'ha decisa Fasterday e si può annullare. */
  mossa?: { id: string; fase: string; motivo: string; automatico: boolean } | null
}

const COLONNE: Array<{ fase: Fase; titolo: string }> = [
  { fase: 'new', titolo: 'Nuova' },
  { fase: 'in_progress', titolo: 'In lavorazione' },
  { fase: 'quote_sent', titolo: 'Preventivo inviato' },
  { fase: 'negotiation', titolo: 'Negoziazione' },
  { fase: 'won', titolo: 'Vinta' },
  { fase: 'lost', titolo: 'Persa' },
]

/**
 * Kanban con drag and drop nativo del browser: nessuna libreria in più.
 * Il valore per colonna si ricalcola subito, senza aspettare il server.
 */
export function Kanban({ trattative }: { trattative: SchedaTrattativa[] }) {
  const [schede, setSchede] = useState(trattative)
  const [trascinata, setTrascinata] = useState<string | null>(null)
  const [sopra, setSopra] = useState<Fase | null>(null)
  const [motivoPersa, setMotivoPersa] = useState<{ id: string; testo: string } | null>(null)
  const [inCorso, avvia] = useTransition()

  function sposta(id: string, fase: Fase, motivo?: string) {
    setSchede((prima) => prima.map((scheda) => (scheda.id === id ? { ...scheda, fase } : scheda)))
    avvia(async () => {
      await cambiaFase(id, fase, motivo)
    })
  }

  function lascia(fase: Fase) {
    const id = trascinata
    setTrascinata(null)
    setSopra(null)
    if (!id) return
    if (fase === 'lost') {
      setMotivoPersa({ id, testo: '' })
      return
    }
    sposta(id, fase)
  }


  return (
    <div className="flex flex-col gap-3">
      {motivoPersa ? (
        <form
          onSubmit={(evento) => {
            evento.preventDefault()
            sposta(motivoPersa.id, 'lost', motivoPersa.testo)
            setMotivoPersa(null)
          }}
          className="flex flex-wrap items-center gap-2 rounded-card border border-line bg-surface p-3"
        >
          <label className="text-meta text-ink-2" htmlFor="motivo">
            Perché è persa?
          </label>
          <input
            id="motivo"
            value={motivoPersa.testo}
            onChange={(evento) => setMotivoPersa({ ...motivoPersa, testo: evento.target.value })}
            placeholder="Prezzo, tempi, ha scelto un altro…"
            className="h-9 min-w-[240px] flex-1 rounded-input bg-ink/[0.04] px-3 text-base text-ink placeholder:text-ink-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
          />
          <button
            type="submit"
            className="inline-flex h-9 items-center rounded-pill bg-ink px-4 text-meta font-medium text-surface"
          >
            Segna come persa
          </button>
          <button
            type="button"
            onClick={() => setMotivoPersa(null)}
            className="inline-flex h-9 items-center rounded-pill border border-line px-4 text-meta text-ink-2"
          >
            Annulla
          </button>
        </form>
      ) : null}

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {COLONNE.map((colonna) => {
          const dentro = schede.filter((scheda) => scheda.fase === colonna.fase)
          const totale = dentro.reduce((somma, scheda) => somma + scheda.valoreCents, 0)

          return (
            <section
              key={colonna.fase}
              onDragOver={(evento) => {
                evento.preventDefault()
                setSopra(colonna.fase)
              }}
              onDragLeave={() => setSopra(null)}
              onDrop={() => lascia(colonna.fase)}
              className={`flex min-h-[160px] flex-col gap-2 rounded-card border p-3 transition ${
                sopra === colonna.fase && trascinata
                  ? 'border-ink/30 bg-ink/[0.04]'
                  : 'border-line bg-surface/60'
              }`}
              aria-label={`Colonna ${colonna.titolo}`}
            >
              <header className="flex items-baseline justify-between gap-2">
                <h2 className="text-card font-medium">{colonna.titolo}</h2>
                <span className="tabular text-meta text-ink-3">
                  {dentro.length} · {formattaEuro(totale)}
                </span>
              </header>

              {dentro.length === 0 ? (
                <p className="text-meta text-ink-3">Trascina qui una trattativa.</p>
              ) : (
                dentro.map((scheda) => (
                  <article
                    key={scheda.id}
                    draggable
                    onDragStart={() => setTrascinata(scheda.id)}
                    onDragEnd={() => setTrascinata(null)}
                    className={`cursor-grab rounded-input border border-line bg-surface p-3 ${
                      inCorso ? 'opacity-80' : ''
                    } ${trascinata === scheda.id ? 'opacity-40' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 flex-1 truncate text-base font-medium">{scheda.cliente}</p>
                      {scheda.giorniFermo > 5 && scheda.fase !== 'won' && scheda.fase !== 'lost' ? (
                        <span className="shrink-0 rounded-pill bg-[#FF9500]/12 px-2 py-0.5 text-meta text-[#9E5C00]">
                          a rischio
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 tabular text-meta text-ink-2">
                      {formattaEuro(scheda.valoreCents)}
                    </p>
                    <div className="mt-2 flex items-center gap-3">
                      {scheda.preventivoId ? (
                        <Link
                          href={`/quotes/${scheda.preventivoId}`}
                          className="text-meta text-ink underline decoration-ink-3 underline-offset-2"
                        >
                          Preventivo
                        </Link>
                      ) : null}
                      <span className="text-meta text-ink-3">fermo da {scheda.giorniFermo}g</span>
                    </div>

                    {scheda.mossa ? (
                      <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-line pt-2">
                        <span
                          className={`rounded-pill px-2 py-0.5 text-meta ${
                            scheda.mossa.automatico
                              ? 'bg-[#34C759]/12 text-[#207B37]'
                              : 'bg-[#FF9500]/12 text-[#9E5C00]'
                          }`}
                          title={scheda.mossa.motivo}
                        >
                          {scheda.mossa.automatico ? 'Spostata da Fasterday' : 'Fasterday propone'}
                        </span>
                        {scheda.mossa.automatico ? (
                          <form
                            action={async () => {
                              await annullaMovimento(scheda.mossa!.id)
                            }}
                          >
                            <button
                              type="submit"
                              className="text-meta text-ink-2 underline decoration-ink-3 underline-offset-2"
                            >
                              Annulla
                            </button>
                          </form>
                        ) : (
                          <span className="text-meta text-ink-3">
                            conferma spostandola a mano
                          </span>
                        )}
                      </div>
                    ) : null}
                  </article>
                ))
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}
