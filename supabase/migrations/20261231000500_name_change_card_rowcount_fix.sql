-- Ensure a Name Change Card is not consumed unless the profile update succeeds.
begin;

create or replace function public.use_name_change_card(p_new_display_name text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_item_id uuid;
  v_name text := trim(coalesce(p_new_display_name, ''));
  v_inventory_id uuid;
  v_updated integer;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if char_length(v_name) < 2 or char_length(v_name) > 40 then
    raise exception 'Display name must be 2 to 40 characters';
  end if;
  if v_name ~ '[[:cntrl:]]' then raise exception 'Display name contains invalid characters'; end if;

  select id into v_item_id
  from public.shop_items
  where slug = 'name-change-card' and item_type = 'name_change_card';
  if v_item_id is null then raise exception 'Name Change Card is not configured'; end if;

  select id into v_inventory_id
  from public.user_inventory
  where user_id = v_user and item_id = v_item_id and quantity > 0
  for update;
  if v_inventory_id is null then raise exception 'You do not own a Name Change Card'; end if;

  delete from public.user_inventory where id = v_inventory_id and quantity = 1;
  if not found then
    update public.user_inventory set quantity = quantity - 1 where id = v_inventory_id;
  end if;

  perform pg_catalog.set_config('app.allow_name_change', 'true', true);
  update public.profiles
  set display_name = v_name
  where id = v_user;
  get diagnostics v_updated = row_count;
  perform pg_catalog.set_config('app.allow_name_change', 'false', true);

  if v_updated <> 1 then raise exception 'Profile not found'; end if;

  return jsonb_build_object('ok', true, 'display_name', v_name);
end;
$function$;

revoke all on function public.use_name_change_card(text) from public, anon;
grant execute on function public.use_name_change_card(text) to authenticated;

commit;
