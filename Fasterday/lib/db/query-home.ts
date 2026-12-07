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

/** Numeri e lavori in sospeso per la home. Tutto in sola lettura. */
export async function riepilogoHome(organizzazioneId: string): Promise<RiepilogoHome> {
  const supabase = await clientServer()

  const [richieste, preventivi, followup, offerte, ultimeRichieste, ultimiPreventivi, prossimiFollowup] =
    await Promise.all([
      supabase
        .from('requests')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', organizzazioneId)
        .eq('status', 'new'),
      supabase
        .from('quotes')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', organizzazioneId)
        .eq('status', 'draft'),
      supabase
        .from('followups')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', organizzazioneId)
        .eq('status', 'pending'),
      supabase
        .from('opportunities')
        .select('value_cents')
        .eq('organization_id', organizzazioneId)
        .in('stage', ['new', 'in_progress', 'quote_sent', 'negotiation']),
      supabase
        .from('requests')
        .select('id, raw, received_at')
        .eq('organization_id', organizzazioneId)
        .eq('status', 'new')
        .order('received_at', { ascending: false })
        .limit(5),
      supabase
        .from('quotes')
        .select('id, version, total_cents, created_at')
        .eq('organization_id', organizzazioneId)
        .eq('status', 'draft')
        .order('created_at', { ascending: false })
        .limit(5),
      supabase
        .from('followups')
        .select('id, due_at, quote_id')
        .eq('organization_id', organizzazioneId)
        .eq('status', 'pending')
        .order('due_at', { ascending: true })
        .limit(5),
    ])

  const offerteAperteCents = (offerte.data ?? []).reduce(
    (totale, opportunita) => totale + (opportunita.value_cents ?? 0),
    0,
  )

  const daFare: VoceDaFare[] = []

  for (const richiesta of ultimeRichieste.data ?? []) {
    const contenuto = (richiesta.raw ?? {}) as { oggetto?: string; testo?: string }
    daFare.push({
      id: richiesta.id,
      tipo: 'richiesta',
      titolo: contenuto.oggetto?.slice(0, 90) || 'Nuova richiesta',
      dettaglio: 'Da leggere e trasformare in preventivo',
      valoreCents: 0,
      href: '/requests',
      quando: richiesta.received_at,
    })
  }

  for (const preventivo of ultimiPreventivi.data ?? []) {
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

  for (const item of prossimiFollowup.data ?? []) {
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
    nuoveRichieste: richieste.count ?? 0,
    preventiviDaApprovare: preventivi.count ?? 0,
    followupDaInviare: followup.count ?? 0,
    offerteAperteCents,
    daFare: daFare.slice(0, 6),
  }
}
