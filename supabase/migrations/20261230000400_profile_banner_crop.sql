begin;

alter table public.profiles
  add column if not exists banner_position_x integer not null default 50,
  add column if not exists banner_position_y integer not null default 50;

alter table public.profiles
  drop constraint if exists profiles_banner_position_range_check;
alter table public.profiles
  add constraint profiles_banner_position_range_check
  check (banner_position_x between 0 and 100 and banner_position_y between 0 and 100);

commit;
