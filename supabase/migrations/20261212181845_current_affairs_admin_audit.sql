create table public.current_affairs_admin_audit (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null,
 actor_id uuid not null,
 action text not null check(action in ('set_enabled','set_schedule','publish_notes','publish_gk')),
 phase text not null check(phase in ('requested','confirmed','rejected','unconfirmed')),
 details jsonb not null default '{}'::jsonb check(jsonb_typeof(details)='object' and octet_length(details::text)<=16000),
 created_at timestamptz not null default now()
);
alter table public.current_affairs_admin_audit enable row level security;
revoke all privileges on table public.current_affairs_admin_audit from public, anon, authenticated, service_role;
grant select on table public.current_affairs_admin_audit to authenticated;
grant insert on table public.current_affairs_admin_audit to service_role;
create policy current_affairs_audit_super_admin_read on public.current_affairs_admin_audit for select to authenticated using ((select public.is_super_admin()));
create index current_affairs_audit_created_idx on public.current_affairs_admin_audit(created_at desc);
comment on table public.current_affairs_admin_audit is 'Append-only server-recorded Current Affairs admin requests and outcomes. No public access.';