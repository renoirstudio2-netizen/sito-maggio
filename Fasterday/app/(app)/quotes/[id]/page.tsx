import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'

import { AzioniPreventivo, type RigaView } from '@/components/quotes/azioni-preventivo'
import { OpzioniPreventivo } from '@/components/quotes/opzioni-preventivo'
import { creaLink } from './link'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Chip } from '@/components/ui/chip'
import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'
import { formattaData, formattaEuro, formattaPuntiBase } from '@/lib/format'

export const metadata: Metadata = { title: 'Preventivo · Fasterday' }

export default async function PaginaPreventivo({ params }: { params: Promise<{ id: string }> }) {
  const sessione = await sessioneCorrente()
  if (sessione.stato === 'anonimo') redirect('/login')
  if (sessione.stato === 'senza_organizzazione') redirect('/onboarding')

  const { id } = await params
  const supabase = await clientServer()
  const org = sessione.organizzazione.id

  const { data: preventivo } = await supabase
    .from('quotes')
    .select('id, version, status, traffic_light, subtotal_cents, vat_cents, total_cents, margin_bps, valid_until, opportunity_id')
    .eq('id', id)
    .eq('organization_id', org)
    .maybeSingle()

  if (!preventivo) notFound()

  const [{ data: righe }, { data: opportunita }] = await Promise.all([
    supabase
      .from('quote_lines')
      .select('id, description, qty, unit_price_cents, line_total_cents, cost_cents, source, confidence, position')
      .eq('quote_id', id)
      .eq('organization_id', org)
      .order('position'),
    supabase
      .from('opportunities')
      .select('id, request_id, customer_id, stage')
      .eq('id', preventivo.opportunity_id)
      .maybeSingle(),
  ])

  const { data: opzioni } = await supabase
    .from('quote_options')
    .select('id, livello, nome, perche, total_cents, margin_bps')
    .eq('quote_id', id)
    .eq('organization_id', org)
    .order('livello')

  const { data: linkPubblico } = await supabase
    .from('public_quote_links')
    .select('id, token, revoked_at')
    .eq('quote_id', id)
    .eq('organization_id', org)
    .is('revoked_at', null)
    .maybeSingle()

  const { data: eventiPubblici } = linkPubblico
    ? await supabase
        .from('public_quote_events')
        .select('id, tipo, nome, testo, created_at')
        .eq('link_id', linkPubblico.id)
        .order('created_at', { ascending: false })
        .limit(20)
    : { data: [] as Array<{ id: string; tipo: string; nome: string | null; testo: string | null; created_at: string }> }

  const aperture = (eventiPubblici ?? []).filter((evento) => evento.tipo === 'apertura').length
  const accettazione = (eventiPubblici ?? []).find((evento) => evento.tipo === 'accettazione')
  const modificaRichiesta = (eventiPubblici ?? []).find(
    (evento) => evento.tipo === 'richiesta_modifica',
  )

  const [{ data: richiesta }, { data: cliente }] = await Promise.all([
    opportunita?.request_id
      ? supabase
          .from('requests')
          .select('id, raw, received_at')
          .eq('id', opportunita.request_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    opportunita?.customer_id
      ? supabase.from('customers').select('name').eq('id', opportunita.customer_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  const contenuto = (richiesta?.raw ?? {}) as {
    oggetto?: string
    testo?: string
    estrazione?: { estrazione?: { missing_fields?: string[] } }
  }
  const mancanti = contenuto.estrazione?.estrazione?.missing_fields ?? []

  const righeView: RigaView[] = (righe ?? []).map((riga) => {
    const fonte = (riga.source ?? {}) as {
      price_entry_id?: string | null
      motivi?: string[]
      sconto_bps?: number
    }
    return {
      id: riga.id,
      description: riga.description,
      qty: Number(riga.qty),
      prezzo: riga.unit_price_cents,
      totale: riga.line_total_cents,
      costo: riga.cost_cents,
      confidenza: Number(riga.confidence ?? 0),
      fonte: fonte.price_entry_id ? 'listino' : 'nessuna fonte',
      motivi: fonte.motivi ?? [],
      scontoBps: fonte.sconto_bps ?? 0,
    }
  })

  const semaforo =
    preventivo.traffic_light === 'green' ? 'verde' : preventivo.traffic_light === 'yellow' ? 'giallo' : 'rosso'

  return (
    <main className="mx-auto w-full max-w-[1200px] px-5 py-8 md:px-8">
      <header className="flex flex-wrap items-center gap-3">
        <Link href="/quotes" className="text-meta text-ink-3 hover:text-ink">
          ← Preventivi
        </Link>
        <h1 className="text-page font-medium">
          Preventivo v{preventivo.version}
          {cliente?.name ? ` · ${cliente.name}` : ''}
        </h1>
        <Badge semaforo={semaforo} />
        <Chip tono="neutro">{preventivo.status}</Chip>
        <Link
          href={`/quotes/${preventivo.id}/editor`}
          className="inline-flex h-9 items-center rounded-pill border border-line bg-surface px-4 text-meta font-medium text-ink"
        >
          Editor
        </Link>
        <Link
          href={'/quotes/' + preventivo.id + '/compose'}
          className="inline-flex h-9 items-center rounded-pill bg-ink px-4 text-meta font-medium text-surface"
        >
          Componi email
        </Link>
        {preventivo.valid_until ? (
          <span className="text-meta text-ink-3">valido fino al {formattaData(preventivo.valid_until)}</span>
        ) : null}
      </header>

      <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <Card>
          <CardContent className="flex flex-col gap-3 p-5">
            <p className="text-card font-medium">{contenuto.oggetto ?? 'Richiesta originale'}</p>
            {richiesta?.received_at ? (
              <p className="text-meta text-ink-3">ricevuta il {formattaData(richiesta.received_at)}</p>
            ) : null}
            <p className="whitespace-pre-wrap text-meta leading-relaxed text-ink-2">
              {(contenuto.testo ?? '').slice(0, 1200) || 'Nessun testo salvato.'}
            </p>
            {mancanti.length > 0 ? (
              <div className="rounded-input bg-attenzione/10 p-3 text-meta text-attenzione-ink">
                <p className="font-medium">Da chiedere al cliente</p>
                <ul className="mt-1 list-inside list-disc">
                  {mancanti.map((campo) => (
                    <li key={campo}>{campo}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col gap-4 p-5">
            <AzioniPreventivo
              quoteId={preventivo.id}
              stato={preventivo.status}
              righe={righeView}
              totali={{
                subtotal: preventivo.subtotal_cents,
                vat: preventivo.vat_cents,
                total: preventivo.total_cents,
                margineBps: preventivo.margin_bps,
              }}
            />
          </CardContent>
        </Card>
      </div>

      <p className="mt-4 text-meta text-ink-3">
        Margine {preventivo.margin_bps !== null ? formattaPuntiBase(preventivo.margin_bps) : '—'} ·{' '}
        imponibile {formattaEuro(preventivo.subtotal_cents)} · IVA {formattaEuro(preventivo.vat_cents)}
      </p>
      <section className="mt-6 rounded-card border border-line bg-surface p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-card font-medium">Preventivo vivo</h2>
            <p className="mt-1 max-w-[52ch] text-meta text-ink-2">
              Un link da mandare al cliente: apre il preventivo, accetta o chiede una modifica.
              {aperture ? ` Aperto ${aperture} ${aperture === 1 ? 'volta' : 'volte'}.` : ''}
              {accettazione
                ? ` Accettato da ${accettazione.nome ?? 'cliente'}.`
                : modificaRichiesta
                  ? ' Ha chiesto una modifica.'
                  : ''}
            </p>
          </div>
          <form
            action={async () => {
              'use server'
              await creaLink(preventivo.id)
            }}
          >
            <button
              type="submit"
              className="inline-flex h-9 items-center rounded-pill bg-ink px-4 text-meta font-medium text-surface"
            >
              {linkPubblico ? 'Rigenera link' : 'Crea link pubblico'}
            </button>
          </form>
        </div>

        {linkPubblico ? (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-input bg-ink/[0.04] px-3 py-2 text-meta text-ink-2">
              /q/{linkPubblico.token}
            </code>
            <Link
              href={`/q/${linkPubblico.token}`}
              target="_blank"
              className="text-meta text-ink underline decoration-ink-3 underline-offset-2"
            >
              Apri come lo vede il cliente
            </Link>
          </div>
        ) : null}

        {modificaRichiesta?.testo ? (
          <p className="mt-3 whitespace-pre-wrap rounded-input bg-[#FF9500]/10 p-3 text-meta text-[#9E5C00]">
            {modificaRichiesta.testo}
          </p>
        ) : null}
      </section>

      <OpzioniPreventivo
        quoteId={preventivo.id}
        opzioni={(opzioni ?? []).map((voce) => ({
          id: voce.id,
          livello: voce.livello,
          nome: voce.nome,
          perche: voce.perche,
          totalCents: voce.total_cents,
          marginBps: voce.margin_bps,
        }))}
      />
    </main>
  )
}
