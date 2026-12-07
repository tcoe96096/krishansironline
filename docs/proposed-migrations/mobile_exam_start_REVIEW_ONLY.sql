-- REVIEW ONLY. Install only after reviewed snapshot RPC and existing draft start.
-- Invoker wrapper preserves original eligibility/attempt limits and grants.
-- If snapshot validation raises, a newly created attempt and its empty draft
-- roll back in the same transaction. Existing attempts remain untouched.
begin;
create or replace function public.ksol_start_mobile_exam(p_test_id text)
returns jsonb language plpgsql security invoker set search_path=''
as $fn$
declare a public.test_attempts%rowtype; result jsonb;
begin
  if auth.uid() is null or p_test_id is null or length(btrim(p_test_id)) not between 1 and 200 then
    raise exception 'Not eligible' using errcode='42501';
  end if;
  a:=public.start_test_attempt_with_draft(p_test_id);
  if a.student_id is distinct from auth.uid() or a.test_id is distinct from p_test_id then
    raise exception 'Invalid attempt' using errcode='42501';
  end if;
  result:=public.ksol_read_mobile_exam_snapshot(a.id);
  if result->>'attempt_id' is distinct from a.id::text or result->>'test_id' is distinct from p_test_id
    or octet_length(result::text)>900000 then raise exception 'Invalid snapshot'; end if;
  return result;
end;
$fn$;
revoke all on function public.ksol_start_mobile_exam(text) from public,anon,authenticated;
grant execute on function public.ksol_start_mobile_exam(text) to authenticated;
commit;
-- Test on isolated synthetic data: own eligible start/resume, foreign/class denial,
-- unsupported question rollback without consuming attempt, no key fields,
-- duplicate start retains same attempt, anonymous denial, prior web flow unchanged.
