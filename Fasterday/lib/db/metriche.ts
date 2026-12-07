import { clientServer } from '@/lib/db/server'

export type Metriche = {
  offerteAperteCents: number
  tassoAccettazione: number | null
  tempoMedioRispostaOre: number | null
  preventiviPreparati: number
  recuperatiCents: number
  sottoMargine: number
  perse: Array<{ motivo: string; quante: number }>
  serieGiornaliera: Array<{ giorno: string; preventivi: number }>
}

/**
 * Numeri della dashboard, su un periodo scelto.
 * Tutto calcolato dai dati veri: nessun valore viene inventato dall'AI.
 */
export async function metriche(organizzazioneId: string, giorni: number): Promise<Metriche> {
  const supabase = await clientServer()
  const da = new Date(Date.now() - giorni * 86_400_000)

  const [opportunita, preventivi, followupInviati, perse] = await Promise.all([
    supabase
      .from('opportunities')
      .select('id, stage, value_cents, updated_at')
      .eq('organization_id', organizzazioneId),
    supabase
      .from('quotes')
      .select('id, status, total_cents, margin_bps, created_at, sent_at, opportunity_id')
      .eq('organization_id', organizzazioneId)
      .gte('created_at', da.toISOString())
      .order('created_at'),
    supabase
      .from('followups')
      .select('quote_id')
      .eq('organization_id', organizzazioneId)
      .eq('status', 'sent'),
    supabase
      .from('opportunities')
      .select('lost_reason, updated_at')
      .eq('organization_id', organizzazioneId)
      .eq('stage', 'lost'),
  ])

  const aperte = (opportunita.data ?? []).filter(
    (voce) => voce.stage !== 'won' && voce.stage !== 'lost',
  )

  const quote = preventivi.data ?? []
  const chiuse = quote.filter((voce) => ['accepted', 'rejected', 'expired'].includes(voce.status))
  const accettate = quote.filter((voce) => voce.status === 'accepted')

  const tassoAccettazione = chiuse.length ? accettate.length / chiuse.length : null

  const conData = quote.filter((voce) => voce.sent_at && voce.created_at)
  const tempoMedioRispostaOre = conData.length
    ? conData.reduce(
        (somma, voce) =>
          somma + (new Date(voce.sent_at!).getTime() - new Date(voce.created_at).getTime()) / 3_600_000,
        0,
      ) / conData.length
    : null

  const quoteConFollowup = new Set((followupInviati.data ?? []).map((voce) => voce.quote_id))
  const recuperatiCents = accettate
    .filter((voce) => quoteConFollowup.has(voce.id))
    .reduce((somma, voce) => somma + (voce.total_cents ?? 0), 0)

  // Sotto soglia: semaforo rosso oppure margine sotto il 15%.
  const sottoMargine = quote.filter(
    (voce) => voce.margin_bps !== null && voce.margin_bps !== undefined && voce.margin_bps < 1500,
  ).length

  const conteggioMotivi = new Map<string, number>()
  for (const voce of perse.data ?? []) {
    if (new Date(voce.updated_at) < da) continue
    const motivo = (voce.lost_reason ?? 'non indicato').trim() || 'non indicato'
    conteggioMotivi.set(motivo, (conteggioMotivi.get(motivo) ?? 0) + 1)
  }

  const perGiorno = new Map<string, number>()
  for (const voce of quote) {
    const giorno = new Date(voce.created_at).toISOString().slice(0, 10)
    perGiorno.set(giorno, (perGiorno.get(giorno) ?? 0) + 1)
  }

  return {
    offerteAperteCents: aperte.reduce((somma, voce) => somma + (voce.value_cents ?? 0), 0),
    tassoAccettazione,
    tempoMedioRispostaOre,
    preventiviPreparati: quote.length,
    recuperatiCents,
    sottoMargine,
    perse: [...conteggioMotivi.entries()]
      .map(([motivo, quante]) => ({ motivo, quante }))
      .sort((a, b) => b.quante - a.quante)
      .slice(0, 6),
    serieGiornaliera: [...perGiorno.entries()]
      .map(([giorno, quanti]) => ({ giorno, preventivi: quanti }))
      .sort((a, b) => a.giorno.localeCompare(b.giorno)),
  }
}
