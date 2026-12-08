import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { Card, CardContent } from '@/components/ui/card'
import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'
import { formattaEuro } from '@/lib/format'

export const metadata: Metadata = { title: 'Clienti · Fasterday' }

const GIORNI_RAFFREDDAMENTO = 45
const GIORNI_DORMIENTE = 90
const GIORNI_FERMO_PREVENTIVO = 5

type Salute = 'Attivo' | 'Si sta raffreddando' | 'Dormiente' | 'A rischio'

export default async function PaginaClienti({
  searchParams,
}: {
  searchParams: Promise<{ segmento?: string }>
}) {
  const sessione = await sessioneCorrente()
  if (sessione.stato === 'anonimo') redirect('/login')
  if (sessione.stato === 'senza_organizzazione') redirect('/onboarding')

  const supabase = await clientServer()
  const org = sessione.organizzazione.id
  const parametri = await searchParams

  const [{ data: clienti }, { data: opportunita }, { data: richieste }] = await Promise.all([
    supabase.from('customers').select('id, name, email, domain').eq('organization_id', org).limit(300),
    supabase
      .from('opportunities')
      .select('id, customer_id, stage, value_cents, updated_at')
      .eq('organization_id', org),
    supabase
      .from('requests')
      .select('customer_id, received_at')
      .eq('organization_id', org)
      .order('received_at', { ascending: false })
      .limit(1000),
  ])

  const opportunitaId = (opportunita ?? []).map((voce) => voce.id)
  const { data: preventivi } = opportunitaId.length
    ? await supabase
        .from('quotes')
        .select('id, opportunity_id, status, total_cents, sent_at')
        .in('opportunity_id', opportunitaId)
    : { data: [] as Array<{ id: string; opportunity_id: string; status: string; total_cents: number; sent_at: string | null }> }

  const perCliente = new Map<string, Array<(typeof opportunita extends null ? never : NonNullable<typeof opportunita>[number])>>()
  for (const voce of opportunita ?? []) {
    if (!voce.customer_id) continue
    const elenco = perCliente.get(voce.customer_id) ?? []
    elenco.push(voce)
    perCliente.set(voce.customer_id, elenco)
  }

  const ultimoContatto = new Map<string, string>()
  for (const richiesta of richieste ?? []) {
    if (!richiesta.customer_id) continue
    if (!ultimoContatto.has(richiesta.customer_id)) {
      ultimoContatto.set(richiesta.customer_id, richiesta.received_at)
    }
  }

  const righe = (clienti ?? []).map((cliente) => {
    const sue = perCliente.get(cliente.id) ?? []
    const ids = new Set(sue.map((voce) => voce.id))
    const suoi = (preventivi ?? []).filter((voce) => ids.has(voce.opportunity_id))

    const aperte = sue.filter((voce) => voce.stage !== 'won' && voce.stage !== 'lost')
    const valoreAperto = aperte.reduce((somma, voce) => somma + (voce.value_cents ?? 0), 0)
    const accettati = suoi.filter((voce) => voce.status === 'accepted')
    const storico = accettati.reduce((somma, voce) => somma + (voce.total_cents ?? 0), 0)
    const chiusi = suoi.filter((voce) => ['accepted', 'rejected', 'expired'].includes(voce.status))
    const tasso = chiusi.length ? accettati.length / chiusi.length : null

    const contatto = ultimoContatto.get(cliente.id)
    const giorniContatto = contatto
      ? Math.floor((Date.now() - new Date(contatto).getTime()) / 86_400_000)
      : null

    const preventivoFermo = suoi.some(
      (voce) =>
        voce.status === 'sent' &&
        voce.sent_at !== null &&
        Date.now() - new Date(voce.sent_at).getTime() > GIORNI_FERMO_PREVENTIVO * 86_400_000,
    )

    let salute: Salute = 'Attivo'
    if (preventivoFermo && aperte.length > 0) salute = 'A rischio'
    else if (giorniContatto !== null && giorniContatto > GIORNI_DORMIENTE) salute = 'Dormiente'
    else if (giorniContatto !== null && giorniContatto > GIORNI_RAFFREDDAMENTO)
      salute = 'Si sta raffreddando'

    return { cliente, aperte: aperte.length, valoreAperto, storico, tasso, giorniContatto, salute }
  })

  const segmento = parametri.segmento ?? 'tutti'
  const filtrati = righe.filter((riga) => {
    if (segmento === 'riattivare') return riga.salute === 'Dormiente'
    if (segmento === 'rischio') return riga.salute === 'A rischio'
    if (segmento === 'attivi') return riga.salute === 'Attivo'
    return true
  })

  const top = [...righe]
    .sort((a, b) => b.storico - a.storico)
    .slice(0, 3)
    .map((riga) => riga.cliente.id)

  const SEGMENTI = [
    { id: 'tutti', etichetta: 'Tutti' },
    { id: 'rischio', etichetta: 'A rischio' },
    { id: 'riattivare', etichetta: 'Da riattivare' },
    { id: 'attivi', etichetta: 'Attivi' },
  ]

  return (
    <main className="mx-auto w-full max-w-[1100px] px-5 py-8 md:px-8">
      <header>
        <h1 className="text-page font-medium">Radar clienti</h1>
        <p className="mt-1 max-w-[56ch] text-base text-ink-2">
          Ricostruito da posta e preventivi: cosa hanno aperto, quanto vale, se si stanno
          raffreddando.
        </p>
      </header>

      <nav className="mt-5 flex flex-wrap items-center gap-1.5">
        {SEGMENTI.map((voce) => (
          <Link
            key={voce.id}
            href={voce.id === 'tutti' ? '/customers' : `/customers?segmento=${voce.id}`}
            className={`rounded-pill px-3 py-1 text-meta ${
              segmento === voce.id
                ? 'bg-ink text-surface'
                : 'border border-line bg-surface text-ink-2'
            }`}
          >
            {voce.etichetta}
          </Link>
        ))}
      </nav>

      <div className="mt-4 flex flex-col gap-2">
        {filtrati.length === 0 ? (
          <Card>
            <CardContent className="p-6">
              <p className="text-card font-medium">Nessun cliente in questo segmento</p>
              <p className="mt-1 max-w-[52ch] text-meta text-ink-2">
                Compaiono qui appena arriva una richiesta o colleghi la casella.
              </p>
            </CardContent>
          </Card>
        ) : (
          filtrati.map((riga) => (
            <Card key={riga.cliente.id}>
              <CardContent className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-card font-medium">
                    {riga.cliente.name}
                    {top.includes(riga.cliente.id) ? (
                      <span className="ml-2 rounded-pill bg-ink/[0.06] px-2 py-0.5 text-meta text-ink-2">
                        top
                      </span>
                    ) : null}
                  </p>
                  <p className="text-meta text-ink-3">
                    {riga.cliente.email ?? riga.cliente.domain ?? 'senza contatti'}
                    {riga.giorniContatto !== null
                      ? ` · ultimo contatto ${riga.giorniContatto}g fa`
                      : ' · nessun contatto'}
                  </p>
                </div>

                <span className="tabular text-meta text-ink-2">
                  {riga.aperte} aperte · {formattaEuro(riga.valoreAperto)}
                </span>
                <span className="tabular text-meta text-ink-3">
                  storico {formattaEuro(riga.storico)}
                </span>
                <span className="tabular text-meta text-ink-3">
                  {riga.tasso === null ? '—' : `${Math.round(riga.tasso * 100)}%`}
                </span>

                <span
                  className={`rounded-pill px-2 py-0.5 text-meta ${
                    riga.salute === 'A rischio'
                      ? 'bg-[#FF3B30]/10 text-[#CE0B00]'
                      : riga.salute === 'Dormiente'
                        ? 'bg-ink/[0.06] text-ink-2'
                        : riga.salute === 'Si sta raffreddando'
                          ? 'bg-[#FF9500]/12 text-[#9E5C00]'
                          : 'bg-[#34C759]/12 text-[#207B37]'
                  }`}
                >
                  {riga.salute}
                </span>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </main>
  )
}
