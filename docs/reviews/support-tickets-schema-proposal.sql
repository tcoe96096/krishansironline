-- Review-only proposal. Do not execute automatically on production.
begin;
create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  category text not null check(category in ('academic','exam','account','technical','other')),
  subject text not null check(char_length(btrim(subject)) between 3 and 120),
  message text not null check(char_length(btrim(message)) between 5 and 2000),
  status text not null default 'open' check(status in ('open','in_progress','resolved')),
  priority text not null default 'normal' check(priority in ('normal','high','urgent')),
  reply text not null default '' check(char_length(reply)<=2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.support_tickets enable row level security;
revoke all on public.support_tickets from public, anon, authenticated;
grant select on public.support_tickets to authenticated;
grant insert(category,subject,message) on public.support_tickets to authenticated;
grant update(status,priority,reply) on public.support_tickets to authenticated;
create policy support_read on public.support_tickets for select to authenticated
using (coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false and (requester_id=(select auth.uid()) or (select public.is_admin())));
create policy support_create on public.support_tickets for insert to authenticated
with check (requester_id=(select auth.uid()) and status='open' and priority='normal' and reply='' and coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false);
create policy support_admin_update on public.support_tickets for update to authenticated
using (coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false and (select public.is_admin())) with check (coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false and (select public.is_admin()));
create index support_tickets_requester_created on public.support_tickets(requester_id,created_at desc);
create index support_tickets_status_created on public.support_tickets(status,created_at desc);
create function public.support_ticket_touch() returns trigger language plpgsql security invoker set search_path='' as $$
begin
  new.updated_at=now();
  return new;
end;
$$;
revoke all on function public.support_ticket_touch() from public,anon,authenticated;
create trigger support_ticket_touch before update on public.support_tickets for each row execute function public.support_ticket_touch();
commit;
-- Before activation: verify existing is_admin() role checks, cross-account reads,
-- anonymous denial, non-admin updates, admin updates, deletion and data retention.
