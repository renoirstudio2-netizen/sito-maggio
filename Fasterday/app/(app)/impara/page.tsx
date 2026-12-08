import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { Card, CardContent } from '@/components/ui/card'
import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'
import { proposteDalPassato } from '@/lib/impara/passato'

import { accettaPropostaPassato, analizzaCorrezioni, decidiProposta } from './actions'

export const metadata: Metadata = { title: 'Impara · Fasterday' }

/** P27 + P28 · Dal passato e dalle correzioni: proposte, mai applicate da sole. */
export default async function PaginaImpara() {
  const sessione = await sessioneCorrente()
  if (sessione.stato === 'anonimo') redirect('/login')
  if (sessione.stato === 'senza_organizzazione') redirect('/onboarding')

  const org = sessione.organizzazione.id
  const supabase = await clientServer()

  const [passato, { data: apprese }] = await Promise.all([
    proposteDalPassato(org),
    supabase
      .from('learning_proposals')
      .select('id, tipo, descrizione, occorrenze, esempi, stato')
      .eq('organization_id', org)
      .eq('stato', 'proposta')
      .order('created_at', { ascending: false })
      .limit(20),
  ])

  return (
    <main className="mx-auto w-full max-w-[900px] px-5 py-8 md:px-8">
      <header>
        <h1 className="text-page font-medium">Impara</h1>
        <p className="mt-1 max-w-[56ch] text-base text-ink-2">
          Fasterday guarda i tuoi preventivi e le tue correzioni e propone. Niente viene applicato
          senza il tuo ok.
        </p>
      </header>

      <section className="mt-6">
        <h2 className="text-card font-medium">Dal tuo passato</h2>
        <p className="text-meta text-ink-3">Ricavato dai preventivi già inviati</p>

        <div className="mt-3 flex flex-col gap-2">
          {passato.length === 0 ? (
            <Card>
              <CardContent className="p-5">
                <p className="text-meta text-ink-2">
                  Ancora niente da imparare: servono almeno due preventivi inviati.
                </p>
              </CardContent>
            </Card>
          ) : (
            passato.map((proposta) => (
              <Card key={proposta.chiave}>
                <CardContent className="flex flex-wrap items-center gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-card font-medium">{proposta.titolo}</p>
                    <p className="mt-1 text-meta text-ink-2">{proposta.descrizione}</p>
                    <p className="mt-1 text-meta text-ink-3">fonte: {proposta.fonte}</p>
                  </div>
                  <form
                    action={async () => {
                      'use server'
                      await accettaPropostaPassato({
                        tipo: proposta.tipo,
                        payload: proposta.payload,
                      })
                    }}
                  >
                    <button
                      type="submit"
                      className="inline-flex h-9 items-center rounded-pill bg-ink px-4 text-meta font-medium text-surface"
                    >
                      Accetta
                    </button>
                  </form>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </section>

      <section className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-card font-medium">Dalle tue correzioni</h2>
            <p className="text-meta text-ink-3">
              Stessa modifica almeno tre volte → diventa una proposta
            </p>
          </div>
          <form
            action={async () => {
              'use server'
              await analizzaCorrezioni()
            }}
          >
            <button
              type="submit"
              className="inline-flex h-9 items-center rounded-pill border border-line bg-surface px-4 text-meta text-ink"
            >
              Cerca schemi
            </button>
          </form>
        </div>

        <div className="mt-3 flex flex-col gap-2">
          {(apprese ?? []).length === 0 ? (
            <p className="rounded-card border border-line bg-surface p-4 text-meta text-ink-2">
              Nessuna proposta: continua a lavorare, Fasterday guarda.
            </p>
          ) : (
            (apprese ?? []).map((proposta) => (
              <Card key={proposta.id}>
                <CardContent className="flex flex-wrap items-center gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-meta text-ink">{proposta.descrizione}</p>
                    <p className="mt-1 text-meta text-ink-3">
                      {proposta.occorrenze} correzioni simili
                    </p>
                  </div>
                  <form
                    action={async () => {
                      'use server'
                      await decidiProposta(proposta.id, true)
                    }}
                  >
                    <button
                      type="submit"
                      className="inline-flex h-9 items-center rounded-pill bg-ink px-4 text-meta font-medium text-surface"
                    >
                      Accetta
                    </button>
                  </form>
                  <form
                    action={async () => {
                      'use server'
                      await decidiProposta(proposta.id, false)
                    }}
                  >
                    <button
                      type="submit"
                      className="inline-flex h-9 items-center rounded-pill border border-line px-4 text-meta text-ink-2"
                    >
                      Non ora
                    </button>
                  </form>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </section>
    </main>
  )
}
