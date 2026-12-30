-- Mutual Space profile persistence and private media storage
-- Apply after 20261230000100_telegram_accounts.sql.

begin;

alter table public.profiles
  add column if not exists gender text,
  add column if not exists hobbies text[] not null default '{}'::text[],
  add column if not exists profile_gallery text[] not null default '{}'::text[];

alter table public.profiles
  drop constraint if exists profiles_gender_check;
alter table public.profiles
  add constraint profiles_gender_check
  check (gender is null or gender in ('Man', 'Woman', 'Non-binary', 'Prefer not to say'));

-- A normal client may edit profile content, but not account identity or moderation state.
create or replace function public.protect_profile_server_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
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
    end if;
  end if;
  return new;
end;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-media',
  'profile-media',
  false,
  8388608,
  array['image/jpeg','image/png','image/webp','image/gif']::text[]
)
on conflict (id) do update
set public = false,
    file_size_limit = 8388608,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "profile_media_select_own" on storage.objects;
create policy "profile_media_select_own"
on storage.objects for select to authenticated
using (bucket_id = 'profile-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "profile_media_insert_own" on storage.objects;
create policy "profile_media_insert_own"
on storage.objects for insert to authenticated
with check (bucket_id = 'profile-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "profile_media_update_own" on storage.objects;
create policy "profile_media_update_own"
on storage.objects for update to authenticated
using (bucket_id = 'profile-media' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (bucket_id = 'profile-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "profile_media_delete_own" on storage.objects;
create policy "profile_media_delete_own"
on storage.objects for delete to authenticated
using (bucket_id = 'profile-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;
