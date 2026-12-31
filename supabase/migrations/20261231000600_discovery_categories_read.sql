-- Allow discovery clients to read category selections only for discoverable profiles.
begin;
drop policy if exists seeking_categories_read_discoverable on public.user_seeking_categories;
create policy seeking_categories_read_discoverable
on public.user_seeking_categories for select to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = user_seeking_categories.user_id
      and p.is_discoverable = true
      and not public.is_blocked_between((select auth.uid()), p.id)
  )
);
commit;
