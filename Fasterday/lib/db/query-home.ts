import { clientServer } from '@/lib/db/server'

export type VoceDaFare = {
  id: string
  tipo: 'richiesta' | 'preventivo' | 'followup'
  titolo: string
  dettaglio: string
  valoreCents: number
  href: string
  quando: string
}

export type RiepilogoHome = {
  nuoveRichieste: number
  preventiviDaApprovare: number
  followupDaInviare: number
  offerteAperteCents: number
  daFare: VoceDaFare[]
}

type GrezzoRiepilogo = {
  nuoveRichieste?: number
  preventiviDaApprovare?: number
  followupDaInviare?: number
  offerteAperteCents?: number
  ultimeRichieste?: Array<{ id: string; raw?: { oggetto?: string }; received_at: string }>
  ultimiPreventivi?: Array<{ id: string; version: number; total_cents: number; created_at: string }>
  prossimiFollowup?: Array<{ id: string; due_at: string; quote_id: string }>
}

/**
 * Numeri e lavori in sospeso per la home.
 *
 * Una sola chiamata: `riepilogo_home` fa i conteggi e le liste in un colpo
 * (prima erano 7 query in parallelo + 1 di sessione). La funzione è
 * `security invoker`, quindi la RLS dell'utente resta quella che filtra.
 */
export async function riepilogoHome(organizzazioneId: string): Promise<RiepilogoHome> {
  const supabase = await clientServer()

  const { data } = await supabase.rpc('riepilogo_home', { p_org: organizzazioneId })
  const riepilogo = (data ?? {}) as unknown as GrezzoRiepilogo

  const daFare: VoceDaFare[] = []

  for (const richiesta of riepilogo.ultimeRichieste ?? []) {
    daFare.push({
      id: richiesta.id,
      tipo: 'richiesta',
      titolo: richiesta.raw?.oggetto?.slice(0, 90) || 'Nuova richiesta',
      dettaglio: 'Da leggere e trasformare in preventivo',
      valoreCents: 0,
      href: '/requests',
      quando: richiesta.received_at,
    })
  }

  for (const preventivo of riepilogo.ultimiPreventivi ?? []) {
    daFare.push({
      id: preventivo.id,
      tipo: 'preventivo',
      titolo: `Preventivo v${preventivo.version} da approvare`,
      dettaglio: 'Controlla righe, fonti e margine',
      valoreCents: preventivo.total_cents ?? 0,
      href: `/quotes/${preventivo.id}`,
      quando: preventivo.created_at,
    })
  }

  for (const item of riepilogo.prossimiFollowup ?? []) {
    daFare.push({
      id: item.id,
      tipo: 'followup',
      titolo: 'Follow-up da approvare',
      dettaglio: 'Messaggio pronto, aspetta il tuo ok',
      valoreCents: 0,
      href: '/followups',
      quando: item.due_at,
    })
  }

  daFare.sort((a, b) => {
    if (b.valoreCents !== a.valoreCents) return b.valoreCents - a.valoreCents
    return new Date(a.quando).getTime() - new Date(b.quando).getTime()
  })

  return {
    nuoveRichieste: riepilogo.nuoveRichieste ?? 0,
    preventiviDaApprovare: riepilogo.preventiviDaApprovare ?? 0,
    followupDaInviare: riepilogo.followupDaInviare ?? 0,
    offerteAperteCents: riepilogo.offerteAperteCents ?? 0,
    daFare: daFare.slice(0, 6),
  }
}
