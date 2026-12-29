-- Social Platform — initial schema
-- Supabase migration: 20261229000100_initial_schema.sql
-- Core schema only. Telegram identity verification, age-cohort assignment,
-- matching orchestration, messaging, streaks and XP are implemented server-side
-- in later migrations/functions. Do not expose service-role credentials to clients.

begin;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique
    check (username = lower(username) and username ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null check (char_length(display_name) between 1 and 40),
  bio text not null default '' check (char_length(bio) <= 500),
  avatar_url text,
  banner_url text,
  pronouns text check (pronouns is null or char_length(pronouns) <= 32),
  language_codes text[] not null default array['id']::text[],
  timezone text,
  availability text not null default 'active'
    check (availability in ('active', 'semi_active', 'hiatus')),
  interests text[] not null default '{}'::text[],
  theme jsonb not null default '{}'::jsonb,
  is_discoverable boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Server-managed fields must never be writable by a normal signed-in client.
create or replace function public.protect_profile_server_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.role() <> 'service_role' then
    if tg_op = 'INSERT' then
      new.is_discoverable := false;
    elsif new.is_discoverable is distinct from old.is_discoverable then
      raise exception 'is_discoverable is managed by the platform';
    end if;
  end if;
  return new;
end;
$$;

create trigger profiles_protect_server_fields
before insert or update on public.profiles
for each row execute function public.protect_profile_server_fields();

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null default '',
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint categories_slug_format check (slug ~ '^[a-z0-9_-]+$')
);

insert into public.categories (slug, name, description, sort_order) values
  ('friends', 'Friends', 'Find platonic community and writing friends.', 10),
  ('rp-family', 'RP Family', 'Find non-romantic, fictional family-role collaborators.', 20),
  ('group', 'Group', 'Discover group roleplay and shared communities.', 30),
  ('rp-collaborator', 'RP Collaborator', 'Find creative roleplay and writing collaborators.', 40),
  ('open-talk', 'Open Talk', 'Meet people for friendly conversations.', 50),
  ('creative', 'Creative', 'Collaborate on stories, prompts and creative projects.', 60)
on conflict (slug) do nothing;

create table public.user_seeking_categories (
  user_id uuid not null references public.profiles(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (user_id, category_id)
);

create table public.swipes (
  id uuid primary key default gen_random_uuid(),
  swiper_id uuid not null references public.profiles(id) on delete cascade,
  target_id uuid not null references public.profiles(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete restrict,
  action text not null check (action in ('like', 'pass')),
  created_at timestamptz not null default now(),
  constraint swipes_no_self check (swiper_id <> target_id),
  constraint swipes_unique_per_category unique (swiper_id, target_id, category_id)
);

create index swipes_target_category_idx
  on public.swipes (target_id, category_id, created_at desc);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  user_low_id uuid not null references public.profiles(id) on delete cascade,
  user_high_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint matches_pair_order check (user_low_id < user_high_id),
  constraint matches_unique_pair unique (user_low_id, user_high_id)
);

create table public.match_categories (
  match_id uuid not null references public.matches(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (match_id, category_id)
);

create index matches_user_low_idx on public.matches (user_low_id, created_at desc);
create index matches_user_high_idx on public.matches (user_high_id, created_at desc);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  post_type text not null check (
    post_type in ('looking_for', 'introduction', 'open_talk', 'discussion', 'creative', 'general')
  ),
  body text not null check (char_length(body) between 1 and 3000),
  media_urls text[] not null default '{}'::text[],
  visibility text not null default 'public'
    check (visibility in ('public', 'connections')),
  status text not null default 'published'
    check (status in ('draft', 'published', 'hidden', 'removed')),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index posts_feed_idx on public.posts (created_at desc)
  where status = 'published';
create index posts_author_idx on public.posts (author_id, created_at desc);

create trigger posts_set_updated_at
before update on public.posts
for each row execute function public.set_updated_at();

create table public.post_categories (
  post_id uuid not null references public.posts(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete restrict,
  primary key (post_id, category_id)
);

create table public.post_likes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index post_comments_post_idx on public.post_comments (post_id, created_at);
create trigger post_comments_set_updated_at
before update on public.post_comments
for each row execute function public.set_updated_at();

create table public.blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint blocks_no_self check (blocker_id <> blocked_id)
);

create index blocks_blocked_idx on public.blocks (blocked_id, blocker_id);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_user_id uuid references public.profiles(id) on delete set null,
  post_id uuid references public.posts(id) on delete set null,
  reason text not null check (
    reason in ('harassment', 'spam', 'impersonation', 'inappropriate_content', 'safety_concern', 'other')
  ),
  details text not null default '' check (char_length(details) <= 1500),
  status text not null default 'open'
    check (status in ('open', 'reviewing', 'actioned', 'dismissed')),
  created_at timestamptz not null default now(),
  constraint reports_target_required check (reported_user_id is not null or post_id is not null)
);

create index reports_status_created_idx on public.reports (status, created_at);

-- SECURITY DEFINER helper avoids recursive RLS when checking block relationships.
create or replace function public.is_blocked_between(user_a uuid, user_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.blocks b
    where (b.blocker_id = user_a and b.blocked_id = user_b)
       or (b.blocker_id = user_b and b.blocked_id = user_a)
  );
$$;

revoke all on function public.is_blocked_between(uuid, uuid) from public;
grant execute on function public.is_blocked_between(uuid, uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.user_seeking_categories enable row level security;
alter table public.swipes enable row level security;
alter table public.matches enable row level security;
alter table public.match_categories enable row level security;
alter table public.posts enable row level security;
alter table public.post_categories enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;

-- Profiles: users can see their own profile; only discoverable profiles are public.
create policy "profiles_select_visible_or_self"
on public.profiles for select to authenticated
using (
  id = (select auth.uid())
  or (
    is_discoverable = true
    and not public.is_blocked_between((select auth.uid()), id)
  )
);

create policy "profiles_insert_self"
on public.profiles for insert to authenticated
with check (id = (select auth.uid()));

create policy "profiles_update_self"
on public.profiles for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy "categories_read_active"
on public.categories for select to authenticated
using (is_active = true);

create policy "seeking_categories_read_self"
on public.user_seeking_categories for select to authenticated
using (user_id = (select auth.uid()));

create policy "seeking_categories_insert_self"
on public.user_seeking_categories for insert to authenticated
with check (user_id = (select auth.uid()));

create policy "seeking_categories_delete_self"
on public.user_seeking_categories for delete to authenticated
using (user_id = (select auth.uid()));

create policy "swipes_read_own"
on public.swipes for select to authenticated
using (swiper_id = (select auth.uid()));

create policy "swipes_insert_own"
on public.swipes for insert to authenticated
with check (
  swiper_id = (select auth.uid())
  and target_id <> (select auth.uid())
  and not public.is_blocked_between((select auth.uid()), target_id)
);

-- Matches are created only by trusted server-side logic after reciprocal category checks.
create policy "matches_read_participant"
on public.matches for select to authenticated
using (
  (select auth.uid()) in (user_low_id, user_high_id)
);

create policy "match_categories_read_participant"
on public.match_categories for select to authenticated
using (
  exists (
    select 1 from public.matches m
    where m.id = match_id
      and (select auth.uid()) in (m.user_low_id, m.user_high_id)
  )
);

create policy "posts_read_published"
on public.posts for select to authenticated
using (
  author_id = (select auth.uid())
  or (
    status = 'published'
    and (expires_at is null or expires_at > now())
    and not public.is_blocked_between((select auth.uid()), author_id)
  )
);

create policy "posts_insert_self"
on public.posts for insert to authenticated
with check (author_id = (select auth.uid()));

create policy "posts_update_self"
on public.posts for update to authenticated
using (author_id = (select auth.uid()))
with check (author_id = (select auth.uid()));

create policy "posts_delete_self"
on public.posts for delete to authenticated
using (author_id = (select auth.uid()));

create policy "post_categories_read_visible_post"
on public.post_categories for select to authenticated
using (
  exists (
    select 1 from public.posts p
    where p.id = post_id
      and (
        p.author_id = (select auth.uid())
        or (
          p.status = 'published'
          and (p.expires_at is null or p.expires_at > now())
          and not public.is_blocked_between((select auth.uid()), p.author_id)
        )
      )
  )
);

create policy "post_categories_manage_own_post"
on public.post_categories for all to authenticated
using (exists (select 1 from public.posts p where p.id = post_id and p.author_id = (select auth.uid())))
with check (exists (select 1 from public.posts p where p.id = post_id and p.author_id = (select auth.uid())));

create policy "post_likes_read_visible_post"
on public.post_likes for select to authenticated
using (
  exists (
    select 1 from public.posts p
    where p.id = post_id and p.status = 'published'
      and not public.is_blocked_between((select auth.uid()), p.author_id)
  )
);

create policy "post_likes_insert_self"
on public.post_likes for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.posts p
    where p.id = post_id and p.status = 'published'
      and p.author_id <> (select auth.uid())
      and not public.is_blocked_between((select auth.uid()), p.author_id)
  )
);

