-- Allow members to update only their own read cursor.
begin;

create or replace function public.protect_conversation_member_read_cursor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or new.user_id <> auth.uid()
     or new.conversation_id is distinct from old.conversation_id
     or new.user_id is distinct from old.user_id
     or new.role is distinct from old.role
     or new.joined_at is distinct from old.joined_at
     or new.muted_until is distinct from old.muted_until then
    raise exception 'Only your conversation read cursor can be updated';
  end if;
  return new;
end;
$$;

drop trigger if exists conversation_members_protect_read_cursor on public.conversation_members;
create trigger conversation_members_protect_read_cursor
before update on public.conversation_members
for each row execute function public.protect_conversation_member_read_cursor();

drop policy if exists conversation_members_update_read_cursor on public.conversation_members;
create policy conversation_members_update_read_cursor
on public.conversation_members for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

grant update (last_read_at) on public.conversation_members to authenticated;

commit;
