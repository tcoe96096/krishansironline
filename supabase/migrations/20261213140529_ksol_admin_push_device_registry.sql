create table public.ksol_admin_push_devices (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint text not null check (length(endpoint) between 20 and 2048 and endpoint ~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|web[.]push[.]apple[.]com)/[^[:space:]#]+$'),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth_key text not null check (auth_key ~ '^[A-Za-z0-9_-]{22}$'),
  created_at timestamptz not null default now(),
  primary key (owner_id,endpoint)
);
alter table public.ksol_admin_push_devices enable row level security;
revoke all on public.ksol_admin_push_devices from public,anon,authenticated;
grant select,delete on public.ksol_admin_push_devices to authenticated;
grant insert (endpoint,p256dh,auth_key) on public.ksol_admin_push_devices to authenticated;
grant select,delete on public.ksol_admin_push_devices to service_role;
create policy ksol_admin_push_own_read on public.ksol_admin_push_devices for select to authenticated using ((select auth.uid())=owner_id and (select public.is_admin()));
create policy ksol_admin_push_own_insert on public.ksol_admin_push_devices for insert to authenticated with check ((select auth.uid())=owner_id and (select public.is_admin()));
create policy ksol_admin_push_own_delete on public.ksol_admin_push_devices for delete to authenticated using ((select auth.uid())=owner_id and (select public.is_admin()));
