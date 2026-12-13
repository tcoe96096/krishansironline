create table public.support_ticket_messages (
 id uuid primary key default gen_random_uuid(),
 ticket_id uuid not null references public.support_tickets(id) on delete cascade,
 sender_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 body text not null check (char_length(btrim(body)) between 1 and 2000),
 created_at timestamptz not null default now()
);
alter table public.support_ticket_messages enable row level security;
revoke all on public.support_ticket_messages from public, anon, authenticated;
grant select on public.support_ticket_messages to authenticated;
grant insert(ticket_id,body) on public.support_ticket_messages to authenticated;
create index support_ticket_messages_thread_idx on public.support_ticket_messages(ticket_id,created_at,id);
create policy support_message_read on public.support_ticket_messages for select to authenticated using (
 auth.uid() is not null and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
 and exists(select 1 from public.support_tickets t where t.id=ticket_id and (t.requester_id=auth.uid() or public.is_admin()))
);
create policy support_message_send on public.support_ticket_messages for insert to authenticated with check (
 sender_id=auth.uid() and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
 and exists(select 1 from public.support_tickets t where t.id=ticket_id and (public.is_admin() or (t.requester_id=auth.uid() and t.status<>'resolved')))
);