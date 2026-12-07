-- 0001 — Schema Fasterday
-- Regola di progetto: ogni tabella ha organization_id, created_at, updated_at
-- e RLS che consente l'accesso ai soli membri dell'organizzazione.
-- Importi sempre in centesimi interi (integer/bigint), mai decimali.

create extension if not exists pgcrypto;

-- Tipi enumerati ---------------------------------------------------------------

create type membership_role as enum ('owner', 'member');
create type request_source as enum ('email', 'upload', 'form');
create type request_status as enum ('new', 'extracting', 'extracted', 'needs_info', 'processed', 'archived');
create type opportunity_stage as enum ('new', 'in_progress', 'quote_sent', 'negotiation', 'won', 'lost');
create type quote_status as enum ('draft', 'approved', 'sent', 'accepted', 'rejected', 'expired');
create type traffic_light as enum ('green', 'yellow', 'red');
create type followup_status as enum ('pending', 'approved', 'sent', 'skipped');
create type pricing_rule_type as enum (
  'customer_discount', 'volume_tier', 'shipping', 'lead_time', 'surcharge', 'margin_floor'
);
create type message_direction as enum ('inbound', 'outbound');
create type message_channel as enum ('email', 'form', 'note');

-- Trigger updated_at -----------------------------------------------------------

create or replace function public.set_updated_at() returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Organizzazioni e appartenenza ------------------------------------------------

create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  logo_url text,
  quote_color text not null default '#141413',
  reply_email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role membership_role not null default 'member',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

-- Helper di sicurezza: security definer per non ricadere nella RLS di memberships.
create or replace function public.is_org_member(org uuid) returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from memberships m
    where m.organization_id = org and m.user_id = auth.uid()
  );
$$;

create or replace function public.is_org_owner(org uuid) returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from memberships m
    where m.organization_id = org and m.user_id = auth.uid() and m.role = 'owner'
  );
$$;

-- Anagrafica clienti -----------------------------------------------------------

create table customers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  name text not null,
  vat text,
  email text,
  domain text,
  phone text,
  address text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Catalogo e listino -----------------------------------------------------------

create table products (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  sku text not null,
  name text not null,
  description text,
  uom text not null default 'pz',
  attributes jsonb not null default '{}'::jsonb,
  variants jsonb not null default '[]'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, sku)
);

create table price_entries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  product_id uuid not null references products (id) on delete cascade,
  unit_price_cents integer not null check (unit_price_cents >= 0),
  min_qty numeric(12, 3) not null default 1 check (min_qty > 0),
  valid_from date not null default current_date,
  valid_to date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (valid_to is null or valid_to >= valid_from)
);

