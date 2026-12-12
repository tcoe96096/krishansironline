create table public.academic_review_requests (
 id uuid primary key default gen_random_uuid(),
 submitted_by uuid not null default auth.uid(),
 snapshot jsonb not null check(jsonb_typeof(snapshot)='object' and octet_length(snapshot::text)<=1000000 and snapshot ?& array['sessions','selectedSessionId','classes','courses','subjects','chapters'] and jsonb_typeof(snapshot->'sessions')='array' and jsonb_typeof(snapshot->'classes')='array' and jsonb_typeof(snapshot->'courses')='array' and jsonb_typeof(snapshot->'subjects')='array' and jsonb_typeof(snapshot->'chapters')='array'),
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 submitted_at timestamptz not null default now(),
 reviewed_by uuid,
 reviewed_at timestamptz,
 reason text check(length(reason)<=1000),
 check ((status='pending' and reviewed_by is null and reviewed_at is null and reason is null) or (status in ('approved','rejected') and reviewed_by is not null and reviewed_at is not null and length(btrim(reason))>0))
);
alter table public.academic_review_requests enable row level security;
revoke all on public.academic_review_requests from public, anon, authenticated, service_role;
grant select on public.academic_review_requests to authenticated;
grant insert(snapshot) on public.academic_review_requests to authenticated;
grant update(status,reviewed_by,reviewed_at,reason) on public.academic_review_requests to authenticated;
create policy academic_review_read on public.academic_review_requests for select to authenticated using ((select public.is_admin()) and (submitted_by=(select auth.uid()) or (select public.is_super_admin())));
create policy academic_review_submit on public.academic_review_requests for insert to authenticated with check ((select public.is_admin()) and submitted_by=(select auth.uid()) and status='pending');
create policy academic_review_decide on public.academic_review_requests for update to authenticated using ((select public.is_super_admin()) and status='pending') with check ((select public.is_super_admin()) and status in ('approved','rejected') and reviewed_by=(select auth.uid()) and reviewed_at between now()-interval '5 minutes' and now()+interval '5 minutes');
create index academic_review_submitted_idx on public.academic_review_requests(submitted_at desc);
comment on table public.academic_review_requests is 'Immutable submitted academic planning snapshots and one-time super-admin decisions; not a public catalogue source.';