alter table public.ksol_admin_push_devices add column last_claimed_at timestamptz;
create function ksol_mail.claim_admin_push_devices()
returns table(owner_id uuid,endpoint text,p256dh text,auth_key text)
language sql security definer set search_path='' as $$
 with latest as (
  select max(e.sent) as failed_at from ksol_mail.events e
  where e.state='failed' and e.sent>now()-interval '24 hours'
 ), candidates as (
  select d.owner_id,d.endpoint from public.ksol_admin_push_devices d cross join latest l
  where l.failed_at>d.created_at and l.failed_at>coalesce(d.last_claimed_at,d.created_at)
    and (d.last_claimed_at is null or d.last_claimed_at<now()-interval '15 minutes')
    and exists(select 1 from public.user_roles r where r.user_id=d.owner_id and lower(r.role) in ('admin','super_admin'))
  order by d.last_claimed_at nulls first,d.created_at
  limit 20 for update of d skip locked
 )
 update public.ksol_admin_push_devices d set last_claimed_at=now()
 from candidates c where d.owner_id=c.owner_id and d.endpoint=c.endpoint
 returning d.owner_id,d.endpoint,d.p256dh,d.auth_key;
$$;
revoke all on function ksol_mail.claim_admin_push_devices() from public,anon,authenticated;
grant execute on function ksol_mail.claim_admin_push_devices() to service_role;
grant usage on schema ksol_mail to service_role;
create function public.ksol_claim_admin_push_devices()
returns table(owner_id uuid,endpoint text,p256dh text,auth_key text)
language sql security invoker set search_path='' as $$select * from ksol_mail.claim_admin_push_devices()$$;
revoke all on function public.ksol_claim_admin_push_devices() from public,anon,authenticated;
grant execute on function public.ksol_claim_admin_push_devices() to service_role;