create policy "post_likes_delete_self"
on public.post_likes for delete to authenticated
using (user_id = (select auth.uid()));

create policy "comments_read_visible_post"
on public.post_comments for select to authenticated
using (
  exists (
    select 1 from public.posts p
    where p.id = post_id and p.status = 'published'
      and not public.is_blocked_between((select auth.uid()), p.author_id)
  )
);

create policy "comments_insert_self"
on public.post_comments for insert to authenticated
with check (
  author_id = (select auth.uid())
  and exists (
    select 1 from public.posts p
    where p.id = post_id and p.status = 'published'
      and not public.is_blocked_between((select auth.uid()), p.author_id)
  )
);

create policy "comments_update_self"
on public.post_comments for update to authenticated
using (author_id = (select auth.uid()))
with check (author_id = (select auth.uid()));

create policy "comments_delete_self"
on public.post_comments for delete to authenticated
using (author_id = (select auth.uid()));

create policy "blocks_read_own"
on public.blocks for select to authenticated
using (blocker_id = (select auth.uid()));

create policy "blocks_insert_own"
on public.blocks for insert to authenticated
with check (blocker_id = (select auth.uid()) and blocked_id <> (select auth.uid()));

create policy "blocks_delete_own"
on public.blocks for delete to authenticated
using (blocker_id = (select auth.uid()));

create policy "reports_insert_self"
on public.reports for insert to authenticated
with check (
  reporter_id = (select auth.uid())
  and (reported_user_id is null or reported_user_id <> (select auth.uid()))
);

create policy "reports_read_own"
on public.reports for select to authenticated
using (reporter_id = (select auth.uid()));

-- Explicit grants: RLS remains the row-level authorization boundary.
grant select, insert, update on public.profiles to authenticated;
grant select on public.categories to authenticated;
grant select, insert, delete on public.user_seeking_categories to authenticated;
grant select, insert on public.swipes to authenticated;
grant select on public.matches, public.match_categories to authenticated;
grant select, insert, update, delete on public.posts to authenticated;
grant select, insert, delete on public.post_categories to authenticated;
grant select, insert, delete on public.post_likes to authenticated;
grant select, insert, update, delete on public.post_comments to authenticated;
grant select, insert, delete on public.blocks to authenticated;
grant select, insert on public.reports to authenticated;

commit;
