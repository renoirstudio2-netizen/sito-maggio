-- P20 · Le trattative si muovono da sole, ma si può sempre tornare indietro.

create table if not exists opportunity_moves (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  opportunity_id uuid not null references opportunities (id) on delete cascade,
  da_stage opportunity_stage,
  a_stage opportunity_stage not null,
  motivo text not null default '',
  fonte text not null default '',
  confidenza numeric(4, 3),
  automatico boolean not null default false,
  annullata boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists opportunity_moves_org_idx
  on opportunity_moves (organization_id, created_at desc);

alter table opportunity_moves enable row level security;

drop policy if exists "opportunity_moves: lettura dei membri" on opportunity_moves;
create policy "opportunity_moves: lettura dei membri"
  on opportunity_moves for select
  using (public.is_org_member(organization_id));

drop policy if exists "opportunity_moves: scrittura dei membri" on opportunity_moves;
create policy "opportunity_moves: scrittura dei membri"
  on opportunity_moves for all
  using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));

-- Come si comporta Fasterday su ogni fase, e con quale soglia di confidenza.
alter table settings add column if not exists stage_automation jsonb
  not null default '{"quote_sent": "automatico", "negotiation": "automatico", "won": "suggerisci", "lost": "suggerisci"}'::jsonb;
alter table settings add column if not exists confidence_threshold numeric(4, 3) not null default 0.850;
