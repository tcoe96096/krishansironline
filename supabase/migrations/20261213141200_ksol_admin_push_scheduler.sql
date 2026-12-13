create extension if not exists pg_net;
create function ksol_mail.schedule_admin_otp_push()
returns boolean language plpgsql security invoker set search_path='' as $$
declare
  token text;
  gateway_jwt text;
begin
  if not exists(
    select 1 from public.ksol_admin_push_devices d
    where exists(select 1 from public.user_roles r where r.user_id=d.owner_id and lower(r.role) in ('admin','super_admin'))
    and (d.last_claimed_at is null or d.last_claimed_at<now()-interval '15 minutes')
    and exists(select 1 from ksol_mail.events e where e.state='failed' and e.sent>now()-interval '24 hours' and e.sent>coalesce(d.last_claimed_at,d.created_at))
  ) then return false; end if;
  select decrypted_secret into token from vault.decrypted_secrets where name='ksol_admin_push_cron_token' limit 1;
  select decrypted_secret into gateway_jwt from vault.decrypted_secrets where name='ksol_admin_push_gateway_anon_jwt' limit 1;
  if token is null or length(token)<32 or gateway_jwt is null or gateway_jwt not like 'eyJ%.%.%' then return false; end if;
  perform net.http_post(
    url:='https://vsqwlkqqsxcehvdsdbna.supabase.co/functions/v1/ksol-admin-otp-push',
    headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||gateway_jwt,'apikey',gateway_jwt,'x-ksol-push-token',token),
    body:='{}'::jsonb,
    timeout_milliseconds:=30000
  );
  return true;
end;
$$;
revoke all on function ksol_mail.schedule_admin_otp_push() from public,anon,authenticated,service_role;
select cron.schedule('ksol-admin-otp-push-15m','*/15 * * * *','select ksol_mail.schedule_admin_otp_push();');
