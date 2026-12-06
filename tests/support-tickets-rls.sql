\set ON_ERROR_STOP on
-- Disposable PostgreSQL only: synthetic Supabase-like roles and claims.
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
create function public.is_admin() returns boolean language sql stable as $$select coalesce(auth.uid()='00000000-0000-0000-0000-000000000003'::uuid,false)$$;
grant usage on schema auth,public to anon,authenticated;
insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002'),('00000000-0000-0000-0000-000000000003');
\ir ../docs/reviews/support-tickets-schema-proposal.sql
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select set_config('request.jwt.claims','{"is_anonymous":false}',false);
insert into public.support_tickets(category,subject,message) values ('academic','Test question','Synthetic student request');
do $$begin
 if (select count(*) from public.support_tickets)<>1 then raise exception 'Owner read failed';end if;
 update public.support_tickets set status='resolved';
 if found then raise exception 'Student can update status';end if;
 begin
  insert into public.support_tickets(requester_id,category,subject,message) values ('00000000-0000-0000-0000-000000000002','exam','Spoof request','Synthetic spoof');
  raise exception 'Requester spoof accepted';
 exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$begin
 if (select count(*) from public.support_tickets)<>0 then raise exception 'Cross-user read allowed';end if;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$begin
 if (select count(*) from public.support_tickets)<>1 then raise exception 'Admin read failed';end if;
 update public.support_tickets set status='resolved',priority='high',reply='Synthetic reply';
 if not found then raise exception 'Admin update failed';end if;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$begin
 if not exists(select 1 from public.support_tickets where status='resolved' and reply='Synthetic reply') then raise exception 'Owner reply read failed';end if;
end$$;
select set_config('request.jwt.claims','{"is_anonymous":true}',false);
do $$begin
 if (select count(*) from public.support_tickets)<>0 then raise exception 'Anonymous authenticated read allowed';end if;
 begin
 insert into public.support_tickets(category,subject,message) values ('exam','Test anonymous','Synthetic request');
 raise exception 'Anonymous insert allowed';
 exception when insufficient_privilege then null;end;
end$$;
reset role;
set role anon;
do $$begin
 begin
 perform count(*) from public.support_tickets;
 raise exception 'Anon read allowed';
 exception when insufficient_privilege then null;end;
end$$;
reset role;
delete from auth.users where id='00000000-0000-0000-0000-000000000001';
do $$begin if exists(select 1 from public.support_tickets) then raise exception 'Account deletion cascade failed';end if;end$$;
select 'SYNTHETIC_HELPDESK_RLS_PASS' as result;
