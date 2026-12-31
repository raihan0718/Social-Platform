-- Secure direct conversation creation for Mutual Space.
begin;

create or replace function public.open_direct_conversation(p_other_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_me uuid := auth.uid();
  v_low uuid;
  v_high uuid;
  v_conversation_id uuid;
begin
  if v_me is null then raise exception 'Authentication required'; end if;
  if p_other_user_id is null or p_other_user_id = v_me then
    raise exception 'Invalid conversation member';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = p_other_user_id and p.is_discoverable = true
  ) then
    raise exception 'This profile is not available';
  end if;

  if public.is_blocked_between(v_me, p_other_user_id) then
    raise exception 'Conversation unavailable';
  end if;

  v_low := least(v_me, p_other_user_id);
  v_high := greatest(v_me, p_other_user_id);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_low::text || ':' || v_high::text, 0));

  select c.id into v_conversation_id
  from public.conversations c
  where c.conversation_type = 'direct'
    and exists (
      select 1 from public.conversation_members cm
      where cm.conversation_id = c.id and cm.user_id = v_low
    )
    and exists (
      select 1 from public.conversation_members cm
      where cm.conversation_id = c.id and cm.user_id = v_high
    )
    and (
      select count(*) from public.conversation_members cm
      where cm.conversation_id = c.id
    ) = 2
  limit 1;

  if v_conversation_id is null then
    insert into public.conversations(conversation_type, created_by)
    values ('direct', v_me)
    returning id into v_conversation_id;

    insert into public.conversation_members(conversation_id, user_id, role)
    values (v_conversation_id, v_me, 'member'), (v_conversation_id, p_other_user_id, 'member');
  end if;

  return v_conversation_id;
end;
$function$;

revoke all on function public.open_direct_conversation(uuid) from public, anon;
grant execute on function public.open_direct_conversation(uuid) to authenticated;

commit;
