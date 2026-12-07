'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { cifraToken } from '@/lib/crypto'
import { clientServer } from '@/lib/db/server'
import type { TokenMail } from '@/lib/mail/connector'
import { ImapSmtpConnector } from '@/lib/mail/imap'

export type Risultato = { ok: boolean; errore?: string }

/** Collega una casella IMAP/SMTP: si verifica subito, poi si salvano i dati cifrati. */
export async function collegaImap(formData: FormData): Promise<void> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') redirect('/login?da=%2Fsettings%2Fmail')

  const host = String(formData.get('host') ?? '').trim()
  const username = String(formData.get('username') ?? '').trim()
  const password = String(formData.get('password') ?? '')
  const email = String(formData.get('email') ?? '').trim() || username
  const secure = String(formData.get('secure') ?? 'on') === 'on'

  const token: TokenMail = {
    host,
    port: Number(formData.get('port') ?? 993) || 993,
    smtpPort: Number(formData.get('smtpPort') ?? 465) || 465,
    secure,
    username,
    password,
  }

  const torna = (messaggio: string) =>
    redirect(`/settings/mail?errore=${encodeURIComponent(messaggio)}`)

  if (!host || !username || password.length < 4) {
    torna('Servono server, utente e una password valida.')
    return
  }

  let indirizzo = email
  try {
    const esito = await new ImapSmtpConnector(token, email).connect()
    indirizzo = esito.email || email
  } catch (errore) {
    const messaggio = errore instanceof Error ? errore.message : 'connessione non riuscita'
    torna(`Non riesco a collegarmi: ${messaggio}`)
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
