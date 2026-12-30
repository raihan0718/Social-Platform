-- Mutual Space backend foundation (additive, idempotent)
-- Apply AFTER migrations 001-004. This migration adds messaging, activity,
-- streak, economy, and post interaction storage. Sensitive writes remain server-only.

begin;

-- Keep current category IDs/relations intact while aligning active catalog labels.
update public.categories
set name = 'Family', description = 'Find non-romantic fictional family-role collaborators.'
where slug = 'rp-family';
update public.categories
set name = 'Creative', description = 'Collaborate on stories, prompts and creative projects.'
where slug = 'rp-collaborator';
insert into public.categories (slug, name, description, sort_order, is_active)
values
  ('soulmate', 'Soulmate', 'A meaningful, age-appropriate community connection; not a dating or romantic matching feature.', 40, true)
on conflict (slug) do update
set name = excluded.name, description = excluded.description, sort_order = excluded.sort_order, is_active = true;

-- Post interactions.
create table if not exists public.post_reposts (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create table if not exists public.post_bookmarks (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists post_reposts_user_idx on public.post_reposts(user_id, created_at desc);
create index if not exists post_bookmarks_user_idx on public.post_bookmarks(user_id, created_at desc);

-- Conversations are created by trusted backend logic; clients can read only their own.
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  conversation_type text not null default 'direct' check (conversation_type in ('direct','group')),
  title text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','member')),
  joined_at timestamptz not null default now(),
  last_read_at timestamptz,
  muted_until timestamptz,
  primary key (conversation_id, user_id)
);
create index if not exists conversation_members_user_idx on public.conversation_members(user_id, joined_at desc);

create or replace function public.is_conversation_member(p_conversation_id uuid, p_user_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.conversation_members cm
    where cm.conversation_id = p_conversation_id and cm.user_id = p_user_id
  );
$$;
revoke all on function public.is_conversation_member(uuid, uuid) from public;
grant execute on function public.is_conversation_member(uuid, uuid) to authenticated;

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 5000),
  media_path text,
  message_type text not null default 'text' check (message_type in ('text','image','system')),
  reply_to uuid references public.messages(id) on delete set null,
  edited_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  constraint messages_content_required check (char_length(trim(body)) > 0 or media_path is not null or message_type = 'system')
);
create index if not exists messages_conversation_created_idx on public.messages(conversation_id, created_at desc);
create index if not exists messages_sender_created_idx on public.messages(sender_id, created_at desc);

-- Activity notifications are inserted by trusted server-side functions only.
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  notification_type text not null check (notification_type in ('connection','message','like','comment','repost','mention','system','moderation')),
  entity_type text,
  entity_id uuid,
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '' check (char_length(body) <= 500),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_inbox_idx on public.notifications(user_id, created_at desc);
create index if not exists notifications_unread_idx on public.notifications(user_id) where read_at is null;

-- Streak records are server-managed; no client-side increments.
create table if not exists public.login_streaks (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  current_days integer not null default 0 check (current_days >= 0),
  best_days integer not null default 0 check (best_days >= current_days),
  last_qualified_date date,
  updated_at timestamptz not null default now()
);
create table if not exists public.chat_streaks (
  conversation_id uuid primary key references public.conversations(id) on delete cascade,
  current_days integer not null default 0 check (current_days >= 0),
  best_days integer not null default 0 check (best_days >= current_days),
  last_qualified_date date,
  updated_at timestamptz not null default now()
);

-- Economy ledger: clients may read balances/history, but cannot mint or spend coins directly.
create table if not exists public.coin_wallets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  balance bigint not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now()
);
create table if not exists public.coin_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount bigint not null check (amount <> 0),
  balance_after bigint not null check (balance_after >= 0),
  transaction_type text not null check (transaction_type in ('grant','purchase','refund','reward','adjustment')),
  reference_type text,
  reference_id uuid,
  description text not null default '' check (char_length(description) <= 240),
  created_at timestamptz not null default now()
);
create index if not exists coin_transactions_user_idx on public.coin_transactions(user_id, created_at desc);
create table if not exists public.shop_items (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null default '',
  item_type text not null check (item_type in ('name_change_card','profile_cosmetic','badge','other')),
  price bigint not null check (price >= 0),
  is_active boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.user_inventory (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  item_id uuid not null references public.shop_items(id) on delete restrict,
  quantity integer not null default 1 check (quantity > 0),
  acquired_at timestamptz not null default now(),
  expires_at timestamptz,
  unique (user_id, item_id)
);
create index if not exists user_inventory_user_idx on public.user_inventory(user_id, acquired_at desc);

-- Basic per-user preferences; values are private to the owner.
create table if not exists public.user_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  theme text not null default 'dark' check (theme in ('dark','light','system')),
  reduced_motion boolean not null default false,
  push_notifications boolean not null default true,
  show_activity_status boolean not null default true,
  updated_at timestamptz not null default now()
);

-- Consistent updated_at triggers (drop/recreate for safe reruns).
drop trigger if exists conversations_set_updated_at on public.conversations;
create trigger conversations_set_updated_at before update on public.conversations
for each row execute function public.set_updated_at();
drop trigger if exists coin_wallets_set_updated_at on public.coin_wallets;
create trigger coin_wallets_set_updated_at before update on public.coin_wallets
for each row execute function public.set_updated_at();
drop trigger if exists shop_items_set_updated_at on public.shop_items;
create trigger shop_items_set_updated_at before update on public.shop_items
for each row execute function public.set_updated_at();
drop trigger if exists user_settings_set_updated_at on public.user_settings;
create trigger user_settings_set_updated_at before update on public.user_settings
for each row execute function public.set_updated_at();

