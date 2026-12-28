-- Private, additive transfer ledger. No trigger on storage.objects or learner tables.
create schema ksol_drive_private;
revoke all on schema ksol_drive_private from public, anon, authenticated;
grant usage on schema ksol_drive_private to service_role;
create table ksol_drive_private.parts (
  source_id uuid not null,
  source_version text not null,
  ordinal integer not null check(ordinal >= 0),
  part_id uuid not null unique default gen_random_uuid(),
  binding text not null check(binding ~ '^[a-f0-9]{64}$'),
  size_bytes integer not null check(size_bytes between 1 and 4194304),
  lease uuid not null default gen_random_uuid(),
  lease_until timestamptz not null default (clock_timestamp() + interval '4 minutes'),
  state text not null default 'claimed' check(state in ('claimed','verified','review')),
  drive_id text unique,
  digest text,
  verified_at timestamptz,
  primary key (source_id,source_version,ordinal),
  check (state <> 'verified' or (drive_id is not null and digest is not null and verified_at is not null))
);
create table ksol_drive_private.budgets (
  window_id date primary key,
  charged bigint not null default 0 check(charged >= 0)
);
alter table ksol_drive_private.parts enable row level security;
alter table ksol_drive_private.budgets enable row level security;
revoke all on all tables in schema ksol_drive_private from public,anon,authenticated;
grant select,insert,update on ksol_drive_private.parts, ksol_drive_private.budgets to service_role;

create view ksol_drive_private.inventory with (security_invoker=true) as
 select id, version, bucket_id, name, (metadata->>'size')::bigint as bytes
 from storage.objects
 where bucket_id in ('ksol-ppt-originals','ksol-ppt-slides','result-cards-private',
 'visual-studio-media','teacher-resumes-private','teacher-profile-photos-private','support-screenshots')
 and archived_at is null and is_delete_marker is not true;
revoke all on ksol_drive_private.inventory from public,anon,authenticated;
grant select on ksol_drive_private.inventory to service_role;

create view ksol_drive_private.pieces with (security_invoker=true) as
 select o.*, k.ordinal, least(4194304::bigint,bytes-4194304::bigint*k.ordinal)::int as part_bytes,
        p.part_id,p.binding,p.lease_until,p.state,p.drive_id,p.digest
 from ksol_drive_private.inventory o
 cross join lateral generate_series(0,((o.bytes-1)/4194304)::integer) k(ordinal)
 left join ksol_drive_private.parts p on (p.source_id,p.source_version,p.ordinal)=(o.id,o.version,k.ordinal)
 where o.bytes>0 and o.version is not null;
revoke all on ksol_drive_private.pieces from public,anon,authenticated;
grant select on ksol_drive_private.pieces to service_role;

create function public.ksol_drive_files_v1(
 p_action text, p_binding text default null, p_payload jsonb default '{}'::jsonb
) returns jsonb language plpgsql security invoker set search_path='' as $fn$
declare
 item ksol_drive_private.pieces%rowtype;
 ticket ksol_drive_private.parts%rowtype;
 start_day date;
 cap bigint;
 usage_bytes bigint;
