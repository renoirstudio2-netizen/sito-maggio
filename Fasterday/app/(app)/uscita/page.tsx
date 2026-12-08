import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { Card, CardContent } from '@/components/ui/card'
import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'
import { formattaEuro } from '@/lib/format'

import { cambiaStatoSequenza, creaSequenzaStandard, iscriviPreventiviInviati } from './actions'

export const metadata: Metadata = { title: 'Uscita · Fasterday' }

const SCHEDE = [
  { id: 'sequenze', etichetta: 'Sequenze' },
  { id: 'coda', etichetta: 'Coda' },
  { id: 'risposte', etichetta: 'Risposte' },
  { id: 'statistiche', etichetta: 'Statistiche' },
]

export default async function PaginaUscita({
  searchParams,
}: {
  searchParams: Promise<{ scheda?: string }>
}) {
  const sessione = await sessioneCorrente()
  if (sessione.stato === 'anonimo') redirect('/login')
  if (sessione.stato === 'senza_organizzazione') redirect('/onboarding')

  const supabase = await clientServer()
  const org = sessione.organizzazione.id
  const parametri = await searchParams
  const scheda = SCHEDE.some((voce) => voce.id === parametri.scheda) ? parametri.scheda : 'sequenze'

  const [{ data: sequenze }, { data: iscrizioni }, { data: risposte }] = await Promise.all([
    supabase
      .from('sequences')
      .select('id, name, active, approval_mode, daily_limit')
      .eq('organization_id', org),
    supabase
      .from('sequence_enrollments')
      .select('id, sequence_id, quote_id, step, status, next_at')
      .eq('organization_id', org)
      .order('next_at')
      .limit(100),
    supabase
      .from('quotes')
      .select('id, version, total_cents, status')
      .eq('organization_id', org)
      .in('status', ['accepted', 'rejected'])
      .limit(50),
  ])

  const passi = await supabase
    .from('sequence_steps')
    .select('sequence_id, position, delay_days, body')
    .in('sequence_id', (sequenze ?? []).map((voce) => voce.id))
    .order('position')

  const attive = (iscrizioni ?? []).filter((voce) => voce.status === 'attivo')
  const accettati = (risposte ?? []).filter((voce) => voce.status === 'accepted')
  const recuperati = accettati.reduce((somma, voce) => somma + (voce.total_cents ?? 0), 0)
  const inviati = (iscrizioni ?? []).filter((voce) => voce.step > 0).length
  const tassoRisposta = inviati ? Math.min(1, accettati.length / inviati) : 0

  return (
    <main className="mx-auto w-full max-w-[1100px] px-5 py-8 md:px-8">
      <header>
        <h1 className="text-page font-medium">Uscita</h1>
        <p className="mt-1 max-w-[56ch] text-base text-ink-2">
          Richiami per chi ha già un preventivo. Niente invii a freddo: qui si parla solo con chi
          ha ricevuto un&apos;offerta.
        </p>
      </header>

      <nav className="mt-5 flex flex-wrap items-center gap-1.5">
        {SCHEDE.map((voce) => (
          <Link
            key={voce.id}
            href={`/uscita?scheda=${voce.id}`}
            className={`rounded-pill px-3 py-1 text-meta ${
              scheda === voce.id ? 'bg-ink text-surface' : 'border border-line bg-surface text-ink-2'
            }`}
          >
            {voce.etichetta}
          </Link>
        ))}
      </nav>


      {scheda === 'sequenze' ? (
        <section className="mt-5 flex flex-col gap-2">
          {(sequenze ?? []).length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-start gap-2 p-6">
                <p className="text-card font-medium">Nessuna sequenza</p>
                <p className="max-w-[52ch] text-meta text-ink-2">
                  Parti dalla sequenza standard: due richiami a 3 e 7 giorni, da approvare uno per
                  uno.
                </p>
                <form
                  action={async () => {
                    await creaSequenzaStandard()
                  }}
                >
                  <button
                    type="submit"
                    className="mt-1 inline-flex h-9 items-center rounded-pill bg-ink px-4 text-meta font-medium text-surface"
                  >
                    Crea la sequenza standard
                  </button>
                </form>
              </CardContent>
            </Card>
          ) : (
            (sequenze ?? []).map((sequenza) => {
              const suoiPassi = (passi.data ?? []).filter(
                (passo) => passo.sequence_id === sequenza.id,
              )
              const iscritti = (iscrizioni ?? []).filter(
                (voce) => voce.sequence_id === sequenza.id,
              )

              return (
                <Card key={sequenza.id}>
                  <CardContent className="flex flex-col gap-3 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="min-w-0 flex-1 truncate text-card font-medium">
                        {sequenza.name}
                      </p>
                      <span className="text-meta text-ink-3">
                        {suoiPassi.length} passi · {iscritti.length} iscritti
                      </span>
                      <form
                        action={async () => {
                          await cambiaStatoSequenza(sequenza.id, !sequenza.active)
                        }}
                      >
                        <button
                          type="submit"
                          className="inline-flex h-8 items-center rounded-pill border border-line px-3 text-meta text-ink-2"
                        >
                          {sequenza.active ? 'Metti in pausa' : 'Riattiva'}
                        </button>
                      </form>
                      <form
                        action={async () => {
                          await iscriviPreventiviInviati(sequenza.id)
                        }}
                      >
                        <button
                          type="submit"
                          className="inline-flex h-8 items-center rounded-pill bg-ink px-3 text-meta font-medium text-surface"
                        >
                          Iscrivi i preventivi inviati
                        </button>
                      </form>
                    </div>

                    <ol className="flex flex-col gap-1">
                      {suoiPassi.map((passo) => (
                        <li
                          key={`${passo.sequence_id}-${passo.position}`}
                          className="text-meta text-ink-2"
                        >
                          <span className="text-ink">Passo {passo.position + 1}</span> · dopo{' '}
                          {passo.delay_days} giorni · {passo.body.slice(0, 90)}…
                        </li>
                      ))}
                    </ol>
                  </CardContent>
                </Card>
              )
            })
          )}
        </section>
      ) : null}

      {scheda === 'coda' ? (
        <section className="mt-5 flex flex-col gap-2">
          {attive.length === 0 ? (
            <p className="rounded-card border border-line bg-surface p-4 text-meta text-ink-2">
              Coda vuota: iscrivi i preventivi inviati da «Sequenze».
            </p>
          ) : (
            attive.map((voce) => (
              <Card key={voce.id}>
                <CardContent className="flex flex-wrap items-center gap-3 p-4 text-meta">
                  <span className="tabular">passo {voce.step + 1}</span>
                  <span className="text-ink-2">preventivo {voce.quote_id.slice(0, 8)}</span>
                  <span className="ml-auto text-ink-3">
                    previsto {voce.next_at ? new Date(voce.next_at).toLocaleDateString('it-IT') : '—'}
                  </span>
                </CardContent>
              </Card>
            ))
          )}
        </section>
      ) : null}

      {scheda === 'risposte' ? (
        <section className="mt-5 flex flex-col gap-2">
          {(risposte ?? []).length === 0 ? (
            <p className="rounded-card border border-line bg-surface p-4 text-meta text-ink-2">
              Nessuna risposta registrata.
            </p>
          ) : (
            (risposte ?? []).map((voce) => (
              <Card key={voce.id}>
                <CardContent className="flex flex-wrap items-center gap-3 p-4 text-meta">
                  <span>preventivo v{voce.version}</span>
                  <span className="tabular">{formattaEuro(voce.total_cents ?? 0)}</span>
                  <span
                    className={`ml-auto rounded-pill px-2 py-0.5 ${
                      voce.status === 'accepted'
                        ? 'bg-[#34C759]/12 text-[#207B37]'
                        : 'bg-[#FF3B30]/10 text-[#CE0B00]'
                    }`}
                  >
                    {voce.status === 'accepted' ? 'accettato' : 'rifiutato'}
                  </span>
                </CardContent>
              </Card>
            ))
          )}
        </section>
      ) : null}

      {scheda === 'statistiche' ? (
        <section className="mt-5 grid gap-3 sm:grid-cols-3">
          {[
            { titolo: 'In coda', valore: String(attive.length) },
            { titolo: 'Tasso di risposta', valore: `${Math.round(tassoRisposta * 100)}%` },
            { titolo: 'Recuperato', valore: formattaEuro(recuperati) },
          ].map((voce) => (
            <Card key={voce.titolo}>
              <CardContent className="flex flex-col gap-1 p-5">
                <span className="text-meta text-ink-2">{voce.titolo}</span>
                <span className="tabular text-hero font-medium">{voce.valore}</span>
              </CardContent>
            </Card>
          ))}
        </section>
      ) : null}
    </main>
  )
}
