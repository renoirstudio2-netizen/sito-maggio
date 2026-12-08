import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

import { Card, CardContent } from '@/components/ui/card'
import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'
import { impostazioniOrganizzazione } from '@/lib/settings/org'

import { eliminaCliente, salvaAutomazione, salvaImpostazioni } from './actions'

export const metadata: Metadata = { title: 'Impostazioni · Fasterday' }

const COLLEGAMENTI = [
  {
    href: '/settings/mail',
    titolo: 'Caselle',
    descrizione: 'Collega la casella: leggiamo le richieste e spediamo i preventivi da lì.',
  },
]

export default async function PaginaImpostazioni() {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return null

  const org = sessione.organizzazione.id
  const supabase = await clientServer()

  const [impostazioni, membri, clienti] = await Promise.all([
    impostazioniOrganizzazione(org),
    supabase.from('memberships').select('role, user_id').eq('organization_id', org),
    supabase.from('customers').select('id, name, email').eq('organization_id', org).limit(50),
  ])

  const titolare = sessione.ruolo === 'owner'

  const { data: rigaImpostazioni } = await supabase
    .from('settings')
    .select('stage_automation, confidence_threshold, stale_days')
    .eq('organization_id', org)
    .maybeSingle()

  const automazione = (rigaImpostazioni?.stage_automation ?? {}) as Record<string, string>
  const impostazioniConAutomazione = {
    ...impostazioni,
    confidenza: rigaImpostazioni?.confidence_threshold,
    fermaDopo: rigaImpostazioni?.stale_days,
  }

  return (
    <main className="mx-auto w-full max-w-[900px] px-5 py-8 md:px-8">
      <h1 className="text-page font-medium">Impostazioni</h1>
      <p className="mt-1 max-w-[56ch] text-base text-ink-2">
        Autopilot, richiami, chi può entrare e cosa fare dei dati dei clienti.
      </p>

      <section className="mt-6 flex flex-col gap-2">
        {COLLEGAMENTI.map((voce) => (
          <Link key={voce.href} href={voce.href} className="group block">
            <div className="glass flex items-center gap-3 rounded-card p-4 transition group-hover:bg-white/80">
              <div className="min-w-0 flex-1">
                <p className="text-card font-medium">{voce.titolo}</p>
                <p className="text-meta text-ink-2">{voce.descrizione}</p>
              </div>
              <ArrowRight size={16} strokeWidth={1.5} className="text-ink-3" aria-hidden />
            </div>
          </Link>
        ))}
      </section>

      <Card className="mt-6">
        <CardContent className="p-5">
          <h2 className="text-card font-medium">Trattative automatiche</h2>
          <p className="mt-1 max-w-[56ch] text-meta text-ink-2">
            Quando arriva una risposta, Fasterday legge l&apos;intento e può spostare la trattativa.
            Sotto la soglia di confidenza propone soltanto, senza toccare niente.
          </p>

          <form
            action={async (formData) => {
              await salvaAutomazione(formData)
            }}
            className="mt-4 flex flex-col gap-3"
          >
            <div className="grid gap-2 sm:grid-cols-2">
              {[
                { fase: 'quote_sent', etichetta: 'Preventivo inviato' },
                { fase: 'negotiation', etichetta: 'Negoziazione' },
                { fase: 'won', etichetta: 'Vinta' },
                { fase: 'lost', etichetta: 'Persa' },
              ].map((voce) => (
                <label key={voce.fase} className="flex items-center justify-between gap-2 text-base">
                  <span>{voce.etichetta}</span>
                  <select
                    name={`fase_${voce.fase}`}
                    defaultValue={automazione[voce.fase] ?? 'suggerisci'}
                    disabled={!titolare}
                    className="h-9 rounded-input bg-ink/[0.04] px-2 text-meta text-ink focus-visible:outline-none"
                  >
                    <option value="automatico">automatico</option>
                    <option value="suggerisci">suggerisci</option>
                  </select>
                </label>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="soglia" className="text-meta text-ink-2">
                Soglia di confidenza
              </label>
              <input
                id="soglia"
                name="soglia"
                type="number"
                step="0.05"
                min="0"
                max="1"
                defaultValue={Number(impostazioniConAutomazione.confidenza ?? 0.85)}
                disabled={!titolare}
                className="h-9 w-24 rounded-input bg-ink/[0.04] px-3 text-base text-ink focus-visible:outline-none"
              />
              <label htmlFor="fermaDopo" className="ml-2 text-meta text-ink-2">
                «Ferma» dopo (giorni)
              </label>
              <input
                id="fermaDopo"
                name="fermaDopo"
                type="number"
                min={1}
                max={60}
                defaultValue={Number(impostazioniConAutomazione.fermaDopo ?? 5)}
                disabled={!titolare}
                className="h-9 w-20 rounded-input bg-ink/[0.04] px-3 text-base text-ink focus-visible:outline-none"
              />
              <button
                type="submit"
                disabled={!titolare}
                className="inline-flex h-9 items-center rounded-pill bg-ink px-4 text-meta font-medium text-surface disabled:opacity-40"
              >
                Salva
              </button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardContent className="p-5">
          <h2 className="text-card font-medium">Follow-up</h2>
          <p className="mt-1 max-w-[56ch] text-meta text-ink-2">
            Decidi dopo quanti giorni preparare il richiamo e se lasciar partire da solo. Con
            l&apos;autopilot acceso invia solo dal lunedì al venerdì, in orario di lavoro.
          </p>

          <form
            action={async (formData) => {
              await salvaImpostazioni(formData)
            }}
            className="mt-4 flex flex-col gap-3"
          >
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="giorni" className="text-meta text-ink-2">
                Giorni
              </label>
              <input
                id="giorni"
                name="giorni"
                defaultValue={impostazioni.giorniFollowup.join(',')}
                disabled={!titolare}
                className="h-9 w-32 rounded-input bg-ink/[0.04] px-3 text-base text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
              />
              <label htmlFor="ritenzione" className="ml-2 text-meta text-ink-2">
                Conserva i dati (mesi, 0 = sempre)
              </label>
              <input
                id="ritenzione"
                name="ritenzione"
                type="number"
                min={0}
                max={120}
                defaultValue={impostazioni.ritenzioneMesi ?? 0}
                disabled={!titolare}
                className="h-9 w-24 rounded-input bg-ink/[0.04] px-3 text-base text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
              />
            </div>

            <label className="flex items-center gap-2 text-base text-ink">
              <input
                type="checkbox"
                name="autopilot"
                defaultChecked={impostazioni.autopilotFollowup}
                disabled={!titolare}
                className="h-4 w-4 rounded border-line accent-ink"
              />
              Autopilot dei follow-up
            </label>

            <div>
              <button
                type="submit"
                disabled={!titolare}
                className="inline-flex h-9 items-center rounded-pill bg-ink px-4 text-meta font-medium text-surface transition hover:bg-ink/90 disabled:opacity-40"
              >
                Salva
              </button>
              {!titolare ? (
                <span className="ml-3 text-meta text-ink-3">Solo il titolare può modificare.</span>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>


      <Card className="mt-4">
        <CardContent className="p-5">
          <h2 className="text-card font-medium">Chi può entrare</h2>
          <ul className="mt-3 flex flex-col gap-2">
            {(membri.data ?? []).map((membro) => (
              <li key={membro.user_id} className="flex items-center justify-between gap-3 text-base">
                <span className="truncate">
                  {membro.user_id === sessione.utente.id
                    ? sessione.utente.email
                    : membro.user_id.slice(0, 8)}
                </span>
                <span className="text-meta text-ink-3">
                  {membro.role === 'owner' ? 'titolare' : 'membro'}
                </span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card className="mt-4">
        <CardContent className="p-5">
          <h2 className="text-card font-medium">Dati dei clienti</h2>
          <p className="mt-1 max-w-[56ch] text-meta text-ink-2">
            Esporta o elimina i dati di un cliente. L&apos;eliminazione è definitiva e resta scritta
            nel registro delle attività.
          </p>

          <ul className="mt-3 flex flex-col gap-2">
            {(clienti.data ?? []).length === 0 ? (
              <li className="text-meta text-ink-3">Nessun cliente in archivio.</li>
            ) : (
              (clienti.data ?? []).map((cliente) => (
                <li key={cliente.id} className="flex flex-wrap items-center gap-3 text-base">
                  <span className="min-w-0 flex-1 truncate">
                    {cliente.name}
                    {cliente.email ? ` · ${cliente.email}` : ''}
                  </span>
                  <a
                    href={`/api/clienti/${cliente.id}/export`}
                    className="text-meta text-ink underline decoration-ink-3 underline-offset-2"
                  >
                    Esporta
                  </a>
                  {titolare ? (
                    <form
                      action={async () => {
                        'use server'
                        await eliminaCliente(cliente.id)
                      }}
                    >
                      <button
                        type="submit"
                        className="text-meta text-[#CE0B00] underline decoration-[#CE0B00]/40 underline-offset-2"
                      >
                        Elimina
                      </button>
                    </form>
                  ) : null}
                </li>
              ))
            )}
          </ul>
        </CardContent>
      </Card>

      <p className="mt-6 text-meta text-ink-3">
        I dati stanno in Unione Europea (Irlanda).{' '}
        <Link href="/privacy" className="underline decoration-ink-3 underline-offset-2">
          Privacy
        </Link>{' '}
        ·{' '}
        <Link href="/termini" className="underline decoration-ink-3 underline-offset-2">
          Termini
        </Link>
      </p>
    </main>
  )
}
