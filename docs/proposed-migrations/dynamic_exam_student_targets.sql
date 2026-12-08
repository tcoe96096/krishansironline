-- Stable targets for existing categories; new categories use their permanent exam key.
CREATE FUNCTION private.ksol_active_exam_target(p_target text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
 SELECT coalesce(p_target='Other' OR EXISTS (
 SELECT 1 FROM public.teacher_exam_master e WHERE e.active AND p_target=ANY(
 CASE e.scope_key WHEN 'exam:htet' THEN ARRAY['HTET'] WHEN 'exam:ctet' THEN ARRAY['CTET']
 WHEN 'exam:ugc-net-political-science' THEN ARRAY['UGC NET / JRF'] WHEN 'exam:ugc-net-education' THEN ARRAY['UGC NET / JRF']
 WHEN 'exam:upsc-hpsc' THEN ARRAY['UPSC','HPSC'] WHEN 'exam:state-pcs' THEN ARRAY['HPSC']
 WHEN 'exam:teacher-recruitment' THEN ARRAY['Teaching Recruitment'] WHEN 'exam:railways' THEN ARRAY['Railway']
 WHEN 'exam:ssc' THEN ARRAY['SSC'] WHEN 'exam:banking' THEN ARRAY['Banking'] WHEN 'exam:haryana-cet' THEN ARRAY['Haryana CET']
 ELSE ARRAY[e.scope_key] END)),false)
$$;
REVOKE ALL ON FUNCTION private.ksol_active_exam_target(text) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.admin_save_test(p_test jsonb, p_answer_key jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_id text;
  v_language_slot text := CASE lower(btrim(coalesce(p_test->>'subject',''))) WHEN 'english' THEN 'en' ELSE CASE WHEN lower(btrim(coalesce(p_test->>'subject',''))) IN ('hindi','punjabi','urdu','sanskrit','bengali','gujarati','marathi','tamil','telugu','kannada','malayalam','odia','assamese','french','german','spanish','arabic','persian') THEN 'hi' ELSE 'both' END END;
  v_audience text := coalesce(p_test->>'audience_type','school');
  v_exam text := nullif(btrim(p_test->>'target_exam'),'');
  v_questions jsonb;
  v_key jsonb;
  v_question jsonb;
  v_index integer := 0;
  v_option_count integer;
  v_total_marks numeric;
  v_calculated_marks numeric := 0;
  v_marks numeric;
  v_answer_text text;
  v_option text;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Admin access required';
  end if;
  if jsonb_typeof(p_test) <> 'object' or jsonb_typeof(p_answer_key) <> 'array' then
    raise exception 'Invalid test payload';
  end if;

  v_id := nullif(trim(p_test->>'id'), '');
  if v_id is null or length(v_id) > 120 then raise exception 'A valid test ID is required'; end if;
  if exists (select 1 from public.tests where id = v_id and is_published = true) then
    raise exception 'Published tests cannot be overwritten as drafts. Unpublish first.';
  end if;
  if jsonb_typeof(p_test->'title') <> 'object'
     or (v_language_slot <> 'hi' and coalesce(trim(p_test->'title'->>'en'),'') = '')
     or (v_language_slot <> 'en' and coalesce(trim(p_test->'title'->>'hi'),'') = '')
       or (v_language_slot = 'en' and coalesce(trim(p_test->'title'->>'hi'),'') <> '')
       or (v_language_slot = 'hi' and coalesce(trim(p_test->'title'->>'en'),'') <> '') then
    raise exception 'Required test title language missing';
  end if;
  if v_audience not in ('school','competitive') then raise exception 'Invalid test audience'; end if;
  if v_audience='school' then
    if coalesce(p_test->>'class_level','') not in ('6','7','8','9','10','11','12') then raise exception 'Invalid class level'; end if;
    v_exam := null;
  elsif v_exam is null or char_length(v_exam)>120 or (NOT private.ksol_active_exam_target(v_exam) AND NOT EXISTS (SELECT 1 FROM public.tests t WHERE t.id=v_id AND t.target_exam=v_exam)) then
    raise exception 'Target exam is required';
  end if;
  if exists(select 1 from public.tests t join public.test_attempts a on a.test_id=t.id where t.id=v_id and (t.audience_type is distinct from v_audience or t.target_exam is distinct from v_exam or t.class_level is distinct from case when v_audience='school' then p_test->>'class_level' end)) then
    raise exception 'Audience cannot be changed after a test has attempts';
  end if;
  if coalesce(trim(p_test->>'subject'),'') = '' then raise exception 'Subject is required'; end if;
  if coalesce(trim(p_test->>'chapter'),'') = '' then raise exception 'Chapter is required'; end if;
  if coalesce((p_test->>'duration_minutes')::integer,0) not between 1 and 600 then
    raise exception 'Duration must be between 1 and 600 minutes';
  end if;
  if coalesce((p_test->>'attempt_limit')::integer,0) not between 1 and 20 then
    raise exception 'Attempt limit must be between 1 and 20';
  end if;
  v_total_marks := (p_test->>'total_marks')::numeric;
  if v_total_marks is null or v_total_marks <= 0 then raise exception 'Total marks must be positive'; end if;
  if jsonb_typeof(p_test->'questions') <> 'array'
     or jsonb_array_length(p_test->'questions') = 0
     or jsonb_array_length(p_test->'questions') <> jsonb_array_length(p_answer_key) then
    raise exception 'Questions and answer key must have the same non-zero length';
  end if;

  v_key := p_answer_key;
  for v_question in select value from jsonb_array_elements(p_test->'questions')
  loop
    if jsonb_typeof(v_question->'question') <> 'object'
       or (v_language_slot <> 'en' and coalesce(trim(v_question->'question'->>'hi'),'') = '')
       or (v_language_slot = 'en' and coalesce(trim(v_question->'question'->>'hi'),'') <> '')
       or (v_language_slot = 'hi' and coalesce(trim(v_question->'question'->>'en'),'') <> '')
       or (v_language_slot <> 'hi' and coalesce(trim(v_question->'question'->>'en'),'') = '') then
      raise exception 'Question % lacks required language text', v_index + 1;
    end if;
    if jsonb_typeof(v_question->'options') <> 'object'
       or jsonb_typeof(v_question->'options'->'hi') <> 'array'
       or jsonb_typeof(v_question->'options'->'en') <> 'array' then
      raise exception 'Question % needs bilingual options', v_index + 1;
    end if;
    v_option_count := jsonb_array_length(v_question->'options'->'en');
    if v_option_count < 2 or jsonb_array_length(v_question->'options'->'hi') <> v_option_count then
      raise exception 'Question % has invalid bilingual options', v_index + 1;
    end if;
    for v_option in
      select value #>> '{}' from jsonb_array_elements(v_question->'options'->'en') where v_language_slot <> 'hi'
      union all
      select value #>> '{}' from jsonb_array_elements(v_question->'options'->'hi') where v_language_slot <> 'en'
    loop
      if coalesce(trim(v_option),'') = '' then
        raise exception 'Question % contains a blank option', v_index + 1;
      end if;
    end loop;
    if (v_language_slot = 'en' and exists(select 1 from jsonb_array_elements(v_question->'options'->'hi') x where coalesce(btrim(x #>> '{}'),'') <> '')) OR
       (v_language_slot = 'hi' and exists(select 1 from jsonb_array_elements(v_question->'options'->'en') x where coalesce(btrim(x #>> '{}'),'') <> '')) THEN
      raise exception 'Question % includes an unexpected language slot', v_index + 1;
    END IF;
    if v_question ? 'explanation' then
      if jsonb_typeof(v_question->'explanation') <> 'object'
         or (v_language_slot <> 'hi' and coalesce(trim(v_question->'explanation'->>'en'),'') = '')
         or (v_language_slot <> 'en' and coalesce(trim(v_question->'explanation'->>'hi'),'') = '')
       or (v_language_slot = 'en' and coalesce(trim(v_question->'explanation'->>'hi'),'') <> '')
       or (v_language_slot = 'hi' and coalesce(trim(v_question->'explanation'->>'en'),'') <> '') then
        raise exception 'Question % explanation lacks required language text', v_index + 1;
      end if;
    end if;
    v_marks := coalesce((v_question->>'marks')::numeric, 1);
    if v_marks <= 0 then raise exception 'Question % marks must be positive', v_index + 1; end if;
    v_calculated_marks := v_calculated_marks + v_marks;
    if jsonb_typeof(v_key->v_index) <> 'number' then
      raise exception 'Question % answer must be a numeric option index', v_index + 1;
    end if;
    v_answer_text := v_key->>v_index;
    if v_answer_text !~ '^(0|[1-9][0-9]*)$' then
      raise exception 'Question % has an invalid answer index', v_index + 1;
    end if;
    if v_answer_text::numeric >= v_option_count then
      raise exception 'Question % answer index is outside the option range', v_index + 1;
    end if;
    v_index := v_index + 1;
  end loop;
  if v_calculated_marks <> v_total_marks then
    raise exception 'Total marks must equal the sum of question marks';
  end if;

  select jsonb_agg(value - array['correctAnswer','correct_answer','answer','answerKey','modelAnswer','model_answer'])
    into v_questions
  from jsonb_array_elements(p_test->'questions');

  insert into public.tests (
    id, title, class_level, audience_type,target_exam,subject, chapter, duration_minutes,
    total_marks, questions, attempt_limit, is_published, updated_at
  ) values (
    v_id, p_test->'title', case when v_audience='school' then p_test->>'class_level' end,v_audience,v_exam, trim(p_test->>'subject'),
    trim(p_test->>'chapter'), (p_test->>'duration_minutes')::integer,
    v_total_marks, v_questions, (p_test->>'attempt_limit')::integer,
    false, now()
  )
  on conflict (id) do update set
    title = excluded.title, class_level = excluded.class_level, audience_type=excluded.audience_type,target_exam=excluded.target_exam,
    subject = excluded.subject, chapter = excluded.chapter,
    duration_minutes = excluded.duration_minutes, total_marks = excluded.total_marks,
    questions = excluded.questions, attempt_limit = excluded.attempt_limit,
    is_published = false, updated_at = now();

  insert into public.test_answer_keys(test_id, answer_key, updated_at)
  values (v_id, v_key, now())
  on conflict (test_id) do update set answer_key = excluded.answer_key, updated_at = excluded.updated_at;
  return v_id;
end;
$function$;
CREATE OR REPLACE FUNCTION private.ksol_register_google_learner(p_name text, p_category text, p_class text, p_roll text, p_school text, p_exam text, p_board text, p_course text, p_institution text, p_interest text, p_consent boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_uid uuid:=auth.uid(); v_school text:=nullif(btrim(p_school),''); v_roll text:=nullif(btrim(p_roll),'');
BEGIN
 IF v_uid IS NULL OR p_consent IS DISTINCT FROM TRUE OR NOT EXISTS(SELECT 1 FROM auth.identities i JOIN auth.users u ON u.id=i.user_id WHERE i.user_id=v_uid AND i.provider='google' AND i.identity_data->>'email_verified'='true' AND u.email_confirmed_at IS NOT NULL AND lower(i.identity_data->>'email')=lower(u.email))
 THEN RAISE EXCEPTION 'Verified Google account and consent required' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=v_uid AND lower(r.role)<>'student') OR EXISTS(SELECT 1 FROM public.teacher_profiles WHERE user_id=v_uid) OR EXISTS(SELECT 1 FROM public.student_profiles WHERE user_id=v_uid)
 THEN RAISE EXCEPTION 'Use your existing account or contact support' USING ERRCODE='42501'; END IF;
 IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 1 AND 120 OR p_category IS NULL OR p_category NOT IN ('school','competitive','higher','general') THEN RAISE EXCEPTION 'Invalid learner details' USING ERRCODE='22023'; END IF;
 IF p_category='school' THEN
  IF p_class IS NULL OR p_class NOT IN ('6','7','8','9','10','11','12') OR coalesce(length(v_school),0)>160 OR coalesce(length(v_roll),0)>40 THEN RAISE EXCEPTION 'Invalid school details' USING ERRCODE='22023'; END IF;
  IF v_school IS NOT NULL AND v_roll IS NOT NULL THEN
   PERFORM pg_advisory_xact_lock(hashtextextended(lower(v_school)||':'||p_class||':'||lower(v_roll),0));
   IF EXISTS(SELECT 1 FROM public.student_profiles s WHERE lower(btrim(s.school_name))=lower(v_school) AND s.class_level=p_class AND lower(btrim(s.roll_no))=lower(v_roll)) THEN RAISE EXCEPTION 'Registration cannot be completed; contact support' USING ERRCODE='23505'; END IF;
  END IF;
 ELSIF p_category='competitive' AND NOT private.ksol_active_exam_target(btrim(p_exam)) THEN RAISE EXCEPTION 'Select a target exam' USING ERRCODE='22023';
 ELSIF p_category='higher' AND nullif(btrim(p_course),'') IS NULL THEN RAISE EXCEPTION 'Select a course' USING ERRCODE='22023';
 END IF;
 INSERT INTO public.student_profiles(user_id,student_name,learner_type,class_level,roll_no,school_name,target_exam,education_board,course,institution_name,learning_interest,approval_status,account_status,approved_at,approval_note)
 VALUES(v_uid,btrim(p_name),p_category,CASE WHEN p_category='school' THEN p_class END,CASE WHEN p_category='school' THEN v_roll END,CASE WHEN p_category='school' THEN v_school END,CASE WHEN p_category='competitive' THEN nullif(btrim(p_exam),'') END,CASE WHEN p_category='school' THEN nullif(btrim(p_board),'') END,CASE WHEN p_category='higher' THEN nullif(btrim(p_course),'') END,CASE WHEN p_category='higher' THEN nullif(btrim(p_institution),'') END,CASE WHEN p_category='general' THEN nullif(btrim(p_interest),'') END,'approved','active',now(),'Google verified; school identity self-reported; consent acknowledged');
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'Registration cannot be completed; contact support' USING ERRCODE='23505';
END; $function$;
CREATE OR REPLACE FUNCTION private.ksol_register_google_learner_multi(p_name text, p_category text, p_class text, p_roll text, p_school text, p_exams text[], p_board text, p_course text, p_institution text, p_interest text, p_consent boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_uid uuid:=auth.uid(); v_exams text[]:=coalesce(p_exams,ARRAY[]::text[]); v_allowed constant text[]:=ARRAY['UPSC','HPSC','SSC','UGC NET / JRF','HTET','CTET','Haryana CET','Teaching Recruitment','Banking','Railway','Other'];
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
 IF p_category='competitive' THEN
  IF cardinality(v_exams) NOT BETWEEN 1 AND 11 OR array_ndims(v_exams) IS DISTINCT FROM 1 OR EXISTS(SELECT 1 FROM unnest(v_exams) x WHERE x IS NULL OR NOT private.ksol_active_exam_target(x)) OR (SELECT count(DISTINCT x) FROM unnest(v_exams) x)<>cardinality(v_exams) THEN
   RAISE EXCEPTION 'Select one or more distinct supported examinations' USING ERRCODE='22023';
  END IF;
 ELSIF cardinality(v_exams)<>0 THEN RAISE EXCEPTION 'Exam selections require competitive category' USING ERRCODE='22023';
 END IF;
 PERFORM private.ksol_register_google_learner(p_name,p_category,p_class,p_roll,p_school,v_exams[1],p_board,p_course,p_institution,p_interest,p_consent);
 IF p_category='competitive' THEN
  UPDATE public.student_profiles SET additional_target_exams=coalesce(v_exams[2:cardinality(v_exams)],ARRAY[]::text[]) WHERE user_id=v_uid AND learner_type='competitive';
 END IF;
END; $function$;
CREATE OR REPLACE FUNCTION private.ksol_update_my_target_exams(p_exams text[], p_expected_updated_at timestamp with time zone)
 RETURNS text[]
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_uid uuid:=auth.uid(); v_profile public.student_profiles%rowtype; v_exams text[]:=coalesce(p_exams,ARRAY[]::text[]); v_allowed constant text[]:=ARRAY['UPSC','HPSC','SSC','UGC NET / JRF','HTET','CTET','Haryana CET','Teaching Recruitment','Banking','Railway','Other'];
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
 SELECT * INTO v_profile FROM public.student_profiles WHERE user_id=v_uid FOR UPDATE;
 IF NOT FOUND OR v_profile.learner_type IS DISTINCT FROM 'competitive' OR v_profile.approval_status IS DISTINCT FROM 'approved' OR v_profile.account_status IS DISTINCT FROM 'active' OR v_profile.deleted_at IS NOT NULL OR NOT private.ksol_my_google_verification() OR EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=v_uid AND lower(role)<>'student') OR EXISTS(SELECT 1 FROM public.teacher_profiles WHERE user_id=v_uid) THEN RAISE EXCEPTION 'Eligible verified competitive account required' USING ERRCODE='42501'; END IF;
 IF p_expected_updated_at IS NULL OR v_profile.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'Profile changed; refresh before saving' USING ERRCODE='40001'; END IF;
 IF cardinality(v_exams) NOT BETWEEN 1 AND 11 OR array_ndims(v_exams) IS DISTINCT FROM 1 OR EXISTS(SELECT 1 FROM unnest(v_exams) x WHERE x IS NULL OR (NOT private.ksol_active_exam_target(x) AND NOT coalesce(x=ANY(array_prepend(v_profile.target_exam,v_profile.additional_target_exams)),false))) OR (SELECT count(DISTINCT x) FROM unnest(v_exams) x)<>cardinality(v_exams) THEN RAISE EXCEPTION 'Select one or more distinct supported examinations' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM public.test_attempts a JOIN public.tests t ON t.id=a.test_id WHERE a.student_id=v_uid AND a.status='in_progress' AND a.expires_at>now() AND t.audience_type='competitive' AND NOT EXISTS(SELECT 1 FROM unnest(v_exams) x WHERE lower(btrim(x))=lower(btrim(t.target_exam)))) THEN RAISE EXCEPTION 'Finish the active test before removing its examination' USING ERRCODE='55000'; END IF;
 UPDATE public.student_profiles SET target_exam=v_exams[1],additional_target_exams=coalesce(v_exams[2:cardinality(v_exams)],ARRAY[]::text[]),updated_at=now() WHERE user_id=v_uid;
 RETURN v_exams;
END; $function$;
