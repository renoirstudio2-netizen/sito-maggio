-- 0002 — Caselle email del cliente (integrazione diretta, niente provider condiviso)
-- Ogni utente collega la propria casella: i token sono cifrati in AES-GCM
-- applicativo (lib/crypto.ts), quindi il testo cifrato non è leggibile nemmeno
-- da un client autenticato senza la chiave presente solo sul server.

create type mail_provider as enum ('gmail', 'graph', 'imap');
create type mail_direction as enum ('inbound', 'outbound');
create type draft_status as enum ('draft', 'sent');

create table mail_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  provider mail_provider not null,
  email text not null,
  tokens_encrypted text not null,
  scopes text[] not null default '{}',
  status text not null default 'active',
  sync_cursor text,
  last_sync_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, user_id, email)
);

create table mail_messages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  mail_account_id uuid not null references mail_accounts (id) on delete cascade,
  provider_message_id text not null,
  thread_id text not null,
  direction mail_direction not null,
  from_email text,
  from_name text,
  to_emails text[] not null default '{}',
  subject text,
  body_text text,
  attachments jsonb not null default '[]'::jsonb,
  received_at timestamptz not null,
  is_request boolean not null default false,
  linked_request_id uuid references requests (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (mail_account_id, provider_message_id)
);

create table email_drafts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  quote_id uuid not null references quotes (id) on delete cascade,
  mail_account_id uuid references mail_accounts (id) on delete set null,
  to_emails text[] not null default '{}',
  cc_emails text[] not null default '{}',
  bcc_emails text[] not null default '{}',
  subject text,
  body text,
  attachments jsonb not null default '[]'::jsonb,
  status draft_status not null default 'draft',
  provider_draft_id text,
  thread_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index mail_accounts_org_idx on mail_accounts (organization_id, status);
create index mail_messages_org_received_idx on mail_messages (organization_id, received_at desc);
create index mail_messages_thread_idx on mail_messages (mail_account_id, thread_id);
create index mail_messages_request_idx on mail_messages (linked_request_id);
create index email_drafts_quote_idx on email_drafts (quote_id, created_at desc);

do $$
declare t text;
begin
  foreach t in array array['mail_accounts', 'mail_messages', 'email_drafts'] loop
    execute format('alter table %I enable row level security', t);
    execute format(
      'create trigger %I before update on %I for each row execute function set_updated_at()',
      t || '_updated_at', t
    );
    execute format(
      'create policy %I on %I for select to authenticated using (is_org_member(organization_id))',
      t || '_select', t
    );
    execute format(
      'create policy %I on %I for insert to authenticated with check (is_org_member(organization_id))',
      t || '_insert', t
    );
    execute format(
      'create policy %I on %I for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id))',
      t || '_update', t
    );
    execute format(
      'create policy %I on %I for delete to authenticated using (is_org_member(organization_id))',
      t || '_delete', t
    );
  end loop;
end;
$$;

-- Il testo cifrato dei token non deve uscire dalle API: si legge solo lato server
-- con la chiave MAIL_TOKEN_KEY. Si toglie la colonna dal select dei client.
revoke select (tokens_encrypted) on mail_accounts from authenticated, anon;

comment on column mail_accounts.tokens_encrypted is
  'Access e refresh token cifrati con AES-256-GCM (lib/crypto.ts). Chiave in MAIL_TOKEN_KEY.';
