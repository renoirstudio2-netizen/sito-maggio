import { NextResponse, type NextRequest } from 'next/server'

import { chiediJson } from '@/lib/ai/openrouter'
import { clientAdmin } from '@/lib/db/admin'
import { inviaFollowup } from '@/lib/mail/invio-followup'
import { impostazioniOrganizzazione, inOrarioLavorativo } from '@/lib/settings/org'

export const maxDuration = 60
export const dynamic = 'force-dynamic'

/**
 * Cron dei follow-up (P11), ogni 15 minuti:
 * 1. pianifica i richiami ai giorni scelti dall'azienda (3 e 7 di default);
 * 2. scrive il testo di quelli arrivati a scadenza;
 * 3. con autopilot attivo invia da solo, ma solo in orario di lavoro lun-ven.
 */
export async function GET(richiesta: NextRequest) {
  return esegui(richiesta)
}

export async function POST(richiesta: NextRequest) {
  return esegui(richiesta)
}

async function esegui(richiesta: NextRequest) {
  const segreto = process.env.CRON_SECRET
  if (segreto && richiesta.headers.get('authorization') !== `Bearer ${segreto}`) {
    return NextResponse.json({ errore: 'non autorizzato' }, { status: 401 })
  }
  if (!segreto && process.env.NODE_ENV === 'production') {
    return NextResponse.json({ errore: 'CRON_SECRET non configurato' }, { status: 503 })
  }

  const admin = clientAdmin()
  const adesso = new Date()

  // 1. Pianificazione: un richiamo per ogni giorno configurato, se manca.
  const { data: preventivi } = await admin
    .from('quotes')
    .select('id, organization_id, sent_at')
    .eq('status', 'sent')
    .not('sent_at', 'is', null)
    .gte('sent_at', new Date(Date.now() - 30 * 86_400_000).toISOString())
    .limit(100)

  let pianificati = 0

  for (const preventivo of preventivi ?? []) {
    const impostazioni = await impostazioniOrganizzazione(preventivo.organization_id!)

    const { data: esistenti } = await admin
      .from('followups')
      .select('due_at')
      .eq('quote_id', preventivo.id)

    const gia = new Set(
      (esistenti ?? []).map((voce) => new Date(voce.due_at).toISOString().slice(0, 10)),
    )

    for (const giorno of impostazioni.giorniFollowup) {
      const dovuto = new Date(new Date(preventivo.sent_at!).getTime() + giorno * 86_400_000)
      if (gia.has(dovuto.toISOString().slice(0, 10))) continue

      await admin.from('followups').insert({
        organization_id: preventivo.organization_id!,
        quote_id: preventivo.id,
        due_at: dovuto.toISOString(),
        status: 'pending',
      })
      pianificati += 1
    }
  }


  // 1bis. Sequenze (P22): chi è in coda diventa un follow-up da approvare.
  const { data: inCoda } = await admin
    .from('sequence_enrollments')
    .select('id, sequence_id, quote_id, step, next_at, organization_id')
    .eq('status', 'attivo')
    .lte('next_at', adesso.toISOString())
    .limit(20)

  for (const iscrizione of inCoda ?? []) {
    const { data: passo } = await admin
      .from('sequence_steps')
      .select('body, position, delay_days')
      .eq('sequence_id', iscrizione.sequence_id)
      .eq('position', iscrizione.step)
      .maybeSingle()

    if (!passo) {
      await admin
        .from('sequence_enrollments')
        .update({ status: 'completato' })
        .eq('id', iscrizione.id)
      continue
    }

    const { data: esistente } = await admin
      .from('followups')
      .select('id')
      .eq('quote_id', iscrizione.quote_id)
      .eq('status', 'pending')
      .maybeSingle()

    if (!esistente) {
      await admin.from('followups').insert({
        organization_id: iscrizione.organization_id ?? null,
        quote_id: iscrizione.quote_id,
        due_at: new Date().toISOString(),
        draft_body: passo.body,
        status: 'pending',
      })
    }

    const prossimo = iscrizione.step + 1
    const { data: passoDopo } = await admin
      .from('sequence_steps')
      .select('delay_days')
      .eq('sequence_id', iscrizione.sequence_id)
      .eq('position', prossimo)
      .maybeSingle()

    await admin
      .from('sequence_enrollments')
      .update({
        step: prossimo,
        status: passoDopo ? 'attivo' : 'completato',
        next_at: passoDopo
          ? new Date(Date.now() + passoDopo.delay_days * 86_400_000).toISOString()
          : null,
      })
      .eq('id', iscrizione.id)
  }
  const { data: daScrivere } = await admin
    .from('followups')
    .select('id, quote_id, organization_id, due_at')
    .eq('status', 'pending')
    .is('draft_body', null)
    .lte('due_at', adesso.toISOString())
    .limit(20)

  const risultati: Array<Record<string, unknown>> = []
  let testiScritti = 0

  for (const voce of daScrivere ?? []) {
    const { data: preventivo } = await admin
      .from('quotes')
      .select('id, version, opportunity_id, created_at, sent_at')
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
      .eq('id', voce.organization_id!)
      .maybeSingle()

    const giorniPassati = Math.max(
      1,
      Math.round(
        (Date.now() - new Date(preventivo?.sent_at ?? preventivo?.created_at ?? adesso).getTime()) /
          86_400_000,
      ),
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
      compito: 'write',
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
      testiScritti += 1
    } catch {
      risultati.push({ id: voce.id, errore: 'testo non valido' })
    }
  }

  // 3. Autopilot: solo dove è acceso e solo in orario di lavoro.
  let inviati = 0

  const { data: pronti } = await admin
    .from('followups')
    .select('id, organization_id')
    .eq('status', 'pending')
    .not('draft_body', 'is', null)
    .lte('due_at', adesso.toISOString())
    .limit(20)

  const cacheImpostazioni = new Map<string, Awaited<ReturnType<typeof impostazioniOrganizzazione>>>()

  for (const voce of pronti ?? []) {
    const org = voce.organization_id!
    const impostazioni = cacheImpostazioni.get(org) ?? (await impostazioniOrganizzazione(org))
    cacheImpostazioni.set(org, impostazioni)

    if (!impostazioni.autopilotFollowup) continue
    if (!inOrarioLavorativo(adesso, impostazioni.orario)) continue

    const esito = await inviaFollowup({ admin, followupId: voce.id, organizationId: org, automatico: true })
    if (esito.ok) inviati += 1
    else risultati.push({ id: voce.id, errore: esito.errore })
  }

  // P28: le correzioni ripetute diventano proposte da approvare.
  for (const organizzazione of [...new Set((preventivi ?? []).map((voce) => voce.organization_id!))]) {
    const { generaProposteDaCorrezioni } = await import('@/lib/impara/correzioni')
    await generaProposteDaCorrezioni(organizzazione)
  }

  return NextResponse.json({ pianificati, testiScritti, inviati, risultati })
}
