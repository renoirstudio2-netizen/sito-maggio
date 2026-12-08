import Link from 'next/link'
import { ArrowRight, Inbox, MailCheck, FileText, Wallet } from 'lucide-react'

import { CronologiaChat } from '@/components/chat/cronologia'
import { PromptBox } from '@/components/app/prompt-box'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Chip } from '@/components/ui/chip'
import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'
import { riepilogoHome } from '@/lib/db/query-home'
import { daQuanto, formattaEuro } from '@/lib/format'

function saluto(adesso: Date) {
  const ora = Number(
    new Intl.DateTimeFormat('it-IT', { hour: 'numeric', hour12: false, timeZone: 'Europe/Rome' }).format(
      adesso,
    ),
  )
  if (ora < 13) return 'Buongiorno'
  if (ora < 18) return 'Buon pomeriggio'
  return 'Buonasera'
}

export default async function Home() {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return null

  const supabase = await clientServer()
  const { data: conversazioni } = await supabase
    .from('conversations')
    .select('id, title, pinned, updated_at')
    .eq('user_id', sessione.utente.id)
    .order('pinned', { ascending: false })
    .order('updated_at', { ascending: false })
    .limit(30)

  const riepilogo = await riepilogoHome(sessione.organizzazione.id)
  // Il saluto usa il nome dato in onboarding; se manca, la parte prima della chiocciola.
  const nome = sessione.utente.nome ?? (sessione.utente.email ?? '').split('@')[0]

  const schede = [
    {
      titolo: 'Nuove richieste',
      valore: String(riepilogo.nuoveRichieste),
      href: '/requests',
      icona: Inbox,
      nota: 'Da leggere oggi',
    },
    {
      titolo: 'Preventivi da approvare',
      valore: String(riepilogo.preventiviDaApprovare),
      href: '/quotes',
      icona: FileText,
      nota: 'Pronti, aspettano te',
    },
    {
      titolo: 'Follow-up da inviare',
      valore: String(riepilogo.followupDaInviare),
      href: '/followups',
      icona: MailCheck,
      nota: 'Bozze pronte',
    },
    {
      titolo: 'Offerte aperte',
      valore: formattaEuro(riepilogo.offerteAperteCents),
      href: '/pipeline',
      icona: Wallet,
      nota: 'Pipeline attiva',
    },
  ]

  return (
    <main className="mx-auto w-full max-w-[1100px] px-5 py-8 md:px-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-hero font-medium">
            {saluto(new Date())}, {nome}
          </h1>
          <p className="text-hero font-medium text-ink-3">
            Ecco cosa succede oggi nel tuo reparto commerciale
          </p>
        </div>
        {sessione.stato === 'ok' ? (
          <CronologiaChat conversazioni={conversazioni ?? []} />
        ) : null}
      </header>

      <div className="mt-7">
        <PromptBox />
      </div>

      <section className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {schede.map((scheda) => {
          const Icona = scheda.icona
          return (
            <Link key={scheda.titolo} href={scheda.href} className="group">
              <Card className="h-full transition group-hover:bg-white/80">
                <CardContent className="flex flex-col gap-3 p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-meta text-ink-2">{scheda.titolo}</span>
                    <Icona size={16} strokeWidth={1.5} className="text-ink-3" aria-hidden />
                  </div>
                  <p className="tabular text-hero font-medium">{scheda.valore}</p>
                  <span className="text-meta text-ink-3">{scheda.nota}</span>
                </CardContent>
              </Card>
            </Link>
          )
        })}
      </section>

      <section className="mt-8">
        <div className="flex items-center justify-between">
          <h2 className="text-page font-medium">Da fare ora</h2>
          <span className="text-meta text-ink-3">Ordinato per valore e urgenza</span>
        </div>

        <div className="mt-3 flex flex-col gap-2">
          {riepilogo.daFare.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-start gap-2 p-6">
                <p className="text-card font-medium">Niente in sospeso</p>
                <p className="max-w-[52ch] text-meta text-ink-2">
                  Quando arriva una richiesta la trovi qui, con il preventivo già impostato. Nel
                  frattempo puoi caricare il listino o inoltrare una email di prova.
                </p>
                <Link
                  href="/knowledge"
                  className="mt-1 inline-flex items-center gap-1.5 text-meta text-ink underline decoration-ink-3 underline-offset-2"
                >
                  Vai alla memoria aziendale
                  <ArrowRight size={14} strokeWidth={1.5} aria-hidden />
                </Link>
              </CardContent>
            </Card>
          ) : (
            riepilogo.daFare.map((voce) => (
              <Card key={`${voce.tipo}-${voce.id}`}>
                <CardContent className="flex flex-wrap items-center gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-card font-medium">{voce.titolo}</p>
                    <p className="mt-0.5 text-meta text-ink-2">{voce.dettaglio}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    {voce.valoreCents > 0 ? (
                      <span className="tabular text-base">{formattaEuro(voce.valoreCents)}</span>
                    ) : null}
                    <Chip tono="neutro">{daQuanto(voce.quando)}</Chip>
                    {voce.tipo === 'preventivo' ? <Badge semaforo="giallo" /> : null}
                    <Link
                      href={voce.href}
                      className="inline-flex h-9 items-center gap-1.5 rounded-pill bg-ink px-4 text-meta font-medium text-surface transition hover:bg-ink/90"
                    >
                      Apri
                      <ArrowRight size={14} strokeWidth={1.5} aria-hidden />
                    </Link>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </section>
    </main>
  )
}
