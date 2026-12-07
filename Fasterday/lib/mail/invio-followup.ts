import { decifraToken } from '@/lib/crypto'
import type { TokenMail } from '@/lib/mail/connector'
import { creaConnettore } from '@/lib/mail/factory'

type Admin = ReturnType<typeof import('@/lib/db/admin').clientAdmin>

export type EsitoInvioFollowup = { ok: true } | { ok: false; errore: string }

/**
 * Invia un follow-up già scritto, dentro il thread del preventivo.
 * Usato sia dal pulsante «Approva» sia dall'autopilot del cron: stessa strada,
 * così non esistono due modi diversi di spedire la stessa email.
 */
export async function inviaFollowup(dati: {
  admin: Admin
  followupId: string
  organizationId: string
  automatico?: boolean
}): Promise<EsitoInvioFollowup> {
  const { admin, followupId, organizationId, automatico = false } = dati

  const { data: followup } = await admin
    .from('followups')
    .select('id, quote_id, draft_body, status')
    .eq('id', followupId)
    .eq('organization_id', organizationId)
    .maybeSingle()

  if (!followup) return { ok: false, errore: 'Follow-up non trovato.' }
  if (followup.status !== 'pending') return { ok: false, errore: 'Già gestito.' }
  if (!followup.draft_body) return { ok: false, errore: 'Testo non ancora pronto.' }

  const { data: preventivo } = await admin
    .from('quotes')
    .select('id, version, opportunity_id')
    .eq('id', followup.quote_id)
    .maybeSingle()

  const { data: opportunita } = preventivo
    ? await admin
        .from('opportunities')
        .select('customer_id')
        .eq('id', preventivo.opportunity_id)
        .maybeSingle()
    : { data: null }

  const { data: cliente } = opportunita?.customer_id
    ? await admin
        .from('customers')
        .select('email, name')
        .eq('id', opportunita.customer_id)
        .maybeSingle()
    : { data: null }

  if (!cliente?.email) return { ok: false, errore: 'Il cliente non ha un indirizzo email.' }

  const { data: casella } = await admin
    .from('mail_accounts')
    .select('provider, email, tokens_encrypted')
    .eq('organization_id', organizationId)
    .eq('status', 'active')
    .order('created_at')
    .limit(1)
    .maybeSingle()

  if (!casella) return { ok: false, errore: 'Nessuna casella collegata.' }

  const { data: bozzaPrecedente } = await admin
    .from('email_drafts')
    .select('thread_id, subject')
    .eq('quote_id', followup.quote_id)
    .eq('status', 'sent')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  const connettore = creaConnettore(
    casella.provider,
    decifraToken<TokenMail>(casella.tokens_encrypted),
    casella.email,
  )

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

  await admin
    .from('followups')
    .update({
      status: 'sent',
      sent_at: new Date().toISOString(),
      created_by_autopilot: automatico,
    })
    .eq('id', followupId)
    .eq('organization_id', organizationId)

  await admin.from('audit_log').insert({
    organization_id: organizationId,
    action: automatico ? 'followup_inviato_autopilot' : 'followup_inviato',
    entity: 'followups',
    entity_id: followupId,
    diff: { a: cliente.email },
  })

  return { ok: true }
}