create table pricing_rules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  type pricing_rule_type not null,
  params jsonb not null default '{}'::jsonb,
  priority integer not null default 100,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table commercial_terms (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  payment_terms text,
  validity_days integer not null default 30 check (validity_days > 0),
  delivery_terms text,
  notes_legal text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Richieste, opportunità, preventivi -------------------------------------------

create table requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  source request_source not null,
  raw jsonb not null default '{}'::jsonb,
  files jsonb not null default '[]'::jsonb,
  status request_status not null default 'new',
  customer_id uuid references customers (id) on delete set null,
  received_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table opportunities (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  request_id uuid references requests (id) on delete set null,
  customer_id uuid references customers (id) on delete set null,
  stage opportunity_stage not null default 'new',
  value_cents integer not null default 0 check (value_cents >= 0),
  owner_id uuid references auth.users (id) on delete set null,
  lost_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table quotes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  opportunity_id uuid not null references opportunities (id) on delete cascade,
  version integer not null default 1 check (version > 0),
  status quote_status not null default 'draft',
  traffic_light traffic_light not null default 'yellow',
  subtotal_cents integer not null default 0 check (subtotal_cents >= 0),
  vat_cents integer not null default 0 check (vat_cents >= 0),
  total_cents integer not null default 0 check (total_cents >= 0),
  margin_bps integer,
  valid_until date,
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (opportunity_id, version)
);

create table quote_lines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  quote_id uuid not null references quotes (id) on delete cascade,
  product_id uuid references products (id) on delete set null,
  description text not null,
  qty numeric(12, 3) not null check (qty > 0),
  unit_price_cents integer not null check (unit_price_cents >= 0),
  line_total_cents integer not null check (line_total_cents >= 0),
  cost_cents integer check (cost_cents >= 0),
  source jsonb not null default '{}'::jsonb,
  confidence numeric(4, 3) check (confidence >= 0 and confidence <= 1),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Comunicazioni, follow-up, impostazioni --------------------------------------

create table messages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  quote_id uuid references quotes (id) on delete cascade,
  request_id uuid references requests (id) on delete cascade,
  direction message_direction not null,
  channel message_channel not null default 'email',
  subject text,
  body text,
  thread_id text,
  sent_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table followups (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  quote_id uuid not null references quotes (id) on delete cascade,
  due_at timestamptz not null,
  draft_body text,
  status followup_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table settings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references organizations (id) on delete cascade,
  autopilot jsonb not null default '{"followup": false}'::jsonb,
  followup_days integer[] not null default '{3,7}',
  business_hours jsonb not null default '{"start":"09:00","end":"18:00","days":[1,2,3,4,5]}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table audit_log (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  actor uuid references auth.users (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id uuid,
  diff jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table eval_cases (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  input jsonb not null,
  expected jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Indici -----------------------------------------------------------------------

create index customers_org_name_idx on customers (organization_id, lower(name));
create index customers_org_domain_idx on customers (organization_id, domain);
create index customers_org_email_idx on customers (organization_id, lower(email));
create index products_org_name_idx on products (organization_id, lower(name));
create index products_org_active_idx on products (organization_id, active);
create index price_entries_product_qty_idx on price_entries (product_id, min_qty);
create index price_entries_org_valid_idx on price_entries (organization_id, valid_from desc);
create index pricing_rules_org_type_idx on pricing_rules (organization_id, type, priority);
create index requests_org_status_idx on requests (organization_id, status, received_at desc);
create index requests_org_customer_idx on requests (organization_id, customer_id);
create index opportunities_org_stage_idx on opportunities (organization_id, stage);
create index opportunities_org_customer_idx on opportunities (organization_id, customer_id);
create index quotes_org_status_idx on quotes (organization_id, status, created_at desc);
create index quotes_opportunity_idx on quotes (opportunity_id, version desc);
create index quote_lines_quote_idx on quote_lines (quote_id, position);
create index messages_org_thread_idx on messages (organization_id, thread_id);
create index messages_quote_idx on messages (quote_id);
create index followups_org_status_due_idx on followups (organization_id, status, due_at);
create index audit_log_org_created_idx on audit_log (organization_id, created_at desc);
create index audit_log_entity_idx on audit_log (entity, entity_id);
create index eval_cases_org_idx on eval_cases (organization_id);

-- updated_at automatico su ogni tabella ---------------------------------------

do $$
declare t text;
begin
  foreach t in array array[
    'organizations', 'memberships', 'customers', 'products', 'price_entries', 'pricing_rules',
    'commercial_terms', 'requests', 'opportunities', 'quotes', 'quote_lines', 'messages',
    'followups', 'settings', 'audit_log', 'eval_cases'
  ] loop
    execute format(
      'create trigger %I before update on %I for each row execute function set_updated_at()',
      t || '_updated_at', t
    );
  end loop;
end;
$$;

-- Row Level Security -----------------------------------------------------------
-- Nessuna tabella è leggibile senza appartenenza all'organizzazione.

alter table organizations enable row level security;
alter table memberships enable row level security;
alter table customers enable row level security;
alter table products enable row level security;
alter table price_entries enable row level security;
alter table pricing_rules enable row level security;
alter table commercial_terms enable row level security;
alter table requests enable row level security;
alter table opportunities enable row level security;
alter table quotes enable row level security;
alter table quote_lines enable row level security;
alter table messages enable row level security;
alter table followups enable row level security;
alter table settings enable row level security;
alter table audit_log enable row level security;
alter table eval_cases enable row level security;

-- Organizzazioni: si vede solo la propria, si crea in onboarding, si modifica da owner.
create policy organizations_select on organizations for select to authenticated using (is_org_member(id));
create policy organizations_insert on organizations for insert to authenticated with check (true);
create policy organizations_update on organizations for update to authenticated using (is_org_owner(id)) with check (is_org_owner(id));
create policy organizations_delete on organizations for delete to authenticated using (is_org_owner(id));

-- Aiuto per il primo accesso: dice se l'organizzazione ha già membri (evita ricorsione RLS).
create or replace function public.org_ha_membri(org uuid) returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from memberships m where m.organization_id = org);
$$;

create policy memberships_select on memberships for select to authenticated using (is_org_member(organization_id));
create policy memberships_insert on memberships for insert to authenticated
  with check (
    is_org_owner(organization_id)
    or (user_id = auth.uid() and role = 'owner' and not org_ha_membri(organization_id))
  );
create policy memberships_update on memberships for update to authenticated using (is_org_owner(organization_id)) with check (is_org_owner(organization_id));
create policy memberships_delete on memberships for delete to authenticated using (is_org_owner(organization_id));

-- Dati commerciali: accesso pieno ai membri dell'organizzazione.
create policy customers_select on customers for select to authenticated using (is_org_member(organization_id));
create policy customers_insert on customers for insert to authenticated with check (is_org_member(organization_id));
create policy customers_update on customers for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy customers_delete on customers for delete to authenticated using (is_org_member(organization_id));

create policy products_select on products for select to authenticated using (is_org_member(organization_id));
create policy products_insert on products for insert to authenticated with check (is_org_member(organization_id));
create policy products_update on products for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy products_delete on products for delete to authenticated using (is_org_member(organization_id));

create policy price_entries_select on price_entries for select to authenticated using (is_org_member(organization_id));
create policy price_entries_insert on price_entries for insert to authenticated with check (is_org_member(organization_id));
create policy price_entries_update on price_entries for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy price_entries_delete on price_entries for delete to authenticated using (is_org_member(organization_id));

create policy pricing_rules_select on pricing_rules for select to authenticated using (is_org_member(organization_id));
create policy pricing_rules_insert on pricing_rules for insert to authenticated with check (is_org_member(organization_id));
create policy pricing_rules_update on pricing_rules for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy pricing_rules_delete on pricing_rules for delete to authenticated using (is_org_member(organization_id));

create policy commercial_terms_select on commercial_terms for select to authenticated using (is_org_member(organization_id));
create policy commercial_terms_insert on commercial_terms for insert to authenticated with check (is_org_member(organization_id));
create policy commercial_terms_update on commercial_terms for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy commercial_terms_delete on commercial_terms for delete to authenticated using (is_org_member(organization_id));

create policy requests_select on requests for select to authenticated using (is_org_member(organization_id));
create policy requests_insert on requests for insert to authenticated with check (is_org_member(organization_id));
create policy requests_update on requests for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy requests_delete on requests for delete to authenticated using (is_org_member(organization_id));

create policy opportunities_select on opportunities for select to authenticated using (is_org_member(organization_id));
create policy opportunities_insert on opportunities for insert to authenticated with check (is_org_member(organization_id));
create policy opportunities_update on opportunities for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy opportunities_delete on opportunities for delete to authenticated using (is_org_member(organization_id));

create policy quotes_select on quotes for select to authenticated using (is_org_member(organization_id));
create policy quotes_insert on quotes for insert to authenticated with check (is_org_member(organization_id));
create policy quotes_update on quotes for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy quotes_delete on quotes for delete to authenticated using (is_org_member(organization_id));

create policy quote_lines_select on quote_lines for select to authenticated using (is_org_member(organization_id));
create policy quote_lines_insert on quote_lines for insert to authenticated with check (is_org_member(organization_id));
create policy quote_lines_update on quote_lines for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy quote_lines_delete on quote_lines for delete to authenticated using (is_org_member(organization_id));

create policy messages_select on messages for select to authenticated using (is_org_member(organization_id));
create policy messages_insert on messages for insert to authenticated with check (is_org_member(organization_id));
create policy messages_update on messages for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy messages_delete on messages for delete to authenticated using (is_org_member(organization_id));

create policy followups_select on followups for select to authenticated using (is_org_member(organization_id));
create policy followups_insert on followups for insert to authenticated with check (is_org_member(organization_id));
create policy followups_update on followups for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy followups_delete on followups for delete to authenticated using (is_org_member(organization_id));

create policy settings_select on settings for select to authenticated using (is_org_member(organization_id));
create policy settings_insert on settings for insert to authenticated with check (is_org_member(organization_id));
create policy settings_update on settings for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy settings_delete on settings for delete to authenticated using (is_org_member(organization_id));

create policy eval_cases_select on eval_cases for select to authenticated using (is_org_member(organization_id));
create policy eval_cases_insert on eval_cases for insert to authenticated with check (is_org_member(organization_id));
create policy eval_cases_update on eval_cases for update to authenticated using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy eval_cases_delete on eval_cases for delete to authenticated using (is_org_member(organization_id));

-- Registro di audit: si consulta e si scrive, non si modifica né si cancella.
create policy audit_log_select on audit_log for select to authenticated using (is_org_member(organization_id));
create policy audit_log_insert on audit_log for insert to authenticated with check (is_org_member(organization_id));
