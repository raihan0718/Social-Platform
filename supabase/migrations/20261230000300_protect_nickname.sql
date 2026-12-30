-- Enforce server-managed nickname changes.
-- Nicknames can only be changed by trusted server-side flows (e.g. Name Change Card).
begin;

create or replace function public.protect_profile_server_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    if tg_op = 'INSERT' then
      new.is_discoverable := false;
    else
      if new.is_discoverable is distinct from old.is_discoverable then
        raise exception 'is_discoverable is managed by the platform';
      end if;
      if new.username is distinct from old.username then
        raise exception 'username is managed by the platform';
      end if;
      if new.telegram_username is distinct from old.telegram_username then
        raise exception 'telegram_username is synced from Telegram';
      end if;
      if new.display_name is distinct from old.display_name then
        raise exception 'display_name can only be changed with a Name Change Card';
      end if;
    end if;
  end if;
  return new;
end;
$$;

commit;
