-- Track when incoming messages reach a member's inbox/device.
begin;

alter table public.messages
  add column if not exists delivered_at timestamptz;

create or replace function public.mark_conversation_messages_delivered(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.conversation_members cm
    where cm.conversation_id = p_conversation_id and cm.user_id = auth.uid()
  ) then
    raise exception 'Conversation membership required';
  end if;

  update public.messages
  set delivered_at = coalesce(delivered_at, now())
  where conversation_id = p_conversation_id
    and sender_id <> auth.uid()
    and deleted_at is null
    and delivered_at is null;
end;
$$;

revoke all on function public.mark_conversation_messages_delivered(uuid) from public;
grant execute on function public.mark_conversation_messages_delivered(uuid) to authenticated;

commit;
