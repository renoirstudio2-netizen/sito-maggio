import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { Card, CardContent } from '@/components/ui/card'
import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'

export const metadata: Metadata = { title: 'Valutazione · Fasterday' }

/**
 * P14 · Valutazione di precisione.
 * Mostra i casi scritti a mano e gli ultimi esiti. Il lancio è un pulsante:
 * la pipeline gira davvero, con i prezzi del motore.
 */
export default async function PaginaEval() {
  const sessione = await sessioneCorrente()
  if (sessione.stato === 'anonimo') redirect('/login')
  if (sessione.stato === 'senza_organizzazione') redirect('/onboarding')
  if (sessione.ruolo !== 'owner') {
    return (
      <main className="mx-auto w-full max-w-[900px] px-5 py-8 md:px-8">
        <h1 className="text-page font-medium">Valutazione</h1>
        <p className="mt-1 text-base text-ink-2">Solo il titolare può lanciare la valutazione.</p>
      </main>
    )
  }

  const supabase = await clientServer()
  const org = sessione.organizzazione.id

  const [{ count: casi }, { data: esiti }] = await Promise.all([
    supabase
      .from('eval_cases')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', org),
    supabase
      .from('eval_runs')
      .select('id, prompt_version, casi, metriche, superate, created_at')
      .eq('organization_id', org)
      .order('created_at', { ascending: false })
      .limit(10),
  ])

  return (
    <main className="mx-auto w-full max-w-[900px] px-5 py-8 md:px-8">
      <header>
        <h1 className="text-page font-medium">Valutazione di precisione</h1>
        <p className="mt-1 max-w-[60ch] text-base text-ink-2">
          Esegue estrazione, abbinamento, prezzi e semaforo sui casi scritti a mano. Soglie: falsi
          verdi ≤ 1%, abbinamento ≥ 95%, prezzo esatto 100% sulle righe verdi.
        </p>
      </header>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <form action="/api/eval" method="post">
          <button
            type="submit"
            className="inline-flex h-9 items-center rounded-pill bg-ink px-4 text-meta font-medium text-surface"
          >
            Esegui valutazione
          </button>
        </form>
        <span className="text-meta text-ink-2">{casi ?? 0} casi in archivio</span>
        <code className="rounded-input bg-ink/[0.04] px-2 py-1 text-meta text-ink-2">
          npm run eval
        </code>
      </div>

      <section className="mt-6 flex flex-col gap-2">
        {(esiti ?? []).length === 0 ? (
          <Card>
            <CardContent className="p-6">
              <p className="text-card font-medium">Nessuna valutazione ancora</p>
              <p className="mt-1 max-w-[52ch] text-meta text-ink-2">
                Aggiungi i casi reali (input e risposta corretta) e lancia la prima: senza casi la
                valutazione non ha senso.
              </p>
            </CardContent>
          </Card>
        ) : (
          (esiti ?? []).map((esito) => {
            const metriche = (esito.metriche ?? {}) as Record<string, number>
            return (
              <Card key={esito.id}>
                <CardContent className="flex flex-wrap items-center gap-4 p-4">
                  <span className="text-meta text-ink-2">
                    {new Date(esito.created_at).toLocaleString('it-IT')}
                  </span>
                  <span className="text-meta text-ink-3">{esito.casi} casi</span>
                  <span className="tabular text-meta">
                    campi {Math.round((metriche.campi ?? 0) * 100)}%
                  </span>
                  <span className="tabular text-meta">
                    abbinamento {Math.round((metriche.abbinamento ?? 0) * 100)}%
                  </span>
                  <span className="tabular text-meta">
                    prezzo {Math.round((metriche.prezzoEsatto ?? 0) * 100)}%
                  </span>
                  <span
                    className={`ml-auto rounded-pill px-2 py-0.5 text-meta ${
                      esito.superate
                        ? 'bg-[#34C759]/12 text-[#207B37]'
                        : 'bg-[#FF3B30]/10 text-[#CE0B00]'
                    }`}
                  >
                    {esito.superate ? 'soglie rispettate' : 'sotto soglia'}
                  </span>
                </CardContent>
              </Card>
            )
          })
        )}
      </section>
    </main>
  )
}
