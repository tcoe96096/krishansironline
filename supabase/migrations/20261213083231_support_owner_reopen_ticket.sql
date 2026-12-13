create function public.support_reopen_ticket(p_ticket_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then
  raise exception 'Authentication required' using errcode='42501';
 end if;
 update public.support_tickets set status='open'
 where id=p_ticket_id and requester_id=auth.uid() and status='resolved';
 return found;
end;
$$;
revoke all on function public.support_reopen_ticket(uuid) from public, anon, authenticated;
grant execute on function public.support_reopen_ticket(uuid) to authenticated;