-- Telegram webhook idempotency ledger.
-- Edge Function uses the service-role client; clients cannot read or mutate this table.
begin;

create table if not exists public.telegram_webhook_updates (
  update_id bigint primary key,
  status text not null default 'processing'
    check (status in ('processing', 'processed')),
  created_at timestamptz not null default now()
);

create index if not exists telegram_webhook_updates_created_idx
  on public.telegram_webhook_updates (created_at);

alter table public.telegram_webhook_updates enable row level security;
revoke all on table public.telegram_webhook_updates from anon, authenticated;
grant all on table public.telegram_webhook_updates to service_role;

commit;
