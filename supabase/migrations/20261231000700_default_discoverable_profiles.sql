-- Mutual Space: make registered accounts appear in Discovery by default.
-- This is the product's default visibility setting; users remain subject to blocks and RLS.
begin;

update public.profiles
set is_discoverable = true
where is_discoverable is distinct from true;

commit;
