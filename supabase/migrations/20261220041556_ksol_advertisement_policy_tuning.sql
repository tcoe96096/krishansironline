-- Separate anonymous reads from authenticated admin management to avoid overlapping SELECT policies.
drop policy if exists ksol_ad_public_active_read on public.ksol_advertisements;
drop policy if exists ksol_ad_admin_manage on public.ksol_advertisements;

create policy ksol_ad_anon_read on public.ksol_advertisements
 for select to anon
 using (is_active = true and starts_at <= now() and (ends_at is null or ends_at > now()));

create policy ksol_ad_authenticated_read on public.ksol_advertisements
 for select to authenticated
 using (
   (is_active = true and starts_at <= now() and (ends_at is null or ends_at > now()))
   or (select public.is_admin())
 );

create policy ksol_ad_admin_insert on public.ksol_advertisements
 for insert to authenticated
 with check ((select public.is_admin()));

create policy ksol_ad_admin_update on public.ksol_advertisements
 for update to authenticated
 using ((select public.is_admin()))
 with check ((select public.is_admin()));

create policy ksol_ad_admin_delete on public.ksol_advertisements
 for delete to authenticated
 using ((select public.is_admin()));
