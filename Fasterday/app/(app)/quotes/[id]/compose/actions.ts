'use server'

import { revalidatePath } from 'next/cache'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { cifraToken, decifraToken } from '@/lib/crypto'
import { clientServer } from '@/lib/db/server'
import type { BozzaEmail, TokenMail } from '@/lib/mail/connector'
import { GmailConnector } from '@/lib/mail/google'
import { GraphConnector } from '@/lib/mail/microsoft'
import { riscriviTesto, testoPreventivo, type SchedaPreventivo } from '@/lib/mail/testo'
import { datiPreventivo } from '@/lib/pdf/dati'
import { renderPreventivoPdf } from '@/lib/pdf/preventivo'

export type Risultato = { ok: boolean; errore?: string }

type Contesto =
  | { ok: true; organizzazioneId: string; utenteId: string; supabase: Awaited<ReturnType<typeof clientServer>> }
  | { ok: false; errore: string }

async function contesto(): Promise<Contesto> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false, errore: 'Sessione non valida.' }
  return {
    ok: true,
    organizzazioneId: sessione.organizzazione.id,
    utenteId: sessione.utente.id,
    supabase: await clientServer(),
  }
}

function scheda(dati: NonNullable<Awaited<ReturnType<typeof datiPreventivo>>>, referente: string | null): SchedaPreventivo {
  return {
    azienda: dati.azienda.nome,
    cliente: dati.cliente.nome,
    numero: dati.numero,
    totale: new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(
      dati.totali.totale / 100,
    ),
    validoFino: dati.validoFino ?? null,
    righe: dati.righe.map((riga) => `${riga.descrizione} × ${riga.qty}`),
    referente,
  }
}

/** Genera oggetto e testo dal preventivo e salva la bozza (email_drafts). */
export async function preparaBozza(quoteId: string): Promise<
  Risultato & { draftId?: string; oggetto?: string; testo?: string; a?: string[]; cliente?: string }
> {
  const base = await contesto()
  if (!base.ok) return base

  const dati = await datiPreventivo(quoteId, base.organizzazioneId)
  if (!dati) return { ok: false, errore: 'Preventivo non trovato.' }

  const sessione = await sessioneCorrente()
  const referente = sessione.stato === 'ok' ? sessione.utente.nome : null
  const riassunto = scheda(dati, referente)

  const generato = await testoPreventivo(riassunto)
  if (!generato.ok) return { ok: false, errore: generato.errore }

  const destinatari = dati.cliente.email ? [dati.cliente.email] : []

  const { data: bozza, error } = await base.supabase
    .from('email_drafts')
    .insert({
      organization_id: base.organizzazioneId,
      quote_id: quoteId,
      to_emails: destinatari,
      subject: generato.oggetto,
      body: generato.testo,
      attachments: [{ filename: `preventivo-${dati.numero.replace('/', '-')}.pdf`, mimeType: 'application/pdf', size: 0 }],
      status: 'draft',
    })
    .select('id')
    .single()

  if (error || !bozza) return { ok: false, errore: error?.message ?? 'Bozza non salvata.' }

  revalidatePath(`/quotes/${quoteId}/compose`)
  return {
    ok: true,
    draftId: bozza.id,
    oggetto: generato.oggetto,
    testo: generato.testo,
    a: destinatari,
    cliente: dati.cliente.nome,
  }
}

/** «Aiutami a scrivere»: riscrive il testo senza toccare i dati del preventivo. */
export async function riscrivi(quoteId: string, istruzione: string, testoAttuale: string) {
  const base = await contesto()
  if (!base.ok) return base
  if (istruzione.trim().length < 3) return { ok: false, errore: 'Scrivi cosa vuoi cambiare.' }

  const dati = await datiPreventivo(quoteId, base.organizzazioneId)
  if (!dati) return { ok: false, errore: 'Preventivo non trovato.' }

  const sessione = await sessioneCorrente()
  const referente = sessione.stato === 'ok' ? sessione.utente.nome : null

  return riscriviTesto({ testoAttuale, istruzione, scheda: scheda(dati, referente) })
}

/**
 * Invia il preventivo dalla casella dell'utente, dentro il thread del cliente.
 * Il PDF viaggia come allegato vero; dopo l'invio si pianificano i follow-up (P11).
 */
