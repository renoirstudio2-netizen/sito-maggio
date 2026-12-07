import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Chip } from '@/components/ui/chip'
import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'
import { formattaEuro } from '@/lib/format'

export const metadata: Metadata = { title: 'Preventivi · Fasterday' }

export default async function PaginaPreventivi() {
  const sessione = await sessioneCorrente()
  if (sessione.stato === 'anonimo') redirect('/login')
  if (sessione.stato === 'senza_organizzazione') redirect('/onboarding')

  const supabase = await clientServer()
  const { data } = await supabase
    .from('quotes')
    .select('id, version, status, traffic_light, total_cents, margin_bps, created_at')
    .eq('organization_id', sessione.organizzazione.id)
    .order('created_at', { ascending: false })
    .limit(100)

  const preventivi = data ?? []

  return (
    <main className="mx-auto w-full max-w-[1100px] px-5 py-8 md:px-8">
      <header>
        <h1 className="text-page font-medium">Preventivi</h1>
        <p className="mt-1 max-w-[56ch] text-base text-ink-2">
          Righe, fonti e margine sotto controllo. Si approva qui, e solo qui.
        </p>
      </header>

      <div className="mt-5 flex flex-col gap-2">
        {preventivi.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-start gap-2 p-6">
              <p className="text-card font-medium">Nessun preventivo</p>
              <p className="max-w-[52ch] text-meta text-ink-2">
                Prima leggi una richiesta con l&apos;AI, poi premi «Prepara preventivo»: il motore
                calcola righe, margine e semaforo.
              </p>
              <Link href="/requests" className="text-meta text-ink underline decoration-ink-3 underline-offset-2">
                Vai alle richieste
              </Link>
            </CardContent>
          </Card>
        ) : (
          preventivi.map((preventivo) => (
            <Card key={preventivo.id}>
              <CardContent className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="text-card font-medium">Preventivo v{preventivo.version}</p>
                  <p className="text-meta text-ink-3">
                    {formattaEuro(preventivo.total_cents)} · margine{' '}
                    {preventivo.margin_bps !== null
                      ? `${Math.round(preventivo.margin_bps / 100)}%`
                      : '—'}
                  </p>
                </div>
                <Badge
                  semaforo={
                    preventivo.traffic_light === 'green'
                      ? 'verde'
                      : preventivo.traffic_light === 'yellow'
                        ? 'giallo'
                        : 'rosso'
                  }
                />
                <Chip tono="neutro">{preventivo.status}</Chip>
                <Link
                  href={`/quotes/${preventivo.id}`}
                  className="inline-flex h-9 items-center rounded-pill bg-ink px-4 text-meta font-medium text-surface"
                >
                  Apri
                </Link>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </main>
  )
}
