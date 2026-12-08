-- P20 (chiusura) · P21 · P22 · P23 · P24 · P25 --------------------------------

-- P20: dopo quanti giorni una trattativa è «ferma».
alter table settings add column if not exists stale_days integer not null default 5;

-- P21: versioni del listino e mappature salvate per fornitore.
create table if not exists price_list_versions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  source_name text not null default '',
  product_count integer not null default 0,
  snapshot jsonb not null default '[]'::jsonb,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists price_list_versions_org_idx on price_list_versions (organization_id, created_at desc);

create table if not exists import_maps (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  supplier text not null default '',
  mapping jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists import_maps_org_idx on import_maps (organization_id, supplier);

-- P22: sequenze di uscita.
create table if not exists sequences (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  name text not null,
  active boolean not null default true,
  approval_mode text not null default 'manuale' check (approval_mode in ('manuale', 'automatico')),
  daily_limit integer not null default 20,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists sequence_steps (
  id uuid primary key default gen_random_uuid(),
  sequence_id uuid not null references sequences (id) on delete cascade,
  position integer not null default 0,
  delay_days integer not null default 3,
  subject text,
  body text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists sequence_steps_seq_idx on sequence_steps (sequence_id, position);

create table if not exists sequence_enrollments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  sequence_id uuid not null references sequences (id) on delete cascade,
  quote_id uuid not null references quotes (id) on delete cascade,
  step integer not null default 0,
  status text not null default 'attivo' check (status in ('attivo', 'fermo', 'risposto', 'completato')),
  next_at timestamptz,
  created_at timestamptz not null default now(),
  unique (sequence_id, quote_id)
);
create index if not exists sequence_enrollments_org_idx on sequence_enrollments (organization_id, status, next_at);

-- P23: il documento del preventivo come modello a blocchi.
create table if not exists quote_documents (
  quote_id uuid primary key references quotes (id) on delete cascade,
  organization_id uuid not null references organizations (id) on delete cascade,
  document jsonb not null default '{"blocchi": []}'::jsonb,
  updated_at timestamptz not null default now()
);

-- P25: i tre livelli del preventivo.
create table if not exists quote_options (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  quote_id uuid not null references quotes (id) on delete cascade,
  livello text not null check (livello in ('base', 'consigliata', 'premium')),
  nome text not null default '',
  perche text not null default '',
  righe jsonb not null default '[]'::jsonb,
  total_cents integer not null default 0,
  margin_bps integer,
  attiva boolean not null default true,
  created_at timestamptz not null default now(),
  unique (quote_id, livello)
);

-- RLS per tutte le tabelle nuove: membri dell'organizzazione, niente altro.
do $$
declare
  tabella text;
begin
  foreach tabella in array array['price_list_versions', 'import_maps', 'sequences', 'sequence_enrollments', 'quote_documents', 'quote_options']
  loop
    execute format('alter table %I enable row level security', tabella);
    execute format('drop policy if exists "%s: membri" on %I', tabella, tabella);
    execute format('create policy "%s: membri" on %I using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id))', tabella, tabella);
  end loop;
end $$;

-- sequence_steps non ha organization_id: si passa dalla sequenza.
alter table sequence_steps enable row level security;
drop policy if exists "sequence_steps: tramite sequenza" on sequence_steps;
create policy "sequence_steps: tramite sequenza"
  on sequence_steps for all
  using (exists (select 1 from sequences s where s.id = sequence_steps.sequence_id and public.is_org_member(s.organization_id)))
  with check (exists (select 1 from sequences s where s.id = sequence_steps.sequence_id and public.is_org_member(s.organization_id)));
