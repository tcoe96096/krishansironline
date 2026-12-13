create schema if not exists ksol_mail;
revoke all on schema ksol_mail from public, anon, authenticated;
create table ksol_mail.settings (
 id boolean primary key default true check(id),
 signup boolean not null default true, recovery boolean not null default true,
 max_sends int not null default 3 check(max_sends between 1 and 3),
 minutes int not null default 10 check(minutes between 1 and 10),
 cooldown int not null default 60 check(cooldown between 60 and 300),
 cap int not null default 280 check(cap between 1 and 300)
);
insert into ksol_mail.settings default values;
create table ksol_mail.events(
 seq bigint generated always as identity primary key,
 address text not null, purpose text not null, subject uuid,
 sent timestamptz not null default now(), expires timestamptz not null,
 proof text, tries int not null default 0, state text not null default 'reserved'
);
create index on ksol_mail.events(address,sent desc);
alter table ksol_mail.settings enable row level security;
alter table ksol_mail.events enable row level security;

create function public.ksol_mail_control(p jsonb default null) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(public.is_admin(),false) then raise exception 'Admin required'; end if;
 if p is not null then
 update ksol_mail.settings set signup=(p->>'signup')::boolean,recovery=(p->>'recovery')::boolean,
 max_sends=(p->>'max_sends')::int, minutes=(p->>'minutes')::int,
 cooldown=(p->>'cooldown')::int, cap=(p->>'cap')::int where id;
 end if;
 return (select to_jsonb(s) from ksol_mail.settings s) ||
 (select jsonb_build_object('used',count(*),'accepted',count(*) filter(where state='accepted'),
 'failed',count(*) filter(where state='failed')) from ksol_mail.events where sent>now()-interval '24 hours');
end $$;
revoke all on function public.ksol_mail_control(jsonb) from public,anon,authenticated;
grant execute on function public.ksol_mail_control(jsonb) to authenticated;

create function public.ksol_mail_gate(op text, addr text, kind text, digest_code text, ticket bigint default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 cfg ksol_mail.settings%rowtype;
 e ksol_mail.events%rowtype;
 uid uuid;
 k text:=encode(sha256(convert_to(lower(trim(addr)),'UTF8')),'hex');
 qty integer;
 last_send timestamptz;
begin
 select * into cfg from ksol_mail.settings;
 if op='status' then return jsonb_build_object('signup',cfg.signup,'recovery',cfg.recovery,'minutes',cfg.minutes,'cooldown',cfg.cooldown); end if;
 if op in ('accepted','failed') then
  update ksol_mail.events set state=op,proof=case when op='accepted' then proof end
   where seq=ticket and address=k and state='reserved';
  return '{}'::jsonb;
 end if;
 if not ((kind='signup' and cfg.signup) or (kind='recovery' and cfg.recovery)) then return '{}'::jsonb; end if;
 perform pg_advisory_xact_lock(71301093);
 if kind='recovery' then
  select u.id into uid from auth.users u join public.student_profiles s on s.user_id=u.id
  where lower(u.email)=addr and u.email_confirmed_at is not null and u.deleted_at is null
  and (u.banned_until is null or u.banned_until<now()) and s.deleted_at is null and s.account_status='active'
  and s.approval_status='approved' and not exists(select 1 from public.user_roles r where r.user_id=u.id and lower(r.role)<>'student');
  if uid is null then return '{}'::jsonb; end if;
 elsif exists(select from auth.users where lower(email)=addr) then return '{}'::jsonb;
 end if;
 if op='send' then
  delete from ksol_mail.events where sent<now()-interval '48 hours';
  select count(*),max(sent) into qty,last_send from ksol_mail.events where address=k and sent>now()-interval '24 hours';
  if qty>=cfg.max_sends or last_send>now()-make_interval(secs=>cfg.cooldown)
   or (select count(*) from ksol_mail.events where sent>now()-interval '24 hours')>=cfg.cap then return '{}'::jsonb; end if;
  update ksol_mail.events set proof=null where address=k and proof is not null;
  insert into ksol_mail.events(address,purpose,subject,expires,proof) values(k,kind,uid,now()+make_interval(mins=>cfg.minutes),digest_code) returning * into e;
  return jsonb_build_object('ticket',e.seq,'minutes',cfg.minutes);
 elsif op='check' then
  select * into e from ksol_mail.events where address=k and purpose=kind and subject is not distinct from uid
  and state='accepted' and expires>now() and tries<3 and proof is not null order by seq desc limit 1 for update;
  if not found then return '{}'::jsonb; end if;
  update ksol_mail.events set tries=tries+1,proof=case when tries<2 and proof<>digest_code then proof end where seq=e.seq;
  if e.proof=digest_code then return jsonb_build_object('ok',true,'uid',uid); end if;
 end if;
 return '{}'::jsonb;
end $$;
revoke all on function public.ksol_mail_gate(text,text,text,text,bigint) from public,anon,authenticated;
grant execute on function public.ksol_mail_gate(text,text,text,text,bigint) to service_role;