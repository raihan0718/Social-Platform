-- Allow members to remove a conversation from their own inbox without affecting other members.
begin;

drop policy if exists conversation_members_delete_own on public.conversation_members;
create policy conversation_members_delete_own
on public.conversation_members for delete to authenticated
using (user_id = (select auth.uid()));

grant delete on public.conversation_members to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'conversation_members'
  ) then
    alter publication supabase_realtime add table public.conversation_members;
  end if;
end;
$$;

commit;
