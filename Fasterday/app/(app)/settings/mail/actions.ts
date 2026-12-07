'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { cifraToken } from '@/lib/crypto'
import { clientServer } from '@/lib/db/server'
import type { TokenMail } from '@/lib/mail/connector'
import { ImapSmtpConnector } from '@/lib/mail/imap'

export type Risultato = { ok: boolean; errore?: string }

/**
 * La gente scrive «https://gmail.com» dove serve «imap.gmail.com».
 * Qui si tolgono schema e percorso e si tiene solo il nome del server.
 */
function ripulisciHost(valore: string): string {
  return valore
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/.*$/, '')
    .replace(/\s+/g, '')
}

/** Traduce gli errori di rete in qualcosa che si capisce. */
function spiegaErrore(errore: unknown): string {
  const testo = errore instanceof Error ? errore.message : String(errore)

  if (testo.includes('ENOTFOUND')) {
    return 'Server non trovato. Scrivi solo il nome del server, senza https:// — per Gmail è imap.gmail.com.'
  }
  if (testo.includes('EAUTH') || /authentication|credentials|login/i.test(testo)) {
    return 'Utente o password rifiutati. Con Gmail e Outlook serve una «password per le app», non quella normale dell’account.'
  }
  if (testo.includes('ETIMEDOUT') || testo.includes('ECONNREFUSED')) {
    return 'Il server non risponde su quella porta. Prova la 993 per IMAP e la 465 per SMTP (oppure 587 con STARTTLS).'
  }
  if (testo.includes('certificate') || testo.includes('self signed')) {
    return 'Il certificato del server non è valido: togli la spunta «connessione cifrata» solo se il tuo provider lo richiede.'
  }
  return testo
}

/** Collega una casella IMAP/SMTP: si verifica subito, poi si salvano i dati cifrati. */
export async function collegaImap(formData: FormData): Promise<void> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') redirect('/login?da=%2Fsettings%2Fmail')

  const host = ripulisciHost(String(formData.get('host') ?? ''))
  const username = String(formData.get('username') ?? '').trim()
  const password = String(formData.get('password') ?? '')
  const email = String(formData.get('email') ?? '').trim() || username
  const secure = String(formData.get('secure') ?? 'on') === 'on'

  const smtpHostDichiarato = ripulisciHost(String(formData.get('smtpHost') ?? ''))
  const smtpHost =
    smtpHostDichiarato || host.replace(/^imaps?\./, (prefisso) => prefisso.replace('imap', 'smtp'))

  const token: TokenMail = {
    host,
    smtpHost,
    port: Number(formData.get('port') ?? 993) || 993,
    smtpPort: Number(formData.get('smtpPort') ?? 465) || 465,
    secure,
    username,
    password,
  }

  const torna = (messaggio: string) =>
    redirect(`/settings/mail?errore=${encodeURIComponent(messaggio)}`)

  if (!host || !host.includes('.') || !username || password.length < 4) {
    torna('Il server va scritto come nome, per esempio imap.gmail.com (senza https://).')
    return
  }

  let indirizzo = email
  try {
    const esito = await new ImapSmtpConnector(token, email).connect()
    indirizzo = esito.email || email
  } catch (errore) {
    torna(spiegaErrore(errore))
    return
  }

  const supabase = await clientServer()
  const { error } = await supabase.from('mail_accounts').upsert(
    {
      organization_id: sessione.organizzazione.id,
      user_id: sessione.utente.id,
      provider: 'imap',
      email: indirizzo,
      tokens_encrypted: cifraToken(token as unknown as Record<string, unknown>),
      scopes: ['imap', 'smtp'],
      status: 'active',
    },
    { onConflict: 'organization_id,user_id,email' },
  )

  if (error) {
    torna(`Casella non salvata: ${error.message}`)
    return
  }

  await supabase.from('audit_log').insert({
    organization_id: sessione.organizzazione.id,
    actor: sessione.utente.id,
    action: 'casella_collegata',
    entity: 'mail_accounts',
    entity_id: null,
    diff: { provider: 'imap', email: indirizzo, host },
  })

  revalidatePath('/settings/mail')
  redirect(`/settings/mail?collegata=${encodeURIComponent(indirizzo)}`)
}


/** Scollega una casella: via i token e i dati sincronizzati di quell'account. */
export async function scollegaCasella(id: string): Promise<Risultato> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false, errore: 'Sessione non valida.' }

  const supabase = await clientServer()

  const { error } = await supabase
    .from('mail_accounts')
    .delete()
    .eq('id', id)
    .eq('organization_id', sessione.organizzazione.id)

  if (error) return { ok: false, errore: error.message }

  await supabase.from('audit_log').insert({
    organization_id: sessione.organizzazione.id,
    actor: sessione.utente.id,
    action: 'casella_scollegata',
    entity: 'mail_accounts',
    entity_id: id,
    diff: {},
  })

  revalidatePath('/settings/mail')
  return { ok: true }
}