-- Enable RLS on every new table.
alter table public.post_reposts enable row level security;
alter table public.post_bookmarks enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;
alter table public.login_streaks enable row level security;
alter table public.chat_streaks enable row level security;
alter table public.coin_wallets enable row level security;
alter table public.coin_transactions enable row level security;
alter table public.shop_items enable row level security;
alter table public.user_inventory enable row level security;
alter table public.user_settings enable row level security;

-- Idempotent policies.
drop policy if exists post_reposts_read_visible on public.post_reposts;
create policy post_reposts_read_visible on public.post_reposts for select to authenticated
using (exists (select 1 from public.posts p where p.id = post_id and p.status = 'published' and not public.is_blocked_between((select auth.uid()), p.author_id)));
drop policy if exists post_reposts_insert_self on public.post_reposts;
create policy post_reposts_insert_self on public.post_reposts for insert to authenticated
with check (user_id = (select auth.uid()) and exists (select 1 from public.posts p where p.id = post_id and p.status = 'published' and not public.is_blocked_between((select auth.uid()), p.author_id)));
drop policy if exists post_reposts_delete_self on public.post_reposts;
create policy post_reposts_delete_self on public.post_reposts for delete to authenticated
using (user_id = (select auth.uid()));

drop policy if exists post_bookmarks_read_self on public.post_bookmarks;
create policy post_bookmarks_read_self on public.post_bookmarks for select to authenticated
using (user_id = (select auth.uid()));
drop policy if exists post_bookmarks_insert_self on public.post_bookmarks;
create policy post_bookmarks_insert_self on public.post_bookmarks for insert to authenticated
with check (user_id = (select auth.uid()) and exists (select 1 from public.posts p where p.id = post_id and p.status = 'published' and not public.is_blocked_between((select auth.uid()), p.author_id)));
drop policy if exists post_bookmarks_delete_self on public.post_bookmarks;
create policy post_bookmarks_delete_self on public.post_bookmarks for delete to authenticated
using (user_id = (select auth.uid()));

drop policy if exists conversations_read_member on public.conversations;
create policy conversations_read_member on public.conversations for select to authenticated
using (public.is_conversation_member(id, (select auth.uid())));
drop policy if exists conversation_members_read_member on public.conversation_members;
create policy conversation_members_read_member on public.conversation_members for select to authenticated
using (public.is_conversation_member(conversation_id, (select auth.uid())));
drop policy if exists messages_read_member on public.messages;
create policy messages_read_member on public.messages for select to authenticated
using (public.is_conversation_member(conversation_id, (select auth.uid())));
drop policy if exists messages_insert_member on public.messages;
create policy messages_insert_member on public.messages for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and public.is_conversation_member(conversation_id, (select auth.uid()))
  and not exists (
    select 1 from public.conversation_members cm
    join public.blocks b on
      (b.blocker_id = cm.user_id and b.blocked_id = (select auth.uid()))
      or (b.blocked_id = cm.user_id and b.blocker_id = (select auth.uid()))
    where cm.conversation_id = messages.conversation_id and cm.user_id <> (select auth.uid())
  )
);
drop policy if exists messages_update_own on public.messages;
create policy messages_update_own on public.messages for update to authenticated
using (sender_id = (select auth.uid()) and deleted_at is null)
with check (sender_id = (select auth.uid()));

drop policy if exists notifications_read_own on public.notifications;
create policy notifications_read_own on public.notifications for select to authenticated
using (user_id = (select auth.uid()));
drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own on public.notifications for update to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists login_streaks_read_own on public.login_streaks;
create policy login_streaks_read_own on public.login_streaks for select to authenticated
using (user_id = (select auth.uid()));
drop policy if exists chat_streaks_read_member on public.chat_streaks;
create policy chat_streaks_read_member on public.chat_streaks for select to authenticated
using (public.is_conversation_member(conversation_id, (select auth.uid())));

drop policy if exists coin_wallets_read_own on public.coin_wallets;
create policy coin_wallets_read_own on public.coin_wallets for select to authenticated
using (user_id = (select auth.uid()));
drop policy if exists coin_transactions_read_own on public.coin_transactions;
create policy coin_transactions_read_own on public.coin_transactions for select to authenticated
using (user_id = (select auth.uid()));
drop policy if exists shop_items_read_active on public.shop_items;
create policy shop_items_read_active on public.shop_items for select to authenticated
using (is_active = true);
drop policy if exists user_inventory_read_own on public.user_inventory;
create policy user_inventory_read_own on public.user_inventory for select to authenticated
using (user_id = (select auth.uid()));
drop policy if exists user_settings_read_own on public.user_settings;
create policy user_settings_read_own on public.user_settings for select to authenticated
using (user_id = (select auth.uid()));
drop policy if exists user_settings_insert_own on public.user_settings;
create policy user_settings_insert_own on public.user_settings for insert to authenticated
with check (user_id = (select auth.uid()));
drop policy if exists user_settings_update_own on public.user_settings;
create policy user_settings_update_own on public.user_settings for update to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Explicit client grants. No direct writes to wallets, ledger, inventory, streaks,
-- notifications, conversations, or memberships: trusted Edge Functions/RPCs own them.
grant select, insert, delete on public.post_reposts, public.post_bookmarks to authenticated;
grant select on public.conversations, public.conversation_members to authenticated;
grant select, insert, update on public.messages to authenticated;
grant select, update on public.notifications to authenticated;
grant select on public.login_streaks, public.chat_streaks to authenticated;
grant select on public.coin_wallets, public.coin_transactions, public.user_inventory to authenticated;
grant select on public.shop_items to authenticated;
grant select, insert, update on public.user_settings to authenticated;

commit;
