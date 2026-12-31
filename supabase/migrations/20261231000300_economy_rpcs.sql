-- Mutual Space economy RPCs: atomic purchases, server-side coin grants, and Name Change Card use.
begin;

-- Trusted SECURITY DEFINER RPCs run as the database function owner. Keep normal
-- authenticated profile updates unable to change display_name directly.
create or replace function public.protect_profile_server_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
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
      if new.display_name is distinct from old.display_name
        and coalesce(current_setting('app.allow_name_change', true), '') <> 'true' then
        raise exception 'display_name requires a Name Change Card';
      end if;
      if new.display_name is distinct from old.display_name then
        raise exception 'display_name requires a Name Change Card';
      end if;
    end if;
  end if;
  return new;
end;
$function$;

-- Add the canonical item without activating it or inventing a price.
insert into public.shop_items (slug, name, description, item_type, price, is_active)
values ('name-change-card', 'Name Change Card', 'Change your Mutual Space display name.', 'name_change_card', 0, false)
on conflict (slug) do nothing;

create or replace function public.purchase_shop_item(p_item_slug text, p_quantity integer default 1)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_item public.shop_items%rowtype;
  v_wallet public.coin_wallets%rowtype;
  v_cost bigint;
  v_new_balance bigint;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > 10 then
    raise exception 'Quantity must be between 1 and 10';
  end if;

  select * into v_item
  from public.shop_items
  where slug = lower(trim(p_item_slug)) and is_active = true
  for share;
  if not found then raise exception 'Item is unavailable'; end if;

  v_cost := v_item.price * p_quantity;
  if v_cost < 0 or v_cost > 9000000000000000 then
    raise exception 'Invalid purchase total';
  end if;

  insert into public.coin_wallets(user_id, balance)
  values (v_user, 0)
  on conflict (user_id) do nothing;

  select * into v_wallet
  from public.coin_wallets
  where user_id = v_user
  for update;

  if v_wallet.balance < v_cost then raise exception 'Not enough Coins'; end if;

  update public.coin_wallets
  set balance = balance - v_cost, updated_at = now()
  where user_id = v_user
  returning balance into v_new_balance;

  insert into public.user_inventory(user_id, item_id, quantity)
  values (v_user, v_item.id, p_quantity)
  on conflict (user_id, item_id)
  do update set quantity = public.user_inventory.quantity + excluded.quantity;

  if v_cost > 0 then
    insert into public.coin_transactions(
      user_id, amount, balance_after, transaction_type, reference_type, reference_id, description
    ) values (
      v_user, -v_cost, v_new_balance, 'purchase', 'shop_item', v_item.id,
      'Purchased ' || v_item.name || ' x' || p_quantity::text
    );
  end if;

  return jsonb_build_object(
    'ok', true,
    'item_slug', v_item.slug,
    'quantity', p_quantity,
    'coins_spent', v_cost,
    'balance', v_new_balance
  );
end;
$function$;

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

  perform set_config('app.allow_name_change', 'true', true);
  update public.profiles
  set display_name = v_name
  where id = v_user;
  perform set_config('app.allow_name_change', 'false', true);
  if not found then raise exception 'Profile not found'; end if;

  return jsonb_build_object('ok', true, 'display_name', v_name);
end;
$function$;

-- Only trusted service-role code can mint or adjust Coins.
create or replace function public.grant_coins(
  p_user_id uuid,
  p_amount bigint,
  p_transaction_type text default 'grant',
  p_description text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_balance bigint;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Service role required';
  end if;
  if p_user_id is null or p_amount is null or p_amount <= 0 or p_amount > 1000000000 then
    raise exception 'Invalid Coin grant';
  end if;
  if p_transaction_type not in ('grant','reward','adjustment','refund') then
    raise exception 'Invalid transaction type';
  end if;

  insert into public.coin_wallets(user_id, balance)
  values (p_user_id, 0)
  on conflict (user_id) do nothing;

  update public.coin_wallets
  set balance = balance + p_amount, updated_at = now()
  where user_id = p_user_id
  returning balance into v_balance;

  insert into public.coin_transactions(
    user_id, amount, balance_after, transaction_type, description
  ) values (
    p_user_id, p_amount, v_balance, p_transaction_type, left(coalesce(p_description, ''), 240)
  );

  return jsonb_build_object('ok', true, 'balance', v_balance);
end;
$function$;

revoke all on function public.purchase_shop_item(text, integer) from public, anon;
revoke all on function public.use_name_change_card(text) from public, anon;
revoke all on function public.grant_coins(uuid, bigint, text, text) from public, anon, authenticated;
grant execute on function public.purchase_shop_item(text, integer) to authenticated;
grant execute on function public.use_name_change_card(text) to authenticated;
grant execute on function public.grant_coins(uuid, bigint, text, text) to service_role;

commit;
