-- Mutual Space: make registered accounts appear in Discovery by default.
-- Temporarily disable only the profile protection trigger for this controlled migration update.
begin;

do $migration$
declare
  trigger_name text;
begin
  for trigger_name in
    select t.tgname
    from pg_trigger t
    join pg_proc p on p.oid = t.tgfoid
    join pg_namespace n on n.oid = p.pronamespace
    where t.tgrelid = 'public.profiles'::regclass
      and not t.tgisinternal
      and n.nspname = 'public'
      and p.proname = 'protect_profile_server_fields'
  loop
    execute format('alter table public.profiles disable trigger %I', trigger_name);
  end loop;

  update public.profiles
  set is_discoverable = true
  where is_discoverable is distinct from true;

  for trigger_name in
    select t.tgname
    from pg_trigger t
    join pg_proc p on p.oid = t.tgfoid
    join pg_namespace n on n.oid = p.pronamespace
    where t.tgrelid = 'public.profiles'::regclass
      and not t.tgisinternal
      and n.nspname = 'public'
      and p.proname = 'protect_profile_server_fields'
  loop
    execute format('alter table public.profiles enable trigger %I', trigger_name);
  end loop;
end;
$migration$;

commit;
