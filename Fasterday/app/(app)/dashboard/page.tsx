import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { Card, CardContent } from '@/components/ui/card'
import { sessioneCorrente } from '@/lib/auth/sessione'
import { metriche } from '@/lib/db/metriche'
import { formattaEuro } from '@/lib/format'

export const metadata: Metadata = { title: 'Dashboard · Fasterday' }

const PERIODI = [
  { giorni: 30, etichetta: '30 giorni' },
  { giorni: 90, etichetta: '90 giorni' },
  { giorni: 365, etichetta: '12 mesi' },
]

export default async function PaginaDashboard({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string }>
}) {
  const sessione = await sessioneCorrente()
  if (sessione.stato === 'anonimo') redirect('/login')
  if (sessione.stato === 'senza_organizzazione') redirect('/onboarding')

  const parametri = await searchParams
  const giorni = PERIODI.some((periodo) => periodo.giorni === Number(parametri.periodo))
    ? Number(parametri.periodo)
    : 30

  const dati = await metriche(sessione.organizzazione.id, giorni)
  const massimo = Math.max(1, ...dati.serieGiornaliera.map((punto) => punto.preventivi))

  const schede = [
    {
      titolo: 'Offerte aperte',
      valore: formattaEuro(dati.offerteAperteCents),
      nota: 'trattative non ancora chiuse',
    },
    {
      titolo: 'Tasso di accettazione',
      valore: dati.tassoAccettazione === null ? '—' : `${Math.round(dati.tassoAccettazione * 100)}%`,
      nota: 'sui preventivi chiusi nel periodo',
    },
    {
      titolo: 'Tempo medio di risposta',
      valore:
        dati.tempoMedioRispostaOre === null
          ? '—'
          : `${dati.tempoMedioRispostaOre.toFixed(1)} h`,
      nota: 'dalla creazione all’invio',
    },
    {
      titolo: 'Preventivi preparati',
      valore: String(dati.preventiviPreparati),
      nota: 'nel periodo scelto',
    },
    {
      titolo: 'Recuperati dai follow-up',
      valore: formattaEuro(dati.recuperatiCents),
      nota: 'accettati dopo un richiamo',
    },
    {
      titolo: 'Sotto soglia di margine',
      valore: String(dati.sottoMargine),
      nota: 'margine sotto il 15%',
    },
  ]

  return (
    <main className="mx-auto w-full max-w-[1100px] px-5 py-8 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-page font-medium">Dashboard</h1>
          <p className="mt-1 max-w-[56ch] text-base text-ink-2">
            Come sta andando il reparto. Numeri dai tuoi dati, non stime.
          </p>
        </div>
        <nav className="flex items-center gap-1 rounded-pill border border-line bg-surface p-1">
          {PERIODI.map((periodo) => (
            <Link
              key={periodo.giorni}
              href={`/dashboard?periodo=${periodo.giorni}`}
              className={`rounded-pill px-3 py-1 text-meta ${
                periodo.giorni === giorni ? 'bg-ink text-surface' : 'text-ink-2'
              }`}
            >
              {periodo.etichetta}
            </Link>
          ))}
        </nav>
      </header>

      <section className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {schede.map((scheda) => (
          <Card key={scheda.titolo}>
            <CardContent className="flex flex-col gap-1 p-5">
              <span className="text-meta text-ink-2">{scheda.titolo}</span>
              <span className="tabular text-hero font-medium">{scheda.valore}</span>
              <span className="text-meta text-ink-3">{scheda.nota}</span>
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="mt-8 grid gap-3 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardContent className="p-5">
            <h2 className="text-card font-medium">Preventivi preparati</h2>
            <p className="text-meta text-ink-3">Un elemento per giorno</p>
            <div className="mt-4 flex h-40 items-end gap-1">
              {dati.serieGiornaliera.length === 0 ? (
                <p className="text-meta text-ink-3">Nessun preventivo nel periodo.</p>
              ) : (
                dati.serieGiornaliera.map((punto) => (
                  <div
                    key={punto.giorno}
                    className="flex-1 rounded-t-[3px] bg-ink/80"
                    style={{ height: `${Math.max(4, (punto.preventivi / massimo) * 100)}%` }}
                    title={`${punto.giorno}: ${punto.preventivi}`}
                  />
                ))
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <h2 className="text-card font-medium">Perché perdiamo</h2>
            <p className="text-meta text-ink-3">Motivi indicati nel periodo</p>
            <ul className="mt-3 flex flex-col gap-2">
              {dati.perse.length === 0 ? (
                <li className="text-meta text-ink-3">Nessuna trattativa persa: buon segno.</li>
              ) : (
                dati.perse.map((voce) => (
                  <li key={voce.motivo} className="flex items-center justify-between gap-3 text-base">
                    <span className="min-w-0 flex-1 truncate">{voce.motivo}</span>
                    <span className="tabular text-meta text-ink-2">{voce.quante}</span>
                  </li>
                ))
              )}
            </ul>
          </CardContent>
        </Card>
      </section>
    </main>
  )
}
