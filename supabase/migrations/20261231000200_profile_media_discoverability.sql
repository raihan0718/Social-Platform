-- Allow authenticated members to view media explicitly attached to discoverable profiles.
-- Keep the bucket private; unreferenced files remain owner-only.

begin;

drop policy if exists "profile_media_select_discoverable_profiles" on storage.objects;
create policy "profile_media_select_discoverable_profiles"
on storage.objects for select to authenticated
using (
  bucket_id = 'profile-media'
  and exists (
    select 1
    from public.profiles p
    where p.is_discoverable = true
      and (
        p.avatar_url = storage.objects.name
        or p.banner_url = storage.objects.name
        or storage.objects.name = any(coalesce(p.profile_gallery, '{}'::text[]))
      )
  )
);

commit;
