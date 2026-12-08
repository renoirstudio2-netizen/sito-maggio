import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { Kanban, type SchedaTrattativa } from '@/components/pipeline/kanban'
import { sessioneCorrente } from '@/lib/auth/sessione'
import { clientServer } from '@/lib/db/server'

import type { Fase } from './actions'

export const metadata: Metadata = { title: 'Trattative · Fasterday' }

/** Giorni di fermo oltre i quali una trattativa è «a rischio». */
const SOGLIA_FERMO = 5

export default async function PaginaTrattative() {
  const sessione = await sessioneCorrente()
  if (sessione.stato === 'anonimo') redirect('/login')
  if (sessione.stato === 'senza_organizzazione') redirect('/onboarding')

  const supabase = await clientServer()
  const org = sessione.organizzazione.id

  const { data: opportunita } = await supabase
    .from('opportunities')
    .select('id, stage, value_cents, customer_id, updated_at')
    .eq('organization_id', org)
    .order('updated_at', { ascending: false })
    .limit(300)

  const elenco = opportunita ?? []
  const clientiId = elenco.map((voce) => voce.customer_id).filter((id): id is string => Boolean(id))

  const { data: clienti } = clientiId.length
    ? await supabase.from('customers').select('id, name').in('id', clientiId)
    : { data: [] as Array<{ id: string; name: string }> }

  const nomeCliente = new Map((clienti ?? []).map((cliente) => [cliente.id, cliente.name]))

  const { data: preventivi } = elenco.length
    ? await supabase
        .from('quotes')
        .select('id, opportunity_id, status, created_at')
        .in(
          'opportunity_id',
          elenco.map((voce) => voce.id),
        )
        .order('created_at', { ascending: false })
    : { data: [] as Array<{ id: string; opportunity_id: string; status: string }> }

  // P20: le mosse recenti decise da Fasterday, per il badge e per Annulla.
  const { data: mosse } = elenco.length
    ? await supabase
        .from('opportunity_moves')
        .select('id, opportunity_id, a_stage, motivo, automatico, created_at')
        .eq('organization_id', org)
        .eq('annullata', false)
        .gte('created_at', new Date(Date.now() - 7 * 86_400_000).toISOString())
        .order('created_at', { ascending: false })
    : { data: [] as Array<{ id: string; opportunity_id: string; a_stage: string; motivo: string; automatico: boolean }> }

  const mossaPerOpportunita = new Map<
    string,
    { id: string; fase: string; motivo: string; automatico: boolean }
  >()
  for (const mossa of mosse ?? []) {
    if (!mossaPerOpportunita.has(mossa.opportunity_id)) {
      mossaPerOpportunita.set(mossa.opportunity_id, {
        id: mossa.id,
        fase: mossa.a_stage,
        motivo: mossa.motivo ?? '',
        automatico: mossa.automatico,
      })
    }
  }

  const ultimoPreventivo = new Map<string, string>()
  for (const preventivo of preventivi ?? []) {
    if (!ultimoPreventivo.has(preventivo.opportunity_id)) {
      ultimoPreventivo.set(preventivo.opportunity_id, preventivo.id)
    }
  }

  const schede: SchedaTrattativa[] = elenco.map((voce) => ({
    id: voce.id,
    cliente: nomeCliente.get(voce.customer_id ?? '') ?? 'Cliente senza nome',
    valoreCents: voce.value_cents ?? 0,
    fase: voce.stage as Fase,
    giorniFermo: Math.max(
      0,
      Math.floor((Date.now() - new Date(voce.updated_at).getTime()) / 86_400_000),
    ),
    preventivoId: ultimoPreventivo.get(voce.id) ?? null,
    mossa: mossaPerOpportunita.get(voce.id) ?? null,
  }))

  const totaleAperto = schede
    .filter((scheda) => scheda.fase !== 'won' && scheda.fase !== 'lost')
    .reduce((somma, scheda) => somma + scheda.valoreCents, 0)

  const aRischio = schede.filter(
    (scheda) => scheda.giorniFermo > SOGLIA_FERMO && scheda.fase !== 'won' && scheda.fase !== 'lost',
  ).length

  const euro = new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  })

  return (
    <main className="mx-auto w-full max-w-[1200px] px-5 py-8 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-page font-medium">Trattative</h1>
          <p className="mt-1 max-w-[56ch] text-base text-ink-2">
            Trascina una scheda per cambiare fase. Il totale di ogni colonna si aggiorna subito.
          </p>
        </div>
        <div className="flex items-center gap-4 text-meta text-ink-2">
          <span className="tabular">Aperto: {euro.format(totaleAperto / 100)}</span>
          <span className="rounded-pill bg-[#FF9500]/12 px-2 py-0.5 text-[#9E5C00]">
            {aRischio} a rischio
          </span>
        </div>
      </header>

      <div className="mt-6">
        {schede.length === 0 ? (
          <p className="mb-3 rounded-card border border-line bg-surface p-4 text-base text-ink-2">
            Nessuna trattativa per ora. Appena arriva una richiesta e prepari un preventivo, la trovi
            qui.
          </p>
        ) : null}
        <Kanban trattative={schede} />
      </div>
    </main>
  )
}
