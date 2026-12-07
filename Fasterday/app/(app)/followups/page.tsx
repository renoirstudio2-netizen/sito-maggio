import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { Card, CardContent } from '@/components/ui/card'
import { Chip } from '@/components/ui/chip'
import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'
import { daQuanto, formattaData } from '@/lib/format'

import { approvaFollowup, approvaTutti, saltaFollowup } from './actions'

export const metadata: Metadata = { title: 'Follow-up · Fasterday' }

export default async function PaginaFollowup() {
  const sessione = await sessioneCorrente()
  if (sessione.stato === 'anonimo') redirect('/login')
  if (sessione.stato === 'senza_organizzazione') redirect('/onboarding')

  const supabase = await clientServer()
  const org = sessione.organizzazione.id

  const { data } = await supabase
    .from('followups')
    .select('id, quote_id, due_at, draft_body, status')
    .eq('organization_id', org)
    .eq('status', 'pending')
    .order('due_at')
    .limit(50)

  const followup = data ?? []

  // Numeri della fascia alta: quanti aspettano, quanti sono partiti, quanti hanno
  // riportato il cliente al tavolo (preventivo accettato dopo un richiamo).
  const { data: inviati } = await supabase
    .from('followups')
    .select('quote_id')
    .eq('organization_id', org)
    .eq('status', 'sent')

  const quoteInviati = Array.from(new Set((inviati ?? []).map((voce) => voce.quote_id)))

  const { count: recuperati } = quoteInviati.length
    ? await supabase
        .from('quotes')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', org)
        .eq('status', 'accepted')
        .in('id', quoteInviati)
    : { count: 0 }

  const pronti = followup.filter(
    (voce) => Boolean(voce.draft_body) && new Date(voce.due_at).getTime() <= Date.now(),
  )

  const preventivi = new Map<string, { version: number; cliente: string | null }>()
  if (followup.length) {
    const { data: quotes } = await supabase
      .from('quotes')
      .select('id, version, opportunity_id')
      .in(
        'id',
        followup.map((voce) => voce.quote_id),
      )

    for (const quote of quotes ?? []) {
      const { data: opportunita } = await supabase
        .from('opportunities')
        .select('customer_id')
        .eq('id', quote.opportunity_id)
        .maybeSingle()

      const { data: cliente } = opportunita?.customer_id
        ? await supabase.from('customers').select('name').eq('id', opportunita.customer_id).maybeSingle()
        : { data: null }

      preventivi.set(quote.id, { version: quote.version, cliente: cliente?.name ?? null })
    }
  }

  return (
    <main className="mx-auto w-full max-w-[900px] px-5 py-8 md:px-8">
      <header>
        <h1 className="text-page font-medium">Follow-up</h1>
        <p className="mt-1 max-w-[56ch] text-base text-ink-2">
          Niente parte da solo: ogni messaggio aspetta il tuo ok. Se il cliente risponde, il
          follow-up si chiude da sé.
        </p>
      </header>

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="flex flex-col gap-1 p-4">
            <span className="text-meta text-ink-2">In attesa del tuo ok</span>
            <span className="tabular text-hero font-medium">{followup.length}</span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex flex-col gap-1 p-4">
            <span className="text-meta text-ink-2">Già inviati</span>
            <span className="tabular text-hero font-medium">{quoteInviati.length}</span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex flex-col gap-1 p-4">
            <span className="text-meta text-ink-2">Recuperati</span>
            <span className="tabular text-hero font-medium">{recuperati ?? 0}</span>
            <span className="text-meta text-ink-3">preventivi accettati dopo un richiamo</span>
          </CardContent>
        </Card>
      </div>

      {pronti.length > 1 ? (
        <form
          action={async () => {
            'use server'
            await approvaTutti(pronti.map((voce) => voce.id))
          }}
          className="mt-4"
        >
          <button
            type="submit"
            className="inline-flex h-9 items-center rounded-pill bg-ink px-4 text-meta font-medium text-surface transition hover:bg-ink/90"
          >
            Approva e invia i {pronti.length} pronti
          </button>
        </form>
      ) : null}

      <div className="mt-5 flex flex-col gap-3">
        {followup.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-start gap-2 p-6">
              <p className="text-card font-medium">Nessun follow-up in attesa</p>
              <p className="max-w-[52ch] text-meta text-ink-2">
                Appena invii un preventivo pianifichiamo i richiami a 3 e 7 giorni. Li trovi qui,
                con il testo già scritto.
              </p>
              <Link href="/quotes" className="text-meta text-ink underline decoration-ink-3 underline-offset-2">
                Vai ai preventivi
              </Link>
            </CardContent>
          </Card>
        ) : (
          followup.map((voce) => {
            const info = preventivi.get(voce.quote_id)
            const scaduto = new Date(voce.due_at).getTime() <= Date.now()

            return (
              <Card key={voce.id}>
                <CardContent className="flex flex-col gap-3 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="min-w-0 flex-1 truncate text-card font-medium">
                      Preventivo v{info?.version ?? 1}
                      {info?.cliente ? ` · ${info.cliente}` : ''}
                    </p>
                    <Chip tono={scaduto ? 'attenzione' : 'neutro'} punto>
                      {scaduto ? 'da inviare' : `previsto ${formattaData(voce.due_at)}`}
                    </Chip>
                    <span className="text-meta text-ink-3">{daQuanto(voce.due_at)}</span>
                  </div>

                  <p className="whitespace-pre-wrap rounded-input bg-ink/[0.04] p-3 text-meta leading-relaxed text-ink">
                    {voce.draft_body ?? 'Testo in preparazione: il cron lo scrive quando arriva il giorno.'}
                  </p>

                  <div className="flex flex-wrap items-center gap-2">
                    <form
                      action={async () => {
                        'use server'
                        await approvaFollowup(voce.id)
                      }}
                    >
                      <button
                        type="submit"
                        disabled={!voce.draft_body}
                        className="inline-flex h-9 items-center rounded-pill bg-ink px-4 text-meta font-medium text-surface transition hover:bg-ink/90 disabled:opacity-40"
                      >
                        Approva e invia
                      </button>
                    </form>
                    <form
                      action={async () => {
                        'use server'
                        await saltaFollowup(voce.id)
                      }}
                    >
                      <button
                        type="submit"
                        className="inline-flex h-9 items-center rounded-pill border border-line bg-surface px-4 text-meta font-medium text-ink-2 transition hover:bg-ink/[0.03]"
                      >
                        Salta
                      </button>
                    </form>
                    <Link
                      href={`/quotes/${voce.quote_id}`}
                      className="text-meta text-ink-2 underline decoration-ink-3 underline-offset-2"
                    >
                      Apri preventivo
                    </Link>
                  </div>
                </CardContent>
              </Card>
            )
          })
        )}
      </div>
    </main>
  )
}
