import type { MessaggioEmail } from './connector'
import type { PortaSincronizzazione } from './sincronizza'
import type { StatoThread } from './thread'

type Admin = ReturnType<typeof import('@/lib/db/admin').clientAdmin>

/**
 * Porta di sincronizzazione su Supabase.
 * Usa il client privilegiato: il cron gira senza utente, quindi la RLS non
 * avrebbe un `auth.uid()` da cui partire.
 */
export function portaSupabase(
  admin: Admin,
  accountId: string,
  organizzazioneId: string,
): PortaSincronizzazione {
  return {
    async cursore() {
      const { data } = await admin
        .from('mail_accounts')
        .select('sync_cursor')
        .eq('id', accountId)
        .maybeSingle()
      return data?.sync_cursor ?? null
    },

    async salvaCursore(cursore) {
      await admin
        .from('mail_accounts')
        .update({ sync_cursor: cursore, last_sync_at: new Date().toISOString(), status: 'active' })
        .eq('id', accountId)
    },

    async salvaMessaggio(messaggio: MessaggioEmail, dati) {
      await admin.from('mail_messages').upsert(
        {
          organization_id: organizzazioneId,
          mail_account_id: accountId,
          provider_message_id: messaggio.providerMessageId,
          thread_id: messaggio.threadId,
          direction: 'inbound',
          from_email: messaggio.from.email,
          from_name: messaggio.from.name ?? null,
          to_emails: messaggio.to,
          subject: messaggio.subject,
          body_text: messaggio.bodyText,
          attachments: messaggio.attachments.map(({ contenuto, ...resto }) => resto),
          received_at: messaggio.receivedAt.toISOString(),
          is_request: dati.richiesta,
          linked_request_id: dati.requestId,
        },
        { onConflict: 'mail_account_id,provider_message_id' },
      )
    },

    async creaRichiesta(messaggio: MessaggioEmail) {
      const { data: esistente } = await admin
        .from('customers')
        .select('id')
        .eq('organization_id', organizzazioneId)
        .eq('email', messaggio.from.email)
        .maybeSingle()

      let clienteId = esistente?.id ?? null

      if (!clienteId) {
        const { data: nuovo } = await admin
          .from('customers')
          .insert({
            organization_id: organizzazioneId,
            name: messaggio.from.name ?? messaggio.from.email,
            email: messaggio.from.email,
            domain: messaggio.from.email.split('@')[1] ?? null,
          })
          .select('id')
          .single()
        clienteId = nuovo?.id ?? null
      }

      const { data: richiesta } = await admin
        .from('requests')
        .insert({
          organization_id: organizzazioneId,
          source: 'email',
          status: 'new',
          customer_id: clienteId,
          raw: {
            oggetto: messaggio.subject,
            testo: messaggio.bodyText,
            email: messaggio.from.email,
            nome: messaggio.from.name ?? null,
            threadId: messaggio.threadId,
            providerMessageId: messaggio.providerMessageId,
          },
        })
        .select('id')
        .single()

      if (!richiesta) throw new Error('Richiesta non creata')

      await admin.from('opportunities').insert({
        organization_id: organizzazioneId,
        request_id: richiesta.id,
        customer_id: clienteId,
        stage: 'new',
        value_cents: 0,
      })

      return richiesta.id
    },

    async statoThread(threadId): Promise<StatoThread> {
      const { data: messaggi } = await admin
        .from('mail_messages')
        .select('linked_request_id')
        .eq('mail_account_id', accountId)
        .eq('thread_id', threadId)
        .not('linked_request_id', 'is', null)
        .limit(1)

      const requestId = messaggi?.[0]?.linked_request_id ?? null
      if (!requestId) return { quoteId: null, followupPendenti: 0, stage: null }

      const { data: opportunita } = await admin
        .from('opportunities')
        .select('id, stage')
        .eq('organization_id', organizzazioneId)
        .eq('request_id', requestId)
        .maybeSingle()

      if (!opportunita) return { quoteId: null, followupPendenti: 0, stage: null }

      const { data: preventivo } = await admin
        .from('quotes')
        .select('id')
        .eq('organization_id', organizzazioneId)
        .eq('opportunity_id', opportunita.id)
        .eq('status', 'sent')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (!preventivo) {
        return { quoteId: null, followupPendenti: 0, stage: opportunita.stage }
      }

      const { count } = await admin
        .from('followups')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', organizzazioneId)
        .eq('quote_id', preventivo.id)
        .eq('status', 'pending')

      return { quoteId: preventivo.id, followupPendenti: count ?? 0, stage: opportunita.stage }
    },

    async rispostaCliente(threadId, azione) {
      const { data: messaggi } = await admin
        .from('mail_messages')
        .select('linked_request_id')
        .eq('mail_account_id', accountId)
        .eq('thread_id', threadId)
        .not('linked_request_id', 'is', null)
        .limit(1)

      const requestId = messaggi?.[0]?.linked_request_id ?? null
      if (!requestId) return

      const { data: opportunita } = await admin
        .from('opportunities')
        .select('id')
        .eq('organization_id', organizzazioneId)
        .eq('request_id', requestId)
        .maybeSingle()

      if (!opportunita) return

      if (azione.spostaInNegoziazione) {
        await admin.from('opportunities').update({ stage: 'negotiation' }).eq('id', opportunita.id)
      }

      if (azione.annullaFollowup) {
        const { data: preventivi } = await admin
          .from('quotes')
          .select('id')
          .eq('organization_id', organizzazioneId)
          .eq('opportunity_id', opportunita.id)

        for (const preventivo of preventivi ?? []) {
          await admin
            .from('followups')
            .update({ status: 'skipped' })
            .eq('quote_id', preventivo.id)
            .eq('status', 'pending')
        }
      }

      await admin.from('audit_log').insert({
        organization_id: organizzazioneId,
        action: 'risposta_cliente',
        entity: 'opportunities',
        entity_id: opportunita.id,
        diff: { threadId, notifica: azione.notifica },
      })
    },

    /**
     * P20: la risposta del cliente può spostare la trattativa.
     * Si passa dall'opportunità collegata al thread, mai da un ID indovinato.
     */
    async valutaRisposta(messaggio) {
      const { data: collegati } = await admin
        .from('mail_messages')
        .select('linked_request_id')
        .eq('mail_account_id', accountId)
        .eq('thread_id', messaggio.threadId)
        .not('linked_request_id', 'is', null)
        .limit(1)

      const requestId = collegati?.[0]?.linked_request_id ?? null
      if (!requestId) return

      const { data: opportunita } = await admin
        .from('opportunities')
        .select('id')
        .eq('organization_id', organizzazioneId)
        .eq('request_id', requestId)
        .maybeSingle()

      if (!opportunita) return

      const { valutaRispostaCliente } = await import('@/lib/pipeline/muovi')
      await valutaRispostaCliente({
        organizzazioneId,
        opportunitaId: opportunita.id,
        testo: messaggio.bodyText,
        fonte: `email ${messaggio.from.email}`,
      })
    },
  } as PortaSincronizzazione
}
