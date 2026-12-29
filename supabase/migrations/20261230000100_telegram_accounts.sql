-- Mutual Space — Telegram account linking
-- Apply after 20261229000100_initial_schema.sql.

begin;

alter table public.profiles
  add column if not exists telegram_username text;

create table if not exists public.telegram_accounts (
  telegram_user_id bigint primary key,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  telegram_username text,
  linked_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger telegram_accounts_set_updated_at
before update on public.telegram_accounts
for each row execute function public.set_updated_at();

alter table public.telegram_accounts enable row level security;
revoke all on public.telegram_accounts from anon, authenticated;

comment on table public.telegram_accounts is
  'Private Telegram identity mapping. Access only from trusted service-role Edge Functions.';
comment on column public.profiles.telegram_username is
  'Latest synced Telegram username; display-only and not a login identifier.';

commit;
