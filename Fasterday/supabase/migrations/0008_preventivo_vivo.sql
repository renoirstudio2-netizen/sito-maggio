-- P26 · Preventivo vivo ------------------------------------------------------
create table if not exists public_quote_links (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  quote_id uuid not null references quotes (id) on delete cascade,
  token text not null unique,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists public_quote_links_quote_idx on public_quote_links (quote_id);
create index if not exists public_quote_links_token_idx on public_quote_links (token);

create table if not exists public_quote_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  link_id uuid not null references public_quote_links (id) on delete cascade,
  tipo text not null check (tipo in ('apertura', 'accettazione', 'richiesta_modifica')),
  opzione text,
  nome text,
  testo text,
  created_at timestamptz not null default now()
);

create index if not exists public_quote_events_link_idx on public_quote_events (link_id, created_at desc);

alter table public_quote_links enable row level security;
alter table public_quote_events enable row level security;

drop policy if exists "public_quote_links: membri" on public_quote_links;
create policy "public_quote_links: membri" on public_quote_links
  for all using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));

drop policy if exists "public_quote_events: lettura membri" on public_quote_events;
create policy "public_quote_events: lettura membri" on public_quote_events
  for select using (public.is_org_member(organization_id));

-- P28 · Impara dalle correzioni ----------------------------------------------
create table if not exists correction_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  entita text not null,
  entita_id uuid,
  campo text not null,
  prima text,
  dopo text,
  created_at timestamptz not null default now()
);

create index if not exists correction_events_org_idx
  on correction_events (organization_id, campo, created_at desc);

create table if not exists learning_proposals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  tipo text not null check (tipo in ('regola', 'stile', 'listino')),
  descrizione text not null,
  payload jsonb not null default '{}'::jsonb,
  esempi jsonb not null default '[]'::jsonb,
  occorrenze integer not null default 0,
  stato text not null default 'proposta' check (stato in ('proposta', 'accettata', 'rifiutata')),
  snooze_until timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists learning_proposals_org_idx
  on learning_proposals (organization_id, stato, created_at desc);

alter table correction_events enable row level security;
alter table learning_proposals enable row level security;

drop policy if exists "correction_events: membri" on correction_events;
create policy "correction_events: membri" on correction_events
  for all using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));

drop policy if exists "learning_proposals: membri" on learning_proposals;
create policy "learning_proposals: membri" on learning_proposals
  for all using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));
