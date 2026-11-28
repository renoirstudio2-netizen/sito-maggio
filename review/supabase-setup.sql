-- =========================================================
-- Renoir · setup backend recensioni
-- Da eseguire nel progetto Supabase di RENOIR:
--   Dashboard → SQL Editor → New query → incolla → Run
-- Idempotente: puoi rieseguirlo senza errori.
-- =========================================================

-- 1. Tabella delle recensioni ------------------------------
create table if not exists public.review_submissions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  nome text not null,
  email text not null,
  azienda text not null,
  esperienza text not null,
  nps smallint not null check (nps between 1 and 10),
  criticita text,
  pubblicazione text not null default 'no'
    check (pubblicazione in ('si_con_nomi', 'si_anonima', 'no')),
  source text default 'renoir.site/review',
  user_agent text,
  referrer text
);

create index if not exists review_submissions_created_at_idx
  on public.review_submissions (created_at desc);

-- 2. RLS: il pubblico può solo inviare, mai leggere -------
alter table public.review_submissions enable row level security;

drop policy if exists review_submissions_public_insert on public.review_submissions;
create policy review_submissions_public_insert on public.review_submissions
  for insert to anon, authenticated with check (true);

revoke all on public.review_submissions from anon, authenticated;
grant insert on public.review_submissions to anon, authenticated;

-- 3. Password del pannello --------------------------------
create table if not exists public.review_config (
  key text primary key,
  value text not null
);

alter table public.review_config enable row level security;
revoke all on public.review_config from anon, authenticated;

-- ⚠️ CAMBIA QUESTA PASSWORD prima (o subito dopo) di eseguire:
insert into public.review_config (key, value)
values ('admin_password', 'CAMBIA-QUESTA-PASSWORD')
on conflict (key) do nothing;

-- 4. Funzione che restituisce le recensioni ----------------
create or replace function public.review_admin_list(p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  expected text;
  result jsonb;
begin
  select value into expected from public.review_config where key = 'admin_password';

  if expected is null or p_password is null or p_password <> expected then
    raise exception 'Password non valida' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc), '[]'::jsonb)
    into result
    from public.review_submissions r;

  return result;
end;
$fn$;

revoke all on function public.review_admin_list(text) from public;
grant execute on function public.review_admin_list(text) to anon, authenticated;

-- =========================================================
-- Fatto. Poi in review/config.js incolla:
--   supabaseUrl:     https://<PROJECT-REF>.supabase.co
--   supabaseAnonKey: la chiave anon / publishable
-- =========================================================