export async function inviaOra(dati: {
  quoteId: string
  draftId: string | null
  a: string[]
  cc: string[]
  bcc: string[]
  oggetto: string
  testo: string
}): Promise<Risultato & { threadId?: string }> {
  const base = await contesto()
  if (!base.ok) return base

  if (dati.a.length === 0) return { ok: false, errore: 'Aggiungi almeno un destinatario.' }
  if (dati.oggetto.trim().length < 3) return { ok: false, errore: "L'oggetto è troppo corto." }
  if (dati.testo.trim().length < 10) return { ok: false, errore: 'Il testo è troppo corto.' }

  // I token sono leggibili solo lato server con la chiave di servizio.
  const { clientAdmin } = await import('@/lib/db/admin')
  const admin = clientAdmin()

  const { data: account } = await admin
    .from('mail_accounts')
    .select('id, provider, tokens_encrypted, email')
    .eq('organization_id', base.organizzazioneId)
    .eq('user_id', base.utenteId)
    .eq('status', 'active')
    .order('created_at')
    .limit(1)
    .maybeSingle()

  if (!account) return { ok: false, errore: 'Nessuna casella collegata: vai in Impostazioni → Caselle.' }

  const token = decifraToken<TokenMail>(account.tokens_encrypted)
  const connettore =
    account.provider === 'gmail' ? new GmailConnector(token) : new GraphConnector(token)

  const preventivo = await datiPreventivo(dati.quoteId, base.organizzazioneId)
  if (!preventivo) return { ok: false, errore: 'Preventivo non trovato.' }

  const pdf = await renderPreventivoPdf(preventivo)

  // Thread del cliente: dal preventivo all'opportunità, alla richiesta, al messaggio.
  const { data: quote } = await base.supabase
    .from('quotes')
    .select('opportunity_id, version')
    .eq('id', dati.quoteId)
    .eq('organization_id', base.organizzazioneId)
    .maybeSingle()

  const { data: opportunita } = quote
    ? await base.supabase
        .from('opportunities')
        .select('id, request_id')
        .eq('id', quote.opportunity_id)
        .maybeSingle()
    : { data: null }

  const { data: messaggio } = opportunita?.request_id
    ? await base.supabase
        .from('mail_messages')
        .select('thread_id')
        .eq('linked_request_id', opportunita.request_id)
        .limit(1)
        .maybeSingle()
    : { data: null }

  const bozza: BozzaEmail = {
    to: dati.a,
    cc: dati.cc,
    bcc: dati.bcc,
    subject: dati.oggetto,
    body: dati.testo,
    attachments: [
      {
        filename: `preventivo-${preventivo.numero.replace('/', '-')}.pdf`,
        mimeType: 'application/pdf',
        size: pdf.byteLength,
        contenuto: pdf,
      },
    ],
  }

  let esito: { providerMessageId: string; threadId: string }
  try {
    esito = await connettore.send(bozza, messaggio?.thread_id ?? null)
  } catch (errore) {
    return { ok: false, errore: errore instanceof Error ? errore.message : 'Invio non riuscito.' }
  }

  // Token eventualmente rinfrescati durante l'invio.
  const aggiornato = connettore.tokenAggiornato
  if (aggiornato && JSON.stringify(aggiornato) !== JSON.stringify(token)) {
    await admin
      .from('mail_accounts')
      .update({ tokens_encrypted: cifraToken(aggiornato as unknown as Record<string, unknown>) })
      .eq('id', account.id)
  }

  const adesso = new Date()
  const giorno = 24 * 60 * 60 * 1000

  if (dati.draftId) {
    await base.supabase
      .from('email_drafts')
      .update({
        status: 'sent',
        provider_draft_id: esito.providerMessageId,
        thread_id: esito.threadId,
        to_emails: dati.a,
        cc_emails: dati.cc,
        bcc_emails: dati.bcc,
        subject: dati.oggetto,
        body: dati.testo,
      })
      .eq('id', dati.draftId)
      .eq('organization_id', base.organizzazioneId)
  }

  await base.supabase
    .from('quotes')
    .update({ status: 'sent', sent_at: adesso.toISOString() })
    .eq('id', dati.quoteId)
    .eq('organization_id', base.organizzazioneId)

  if (opportunita) {
    await base.supabase
      .from('opportunities')
      .update({ stage: 'quote_sent', value_cents: preventivo.totali.totale })
      .eq('id', opportunita.id)
  }

  // P11: due follow-up pianificati, sempre da approvare.
  await base.supabase.from('followups').insert(
    [3, 7].map((giorni) => ({
      organization_id: base.organizzazioneId,
      quote_id: dati.quoteId,
      due_at: new Date(adesso.getTime() + giorni * giorno).toISOString(),
      status: 'pending' as const,
    })),
  )

  await base.supabase.from('audit_log').insert({
    organization_id: base.organizzazioneId,
    actor: base.utenteId,
    action: 'preventivo_inviato',
    entity: 'quotes',
    entity_id: dati.quoteId,
    diff: { da: account.email, a: dati.a, threadId: esito.threadId, followup: [3, 7] },
  })

  revalidatePath('/quotes')
  revalidatePath(`/quotes/${dati.quoteId}`)
  return { ok: true, threadId: esito.threadId }
}
