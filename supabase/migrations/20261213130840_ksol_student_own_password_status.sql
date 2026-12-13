create function private.ksol_my_password_status()
returns text language sql stable security definer set search_path='' as $$
 select coalesce((
  select case
    when u.email_confirmed_at is null or lower(coalesce(u.email,'')) like '%@login.krishansir.online' then 'legacy_login'
    when coalesce(u.encrypted_password,'') <> '' then 'password_ready'
    when exists(select 1 from auth.identities i where i.user_id=u.id and i.provider='google' and i.identity_data->>'email_verified'='true' and lower(i.identity_data->>'email')=lower(u.email)) then 'password_required'
    else 'unavailable' end
  from auth.users u join public.student_profiles s on s.user_id=u.id
  where u.id=auth.uid() and s.approval_status='approved' and s.account_status='active'
    and s.deleted_at is null and u.deleted_at is null and (u.banned_until is null or u.banned_until<now())
    and not exists(select 1 from public.user_roles r where r.user_id=u.id and lower(r.role)<>'student')
 ),'unavailable');
$$;
revoke all on function private.ksol_my_password_status() from public,anon,authenticated;
grant execute on function private.ksol_my_password_status() to authenticated;
create function public.ksol_my_password_status()
returns text language sql stable security invoker set search_path='' as $$
 select private.ksol_my_password_status();
$$;
revoke all on function public.ksol_my_password_status() from public,anon,authenticated;
grant execute on function public.ksol_my_password_status() to authenticated;
