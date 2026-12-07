-- P11 · P13 · P14 · P15 ---------------------------------------------------------
-- Cose che servono alle fasi successive: cronologia delle chat, esiti delle
-- valutazioni, momento di invio dei follow-up.

-- Follow-up: quando è partito davvero (serve al contatore «recuperati»).
alter table followups add column if not exists sent_at timestamptz;
alter table followups add column if not exists created_by_autopilot boolean not null default false;
create index if not exists followups_sent_idx on followups (organization_id, status, sent_at desc);

-- Ritenzione dei dati scelta dall'azienda (P15).
alter table settings add column if not exists retention_months integer;

-- Conversazioni con «il tuo commerciale» (P13).
create table if not exists chat_messages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('utente', 'agente')),
  content text not null,
  strumenti jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists chat_messages_utente_idx
  on chat_messages (organization_id, user_id, created_at desc);

alter table chat_messages enable row level security;

create policy "chat_messages: lettura dei propri messaggi"
  on chat_messages for select
  using (public.is_org_member(organization_id) and user_id = auth.uid());

create policy "chat_messages: inserimento dei propri messaggi"
  on chat_messages for insert
  with check (public.is_org_member(organization_id) and user_id = auth.uid());

create policy "chat_messages: cancellazione dei propri messaggi"
  on chat_messages for delete
  using (public.is_org_member(organization_id) and user_id = auth.uid());

-- Esiti delle valutazioni di precisione (P14), per confrontare le versioni.
create table if not exists eval_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references organizations (id) on delete cascade,
  prompt_version text not null default 'v1',
  casi integer not null default 0,
  metriche jsonb not null default '{}'::jsonb,
  superate boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists eval_runs_org_idx on eval_runs (organization_id, created_at desc);

alter table eval_runs enable row level security;

create policy "eval_runs: lettura dei membri"
  on eval_runs for select
  using (public.is_org_member(organization_id));

-- Opportunità ferme: indice per la vista «a rischio» della pipeline.
create index if not exists opportunities_org_updated_idx
  on opportunities (organization_id, stage, updated_at);
