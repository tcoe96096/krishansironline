-- Published catalogue summary: no questions or answer key returned.
-- PostgreSQL 17 supports security_invoker; preserve underlying tests RLS.
create view public.ksol_published_test_summary with (security_invoker=true) as
select id,title,class_level,audience_type,target_exam,subject,chapter,duration_minutes,total_marks,attempt_limit,updated_at,
case when jsonb_typeof(questions)='array' then jsonb_array_length(questions) else 0 end as question_count
from public.tests where is_published=true;
revoke all on public.ksol_published_test_summary from public,anon,authenticated,service_role;
grant select on public.ksol_published_test_summary to anon,authenticated;
