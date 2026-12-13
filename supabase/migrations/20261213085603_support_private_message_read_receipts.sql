create table public.support_ticket_message_reads (
 message_id uuid not null references public.support_ticket_messages(id) on delete cascade,
 reader_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 read_at timestamptz not null default now(),
 primary key(message_id,reader_id)
);
alter table public.support_ticket_message_reads enable row level security;
revoke all on public.support_ticket_message_reads from public,anon,authenticated;
grant select on public.support_ticket_message_reads to authenticated;
grant insert(message_id) on public.support_ticket_message_reads to authenticated;
create policy support_receipt_read on public.support_ticket_message_reads for select to authenticated using (reader_id=auth.uid() and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false));
create policy support_receipt_insert on public.support_ticket_message_reads for insert to authenticated with check (reader_id=auth.uid() and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false) and exists(select 1 from public.support_ticket_messages m where m.id=message_id and m.sender_id<>auth.uid()));
create index support_receipt_reader_idx on public.support_ticket_message_reads(reader_id,message_id);