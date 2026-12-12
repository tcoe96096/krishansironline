-- Applied to production: owner-scoped read-only complete test review; no data changes.
CREATE OR REPLACE FUNCTION private.ksol_my_complete_test_review(p_attempt_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  u uuid := auth.uid();
  a public.test_attempts%rowtype;
  t public.tests%rowtype;
  p public.student_profiles%rowtype;
  qs jsonb; ak jsonb; separate_explanations jsonb; rows jsonb; n integer; actual_count integer; actual_correct integer;
begin
  if u is null then raise exception 'Review unavailable' using errcode='42501'; end if;
  select * into p from public.student_profiles where user_id=u and approval_status='approved' and account_status='active' and deleted_at is null;
  if not found then raise exception 'Review unavailable' using errcode='42501'; end if;
  select * into a from public.test_attempts where id=p_attempt_id and student_id=u and status='submitted' and score is not null and submitted_at is not null;
  if not found then raise exception 'Review unavailable' using errcode='42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(u::text||':'||a.test_id));
  select * into t from public.tests where id=a.test_id;
  if not found then raise exception 'Original test unavailable' using errcode='22023'; end if;
  if exists(select 1 from public.test_attempts b where b.student_id=u and b.test_id=a.test_id and b.status='in_progress')
     or (select count(*) from public.test_attempts b where b.student_id=u and b.test_id=a.test_id)<t.attempt_limit then
    raise exception 'Review is available after all allowed attempts are finished' using errcode='55000';
  end if;
  select d.questions,d.answer_key into qs,ak from ksol_exam_private.attempt_drafts d where d.attempt_id=a.id;
  if not found then
    select t.questions,k.answer_key into qs,ak from public.test_answer_keys k where k.test_id=t.id and t.updated_at<=a.started_at and k.updated_at<=a.started_at;
    if not found then raise exception 'Original question version unavailable' using errcode='22023'; end if;
  end if;
  if jsonb_typeof(qs) is distinct from 'array' or jsonb_typeof(ak) is distinct from 'array' or jsonb_typeof(a.answers) is distinct from 'object' then raise exception 'Review data unavailable' using errcode='22023'; end if;
  n:=jsonb_array_length(qs);
  if n=0 or n>1000 or jsonb_array_length(ak)<>n then raise exception 'Review data unavailable' using errcode='22023'; end if;
  if exists(select 1 from jsonb_array_elements(ak) x(v) where jsonb_typeof(v)<>'number' or v::text !~ '^[0-9]+$' or (v::text)::numeric>99) then raise exception 'Review key invalid' using errcode='22023'; end if;
  if exists(select 1 from jsonb_each(a.answers) x(k,v) where k !~ '^[0-9]+$' or case when k ~ '^[0-9]+$' then k::numeric>=n else true end or (v<>'null'::jsonb and (jsonb_typeof(v)<>'number' or v::text !~ '^[0-9]+$' or case when v::text ~ '^[0-9]+$' then v::text::numeric>99 else true end))) then raise exception 'Review answers invalid' using errcode='22023'; end if;
  -- A separate authored review source is usable only if the entire question
  -- snapshot and answer key match the current published test exactly.
  if qs=t.questions then
    select h.explanations into separate_explanations
    from public.htet_mission_review_content h
    where h.test_id=t.id and h.answer_key=ak
      and case when jsonb_typeof(h.explanations)='array' then jsonb_array_length(h.explanations)=n else false end;
  end if;
  select jsonb_agg(jsonb_build_object('question',q->'question','options',q->'options','explanation',
      jsonb_build_object(
        'en',coalesce(nullif(btrim(q->'explanation'->>'en'),''),nullif(btrim(separate_explanations->((i-1)::int)->>'en'),''),''),
        'hi',coalesce(nullif(btrim(q->'explanation'->>'hi'),''),nullif(btrim(separate_explanations->((i-1)::int)->>'hi'),''),'')
      ),'marks',q->'marks','selected',a.answers->((i-1)::text),'correct',ak->((i-1)::int)) order by i),
    count(*) filter(where a.answers->((i-1)::text) is not null and a.answers->((i-1)::text)<>'null'::jsonb),
    count(*) filter(where a.answers->((i-1)::text)=ak->((i-1)::int))
  into rows,actual_count,actual_correct from jsonb_array_elements(qs) with ordinality x(q,i);
  if (a.attempted_count is not null and actual_count<>a.attempted_count) or (a.correct_count is not null and actual_correct<>a.correct_count) then raise exception 'Review does not match recorded result' using errcode='22023'; end if;
  return jsonb_build_object('attempt_id',a.id,'student_id',u,'student_name',p.student_name,'title',t.title,'subject',t.subject,'class_level',t.class_level,'target_exam',t.target_exam,'attempt_number',a.attempt_number,'submitted_at',a.submitted_at,'score',a.score,'total_marks',a.total_marks,'questions',rows);
end;
$function$

;
REVOKE ALL ON FUNCTION private.ksol_my_complete_test_review(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.ksol_my_complete_test_review(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.ksol_my_complete_test_review(p_attempt_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select private.ksol_my_complete_test_review(p_attempt_id); $function$

;
REVOKE ALL ON FUNCTION public.ksol_my_complete_test_review(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ksol_my_complete_test_review(uuid) TO authenticated;
