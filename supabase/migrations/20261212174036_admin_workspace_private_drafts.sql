create table if not exists public.admin_workspace_drafts (
  owner_id uuid not null references auth.users(id) on delete cascade,
  workspace text not null check(workspace in ('academic','current_affairs_notes','current_affairs_gk')),
  payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=2000000),
  updated_at timestamptz not null default now(),
  primary key(owner_id,workspace)
);
alter table public.admin_workspace_drafts enable row level security;
revoke all on public.admin_workspace_drafts from public, anon, authenticated;
grant select,insert,update on public.admin_workspace_drafts to authenticated;
create policy admin_draft_read on public.admin_workspace_drafts for select to authenticated using (owner_id=(select auth.uid()) and (case when workspace='academic' then (select public.is_admin()) else (select public.is_super_admin()) end));
create policy admin_draft_insert on public.admin_workspace_drafts for insert to authenticated with check (owner_id=(select auth.uid()) and (case when workspace='academic' then (select public.is_admin()) else (select public.is_super_admin()) end));
create policy admin_draft_update on public.admin_workspace_drafts for update to authenticated using (owner_id=(select auth.uid()) and (case when workspace='academic' then (select public.is_admin()) else (select public.is_super_admin()) end)) with check (owner_id=(select auth.uid()) and (case when workspace='academic' then (select public.is_admin()) else (select public.is_super_admin()) end));
comment on table public.admin_workspace_drafts is 'Private owner-scoped administrative drafts, never a published content source.';