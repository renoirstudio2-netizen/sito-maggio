import { NextResponse, type NextRequest } from 'next/server'

import { chiediJson } from '@/lib/ai/openrouter'
import { clientAdmin } from '@/lib/db/admin'

/**
 * Cron dei follow-up (P11).
 * Scrive il testo dei richiami arrivati a scadenza. Non invia nulla: l'invio
 * resta un'azione dell'utente finché l'autopilot non è attivo (regola del piano).
 */
export async function GET(richiesta: NextRequest) {
  const segreto = process.env.CRON_SECRET
  if (segreto && richiesta.headers.get('authorization') !== `Bearer ${segreto}`) {
    return NextResponse.json({ errore: 'non autorizzato' }, { status: 401 })
  }
  if (!segreto && process.env.NODE_ENV === 'production') {
    return NextResponse.json({ errore: 'CRON_SECRET non configurato' }, { status: 503 })
  }

  const admin = clientAdmin()
  const adesso = new Date().toISOString()

  const { data: followup } = await admin
    .from('followups')
    .select('id, quote_id, organization_id, due_at, draft_body')
    .eq('status', 'pending')
    .is('draft_body', null)
    .lte('due_at', adesso)
    .limit(20)

  const risultati: Array<Record<string, unknown>> = []

  for (const voce of followup ?? []) {
    const { data: preventivo } = await admin
      .from('quotes')
      .select('id, version, total_cents, opportunity_id, created_at')
      .eq('id', voce.quote_id)
      .maybeSingle()

    const { data: opportunita } = preventivo
      ? await admin
          .from('opportunities')
          .select('customer_id')
          .eq('id', preventivo.opportunity_id)
          .maybeSingle()
      : { data: null }

    const { data: cliente } = opportunita?.customer_id
      ? await admin.from('customers').select('name, email').eq('id', opportunita.customer_id).maybeSingle()
      : { data: null }

    const { data: organizzazione } = await admin
      .from('organizations')
      .select('name')
      .eq('id', voce.organization_id)
      .maybeSingle()

    const giorniPassati = Math.max(
      1,
      Math.round((Date.now() - new Date(preventivo?.created_at ?? adesso).getTime()) / 86_400_000),
    )

    const risposta = await chiediJson({
      sistema:
        'Scrivi un follow-up commerciale breve in italiano (massimo 70 parole) per un preventivo ' +
        'inviato e senza risposta. Tono cortese e mai pressante. Cita il preventivo e proponi una ' +
        'prossima azione concreta. Non inventare sconti, date o importi. ' +
        'Rispondi SOLO con JSON: {"testo": string}.',
      utente: [
        `Azienda: ${organizzazione?.name ?? 'la nostra azienda'}`,
        `Cliente: ${cliente?.name ?? 'cliente'}`,
        `Preventivo numero: ${preventivo?.version ?? 1}`,
        `Inviato da ${giorniPassati} giorni, ancora senza risposta.`,
      ].join('\n'),
      maxTokens: 2000,
    })

    if (!risposta.ok) {
      risultati.push({ id: voce.id, errore: risposta.errore })
      continue
    }

    try {
      const grezzo = JSON.parse(risposta.testo) as { testo?: unknown }
      const testo = typeof grezzo.testo === 'string' ? grezzo.testo.trim() : ''
      if (!testo) throw new Error('testo vuoto')

      await admin.from('followups').update({ draft_body: testo }).eq('id', voce.id)
      risultati.push({ id: voce.id, scritto: true })
    } catch {
      risultati.push({ id: voce.id, errore: 'testo non valido' })
    }
  }

  return NextResponse.json({ considerati: followup?.length ?? 0, risultati })
}
