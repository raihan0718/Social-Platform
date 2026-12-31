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

create or replace function public.claim_telegram_webhook_update(p_update_id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  claimed boolean;
begin
  insert into public.telegram_webhook_updates (update_id, status, created_at)
  values (p_update_id, 'processing', now())
  on conflict (update_id) do update
    set status = 'processing', created_at = now()
    where public.telegram_webhook_updates.status = 'processing'
      and public.telegram_webhook_updates.created_at < now() - interval '2 minutes'
  returning true into claimed;

  return coalesce(claimed, false);
end;
$function$;

revoke all on function public.claim_telegram_webhook_update(bigint) from public, anon, authenticated;
grant execute on function public.claim_telegram_webhook_update(bigint) to service_role;

commit;
