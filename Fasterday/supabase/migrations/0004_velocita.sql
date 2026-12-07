-- P16 · Velocità: una query sola per la home, indici per i filtri veri.

/*
 * La home faceva 7 query + 1 di sessione. Questa funzione ne fa una sola e
 * restituisce già la forma che serve alla pagina.
 * security invoker: la RLS dell'utente resta attiva, non si allarga niente.
 */
create or replace function public.riepilogo_home(p_org uuid)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'nuoveRichieste', (
      select count(*) from requests
      where organization_id = p_org and status = 'new'
    ),
    'preventiviDaApprovare', (
      select count(*) from quotes
      where organization_id = p_org and status = 'draft'
    ),
    'followupDaInviare', (
      select count(*) from followups
      where organization_id = p_org and status = 'pending'
    ),
    'offerteAperteCents', coalesce((
      select sum(value_cents) from opportunities
      where organization_id = p_org
        and stage in ('new', 'in_progress', 'quote_sent', 'negotiation')
    ), 0),
    'ultimeRichieste', coalesce((
      select jsonb_agg(riga) from (
        select id, raw, received_at
        from requests
        where organization_id = p_org and status = 'new'
        order by received_at desc
        limit 5
      ) riga
    ), '[]'::jsonb),
    'ultimiPreventivi', coalesce((
      select jsonb_agg(riga) from (
        select id, version, total_cents, created_at
        from quotes
        where organization_id = p_org and status = 'draft'
        order by created_at desc
        limit 5
      ) riga
    ), '[]'::jsonb),
    'prossimiFollowup', coalesce((
      select jsonb_agg(riga) from (
        select id, due_at, quote_id
        from followups
        where organization_id = p_org and status = 'pending'
        order by due_at
        limit 5
      ) riga
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.riepilogo_home(uuid) from public;
grant execute on function public.riepilogo_home(uuid) to authenticated;

-- Indici per le query che girano davvero (filtro + ordinamento insieme).
create index if not exists followups_org_status_due_idx
  on followups (organization_id, status, due_at);
create index if not exists requests_org_status_received_idx
  on requests (organization_id, status, received_at desc);
create index if not exists quote_lines_org_quote_idx
  on quote_lines (organization_id, quote_id);
create index if not exists mail_messages_account_provider_idx
  on mail_messages (mail_account_id, provider_message_id);
create index if not exists mail_messages_account_thread_idx
  on mail_messages (mail_account_id, thread_id);
create index if not exists email_drafts_quote_idx
  on email_drafts (quote_id, created_at desc);
