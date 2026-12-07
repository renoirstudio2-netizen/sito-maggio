'use server'

import { revalidatePath } from 'next/cache'

import { sessioneCorrente } from '@/lib/auth/sessione'
import { decifraToken } from '@/lib/crypto'
import { clientServer } from '@/lib/db/server'
import type { TokenMail } from '@/lib/mail/connector'
import { GmailConnector } from '@/lib/mail/google'
import { GraphConnector } from '@/lib/mail/microsoft'

export type Risultato = { ok: boolean; errore?: string }

/** Manda il follow-up approvato, dentro il thread del preventivo. */
export async function approvaFollowup(id: string): Promise<Risultato> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false, errore: 'Sessione non valida.' }

  const supabase = await clientServer()
  const org = sessione.organizzazione.id

  const { data: followup } = await supabase
    .from('followups')
    .select('id, quote_id, draft_body, status')
    .eq('id', id)
    .eq('organization_id', org)
    .maybeSingle()

  if (!followup) return { ok: false, errore: 'Follow-up non trovato.' }
  if (followup.status !== 'pending') return { ok: false, errore: 'Questo follow-up è già stato gestito.' }
  if (!followup.draft_body) return { ok: false, errore: 'Il testo non è ancora pronto.' }

  const { data: preventivo } = await supabase
    .from('quotes')
    .select('id, version, opportunity_id')
    .eq('id', followup.quote_id)
    .maybeSingle()

  const { data: opportunita } = preventivo
    ? await supabase
        .from('opportunities')
        .select('customer_id')
        .eq('id', preventivo.opportunity_id)
        .maybeSingle()
    : { data: null }

  const { data: cliente } = opportunita?.customer_id
    ? await supabase.from('customers').select('email, name').eq('id', opportunita.customer_id).maybeSingle()
    : { data: null }

  if (!cliente?.email) return { ok: false, errore: 'Il cliente non ha un indirizzo email.' }

  const { data: bozzaPrecedente } = await supabase
    .from('email_drafts')
    .select('thread_id, subject')
    .eq('quote_id', followup.quote_id)
    .eq('status', 'sent')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  const { clientAdmin } = await import('@/lib/db/admin')
  const admin = clientAdmin()

  const { data: account } = await admin
    .from('mail_accounts')
    .select('provider, email, tokens_encrypted')
    .eq('organization_id', org)
    .eq('user_id', sessione.utente.id)
    .eq('status', 'active')
    .order('created_at')
    .limit(1)
    .maybeSingle()

  if (!account) return { ok: false, errore: 'Nessuna casella collegata.' }

  const token = decifraToken<TokenMail>(account.tokens_encrypted)
  const connettore = account.provider === 'gmail' ? new GmailConnector(token) : new GraphConnector(token)

  try {
    await connettore.send(
      {
        to: [cliente.email],
        subject: bozzaPrecedente?.subject ?? `Preventivo ${preventivo?.version ?? 1}`,
        body: followup.draft_body,
        attachments: [],
      },
      bozzaPrecedente?.thread_id ?? null,
    )
  } catch (errore) {
    return { ok: false, errore: errore instanceof Error ? errore.message : 'Invio non riuscito.' }
  }

  await supabase.from('followups').update({ status: 'sent' }).eq('id', id).eq('organization_id', org)
  await supabase.from('audit_log').insert({
    organization_id: org,
    actor: sessione.utente.id,
    action: 'followup_inviato',
    entity: 'followups',
    entity_id: id,
    diff: { a: cliente.email },
  })

  revalidatePath('/followups')
  return { ok: true }
}

/** Salta il follow-up: il cliente ha già risposto o non serve più. */
export async function saltaFollowup(id: string): Promise<Risultato> {
  const sessione = await sessioneCorrente()
  if (sessione.stato !== 'ok') return { ok: false, errore: 'Sessione non valida.' }

  const supabase = await clientServer()
  const { error } = await supabase
    .from('followups')
    .update({ status: 'skipped' })
    .eq('id', id)
    .eq('organization_id', sessione.organizzazione.id)

  if (error) return { ok: false, errore: error.message }

  revalidatePath('/followups')
  return { ok: true }
}
