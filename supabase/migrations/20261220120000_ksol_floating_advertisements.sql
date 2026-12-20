-- Floating Advertisement System V1
-- Adds a separately managed promotion channel. No existing study/test data is modified.
create table if not exists public.ksol_advertisements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text,
  ad_type text not null check (ad_type in ('reel','youtube','image','banner')),
  media_url text,
  image_url text,
  cta_label text not null default 'अभी देखें',
  target_url text not null,
  placement text not null check (placement in ('home','dashboard','materials')),
  target_class text check (target_class is null or target_class in ('6','7','8','9','10','11','12')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  priority smallint not null default 1 check (priority between 1 and 3),
  is_active boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ksol_ad_target_https check (target_url ~ '^https://'),
  constraint ksol_ad_media_https check (media_url is null or media_url ~ '^https://'),
  constraint ksol_ad_image_https check (image_url is null or image_url ~ '^https://'),
  constraint ksol_ad_schedule_valid check (ends_at is null or ends_at > starts_at)
);
create index if not exists ksol_ad_public_lookup on public.ksol_advertisements (placement, is_active, priority desc, starts_at, ends_at);
alter table public.ksol_advertisements enable row level security;
revoke all on public.ksol_advertisements from anon, authenticated;
grant select on public.ksol_advertisements to anon, authenticated;
grant insert, update, delete on public.ksol_advertisements to authenticated;
drop policy if exists ksol_ad_public_active_read on public.ksol_advertisements;
create policy ksol_ad_public_active_read on public.ksol_advertisements
 for select to anon, authenticated
 using (is_active = true and starts_at <= now() and (ends_at is null or ends_at > now()));
drop policy if exists ksol_ad_admin_manage on public.ksol_advertisements;
create policy ksol_ad_admin_manage on public.ksol_advertisements
 for all to authenticated
 using ((select public.is_admin()))
 with check ((select public.is_admin()));
