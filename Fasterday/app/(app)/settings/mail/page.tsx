import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ShieldCheck } from 'lucide-react'

import { IconaProvider } from '@/components/mail/icona-provider'
import { PulsanteScollega } from '@/components/settings/pulsante-scollega'

import { collegaImap } from './actions'
import { Card, CardContent } from '@/components/ui/card'
import { Chip } from '@/components/ui/chip'
import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'
import { PERMESSI } from '@/lib/mail/connector'
import { formattaDataOra } from '@/lib/format'

export const metadata: Metadata = { title: 'Caselle · Fasterday' }

const PROVIDER = {
  gmail: { nome: 'Gmail', pulsante: 'Collega Gmail', percorso: '/api/mail/oauth/google' },
  graph: { nome: 'Outlook', pulsante: 'Collega Outlook', percorso: '/api/mail/oauth/microsoft' },
  imap: { nome: 'IMAP/SMTP', pulsante: 'Collega altra casella', percorso: '' },
} as const

export default async function PaginaCaselle({
  searchParams,
}: {
  searchParams: Promise<{ collegata?: string; errore?: string }>
}) {
  const sessione = await sessioneCorrente()
  if (sessione.stato === 'anonimo') redirect('/login?da=%2Fsettings%2Fmail')
  if (sessione.stato === 'senza_organizzazione') redirect('/onboarding')

  const { collegata, errore } = await searchParams
  const supabase = await clientServer()

  const { data } = await supabase
    .from('mail_accounts')
    .select('id, provider, email, status, last_sync_at, scopes')
    .eq('organization_id', sessione.organizzazione.id)
    .order('created_at')

  const caselle = data ?? []

  return (
    <main className="mx-auto w-full max-w-[900px] px-5 py-8 md:px-8">
      <header className="flex flex-col gap-1">
        <Link href="/settings" className="text-meta text-ink-3 hover:text-ink">
          ← Impostazioni
        </Link>
        <h1 className="text-page font-medium">Caselle collegate</h1>
        <p className="max-w-[58ch] text-base text-ink-2">
          Fasterday entra nella tua casella e invia da lì: le email ai clienti partono dal tuo
          indirizzo, non da un dominio nostro.
        </p>
      </header>

      {collegata ? (
        <p className="mt-4 rounded-input bg-ok/10 px-3 py-2 text-meta text-ok-ink" role="status">
          Casella {collegata} collegata.
        </p>
      ) : null}
      {errore ? (
        <p className="mt-4 rounded-input bg-stop/10 px-3 py-2 text-meta text-stop-ink" role="alert">
          {errore}
        </p>
      ) : null}

      <section className="mt-6 flex flex-col gap-3">
        <h2 className="text-card font-medium">Le tue caselle</h2>

        {caselle.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-start gap-2 p-6">
              <p className="text-card font-medium">Nessuna casella collegata</p>
              <p className="max-w-[52ch] text-meta text-ink-2">
                Collega la casella del tuo ufficio commerciale: da lì leggiamo le richieste e
                spediamo i preventivi che approvi.
              </p>
            </CardContent>
          </Card>
        ) : (
          caselle.map((casella) => (
            <Card key={casella.id}>
              <CardContent className="flex flex-wrap items-center gap-3 p-4">
                <IconaProvider provider={casella.provider} lato={36} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base text-ink">{casella.email}</p>
                  <p className="text-meta text-ink-3">
                    {PROVIDER[casella.provider]?.nome ?? casella.provider} ·{' '}
                    {casella.last_sync_at
                      ? `ultima sincronizzazione ${formattaDataOra(casella.last_sync_at)}`
                      : 'mai sincronizzata'}
                  </p>
                </div>
                <Chip tono={casella.status === 'active' ? 'ok' : 'attenzione'} punto>
                  {casella.status === 'active' ? 'attiva' : casella.status}
                </Chip>
                <PulsanteScollega id={casella.id} />
              </CardContent>
            </Card>
          ))
        )}
      </section>

      <section className="mt-6 flex flex-col gap-3">
        <h2 className="text-card font-medium">Collega una casella</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {(['gmail', 'graph'] as const).map((provider) => (
            <Card key={provider} className="h-full">
              <CardContent className="flex h-full flex-col gap-2 p-4">
                <IconaProvider provider={provider} lato={44} />
                <p className="text-base font-medium">{PROVIDER[provider].nome}</p>
                <p className="flex-1 text-meta text-ink-2">{PERMESSI[provider].spiegazione}</p>
                <a
                  href={PROVIDER[provider].percorso}
                  className="mt-auto inline-flex h-10 items-center justify-center rounded-pill bg-ink px-4 text-base font-medium text-surface transition hover:bg-ink/90"
                >
                  {PROVIDER[provider].pulsante}
                </a>
              </CardContent>
            </Card>
          ))}

          <Card>
            <CardContent className="flex h-full flex-col gap-2 p-4">
              <IconaProvider provider="imap" lato={44} />
              <p className="text-base font-medium">Altra casella (IMAP)</p>
              <p className="flex-1 text-meta text-ink-2">{PERMESSI.imap.spiegazione}</p>
              <details className="mt-auto">
                <summary className="inline-flex h-10 w-full cursor-pointer list-none items-center justify-center rounded-pill border border-line bg-surface px-4 text-base text-ink">
                  Collega altra casella
                </summary>
                <form action={collegaImap} className="mt-3 flex flex-col gap-2">
                  <input
                    name="email"
                    type="email"
                    required
                    placeholder="nome@azienda.it"
                    aria-label="Indirizzo email"
                    className="h-10 rounded-input bg-ink/[0.04] px-3 text-base text-ink placeholder:text-ink-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                  />
                  <input
                    name="host"
                    required
                    list="server-imap"
                    placeholder="imap.gmail.com"
                    aria-label="Server IMAP"
                    className="h-10 rounded-input bg-ink/[0.04] px-3 text-base text-ink placeholder:text-ink-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                  />
                  <datalist id="server-imap">
                    <option value="imap.gmail.com">Gmail</option>
                    <option value="outlook.office365.com">Outlook / Microsoft 365</option>
                    <option value="imaps.aruba.it">Aruba</option>
                    <option value="imap.1and1.it">IONOS / 1&amp;1</option>
                    <option value="imaps.register.it">Register.it</option>
                    <option value="imap.libero.it">Libero</option>
                    <option value="imap.virgilio.it">Virgilio</option>
                  </datalist>
                  <input
                    name="smtpHost"
                    placeholder="smtp.gmail.com (se diverso)"
                    aria-label="Server SMTP"
                    className="h-10 rounded-input bg-ink/[0.04] px-3 text-base text-ink placeholder:text-ink-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                  />
                  <div className="flex gap-2">
                    <input
                      name="port"
                      defaultValue="993"
                      inputMode="numeric"
                      aria-label="Porta IMAP"
                      className="h-10 w-1/2 rounded-input bg-ink/[0.04] px-3 text-base text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                    />
                    <input
                      name="smtpPort"
                      defaultValue="465"
                      inputMode="numeric"
                      aria-label="Porta SMTP"
                      className="h-10 w-1/2 rounded-input bg-ink/[0.04] px-3 text-base text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                    />
                  </div>
                  <input
                    name="username"
                    required
                    placeholder="utente (spesso l'email)"
                    aria-label="Utente"
                    className="h-10 rounded-input bg-ink/[0.04] px-3 text-base text-ink placeholder:text-ink-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                  />
                  <input
                    name="password"
                    type="password"
                    required
                    placeholder="password o password per le app"
                    aria-label="Password"
                    className="h-10 rounded-input bg-ink/[0.04] px-3 text-base text-ink placeholder:text-ink-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                  />
                  <label className="flex items-center gap-2 text-meta text-ink-2">
                    <input name="secure" type="checkbox" defaultChecked />
                    Connessione cifrata (SSL/TLS)
                  </label>
                  <button
                    type="submit"
                    className="inline-flex h-10 items-center justify-center rounded-pill bg-ink px-4 text-base font-medium text-surface transition hover:bg-ink/90"
                  >
                    Verifica e collega
                  </button>
                  <p className="text-meta text-ink-3">
                    Per Gmail e Outlook serve una «password per le app»: si crea nelle impostazioni
                    di sicurezza dell&apos;account.
                  </p>
                  <p className="text-meta text-ink-3">
                    Valori tipici — Gmail: imap.gmail.com 993 / smtp.gmail.com 465 · Outlook:
                    outlook.office365.com 993 / smtp.office365.com 587 · Aruba: imaps.aruba.it 993 /
                    smtps.aruba.it 465.
                  </p>
                </form>
              </details>
            </CardContent>
          </Card>
        </div>
      </section>

      <p className="mt-6 flex items-start gap-1.5 text-meta text-ink-3">
        <ShieldCheck size={16} strokeWidth={1.5} aria-hidden />
        I token di accesso sono cifrati (AES-256-GCM) e non sono leggibili dalle API. Scollegando una
        casella vengono cancellati i token e i messaggi sincronizzati.
      </p>
    </main>
  )
}
