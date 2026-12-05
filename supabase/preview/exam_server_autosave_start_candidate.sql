-- Install after draft, finish and legacy guard candidates, before client rollout.
-- Opt-in start RPC keeps older clients on the existing legacy start path.
-- Create the empty draft atomically with the attempt; a closed browser can
-- never prevent scoring a genuinely empty new attempt. Do not backfill expired attempts.
create or replace function public.start_test_attempt_with_draft(p_test_id text)
returns public.test_attempts language plpgsql security definer set search_path=''
as $fn$
declare a public.test_attempts%rowtype; ack jsonb;
begin
  if auth.uid() is null or not public.student_account_is_eligible(auth.uid()) then
    raise exception 'Not eligible' using errcode='42501';
  end if;
  a:=public.start_test_attempt(p_test_id);
  if a.student_id is distinct from auth.uid() or a.status<>'in_progress' or a.expires_at<=clock_timestamp() then
    raise exception 'No active attempt';
  end if;
  if not exists(select 1 from ksol_exam_private.attempt_drafts where attempt_id=a.id) then
    ack:=public.save_test_attempt_draft(a.id,'{}'::jsonb,0);
    if coalesce((ack->>'revision')::bigint,0)<1 then raise exception 'Initial draft not confirmed'; end if;
  end if;
  return a;
end;
$fn$;
revoke all on function public.start_test_attempt_with_draft(text) from public, anon, authenticated;
grant execute on function public.start_test_attempt_with_draft(text) to authenticated;