begin
 if p_action='status' then
   return (select jsonb_build_object('total',count(*),'bytes',coalesce(sum(bytes),0),
     'verified',count(*) filter(where complete),'review',count(*) filter(where blocked),
     'remainingBytes',coalesce(sum(pending_bytes),0))
    from (
     select o.id,o.bytes,
       coalesce(bool_and(coalesce(p.state='verified' and p.binding=p_binding,false)),false) complete,
       bool_or(p.ordinal is null or p.state='review' or (p.state='claimed' and p.lease_until<=now())
         or (p.binding is not null and p.binding is distinct from p_binding)) blocked,
       sum(case when p.state='verified' and p.binding=p_binding then 0 else p.part_bytes end) pending_bytes
     from ksol_drive_private.inventory o left join ksol_drive_private.pieces p on p.id=o.id
     group by o.id,o.bytes) overview);
 end if;
 if p_binding is null or p_binding !~ '^[0-9a-f]{64}$' then raise exception 'DRIVE_BINDING'; end if;
 if p_action='lookup' then
   return (select jsonb_agg(jsonb_build_object('objectId',p.part_id,'fileId',p.drive_id,'bytes',p.part_bytes,
     'sha256',p.digest,'index',p.ordinal) order by p.ordinal)
     from ksol_drive_private.pieces p
     where p.id=(p_payload->>'id')::uuid and p.version=p_payload->>'version'
       and p.bucket_id=p_payload->>'bucket' and p.name=p_payload->>'path'
     having count(*)>0 and count(*)=count(*) filter(where p.state='verified' and p.binding=p_binding));
 end if;
 if p_action='claim' then
   perform pg_advisory_xact_lock(20791228,73);
   start_day := (p_payload->>'window')::date;
   cap := (p_payload->>'budget')::bigint;
   if start_day is null or start_day>current_date or start_day<current_date-31 or cap is null
      or cap not between 1 and 4000000000 then raise exception 'DRIVE_BUDGET'; end if;
   if exists(select 1 from ksol_drive_private.parts where binding<>p_binding)
      then raise exception 'DRIVE_BINDING_CHANGED'; end if;
   if exists(select 1 from ksol_drive_private.parts where state='claimed' and lease_until>clock_timestamp())
      then raise exception 'DRIVE_BUSY'; end if;
   select * into item from ksol_drive_private.pieces where part_id is null
     order by bytes, id, ordinal limit 1;
   if not found then return null; end if;
   insert into ksol_drive_private.budgets(window_id) values(start_day) on conflict do nothing;
   -- Charge attempted bytes even on failed transfer. Do not recycle a possibly consumed allowance.
   update ksol_drive_private.budgets set charged=charged+item.part_bytes
     where window_id=start_day and charged+item.part_bytes<=cap returning charged into usage_bytes;
   if not found then raise exception 'DRIVE_BUDGET'; end if;
   insert into ksol_drive_private.parts(source_id,source_version,ordinal,binding,size_bytes)
     values(item.id,item.version,item.ordinal,p_binding,item.part_bytes) returning * into ticket;
   return jsonb_build_object('lease',ticket.lease,'objectId',ticket.part_id,'id',item.id,
     'version',item.version,'path',item.name,'bucket',item.bucket_id,'bytes',item.part_bytes,
     'start',item.ordinal*4194304::bigint,'total',item.bytes);
 end if;
 if p_action in ('finish','review') then
   select * into ticket from ksol_drive_private.parts where part_id=(p_payload->>'objectId')::uuid
      and binding=p_binding and lease=(p_payload->>'lease')::uuid and state='claimed' for update;
   if not found then raise exception 'DRIVE_LEASE'; end if;
   if p_action='finish' then
     if ticket.lease_until<clock_timestamp() or (p_payload->>'bytes')::integer is distinct from ticket.size_bytes
      or not coalesce(p_payload->>'fileId' ~ '^[a-zA-Z0-9_-]{1,200}$',false)
      or not coalesce(p_payload->>'sha256' ~ '^[0-9a-f]{64}$',false)
      or not exists(select 1 from ksol_drive_private.pieces p where p.part_id=ticket.part_id
        and p.bucket_id=p_payload->>'bucket' and p.name=p_payload->>'path' and p.part_bytes=ticket.size_bytes)
     then raise exception 'DRIVE_STALE'; end if;
   end if;
   update ksol_drive_private.parts set state=case when p_action='finish' then 'verified' else 'review' end,
     drive_id=p_payload->>'fileId',digest=p_payload->>'sha256',
     verified_at=case when p_action='finish' then clock_timestamp() end where part_id=ticket.part_id;
   return 'true'::jsonb;
 end if;
 raise exception 'DRIVE_ACTION';
end;
$fn$;
revoke all on function public.ksol_drive_files_v1(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.ksol_drive_files_v1(text,text,jsonb) to service_role;

-- Calls run as the signed-in reader. Preserve storage.objects RLS including publication and revocation.
create function public.ksol_drive_readable_v1(p_bucket text,p_path text)
 returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('id',id,'version',version,'bytes',(metadata->>'size')::bigint,
 'mime',metadata->>'mimetype')
 from storage.objects
 where auth.uid() is not null and bucket_id=p_bucket and name=p_path
 and bucket_id in ('ksol-ppt-originals','ksol-ppt-slides','teacher-profile-photos-private',
 'teacher-resumes-private','support-screenshots','visual-studio-media')
 and archived_at is null and is_delete_marker is not true and version is not null
 limit 1
$$;
revoke all on function public.ksol_drive_readable_v1(text,text) from public,anon;
grant execute on function public.ksol_drive_readable_v1(text,text) to authenticated;
