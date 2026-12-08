-- P18 · Conversazioni della chat, una riga per conversazione.

create table if not exists conversations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default 'Nuova chat',
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists conversations_utente_idx
  on conversations (organization_id, user_id, pinned desc, updated_at desc);

alter table conversations enable row level security;

drop policy if exists "conversations: solo le proprie" on conversations;
create policy "conversations: solo le proprie"
  on conversations for all
  using (public.is_org_member(organization_id) and user_id = auth.uid())
  with check (public.is_org_member(organization_id) and user_id = auth.uid());

alter table chat_messages add column if not exists conversation_id uuid
  references conversations (id) on delete cascade;

create index if not exists chat_messages_conversazione_idx
  on chat_messages (conversation_id, created_at);
