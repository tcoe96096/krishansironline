-- Expand exact teacher assignment scope keys to existing competitive exam IDs.
-- No teacher records or permissions changed. Existing school-only authoring guards remain unchanged.
ALTER TABLE public.teacher_assignments ADD CONSTRAINT teacher_assignments_scope_key_check CHECK (class_level IN ('6','7','8','9','10','11','12','exam:htet','exam:ctet','exam:ugc-net-political-science','exam:ugc-net-education','exam:upsc-hpsc','exam:teacher-recruitment','exam:railways','exam:ssc','exam:state-pcs','exam:banking','exam:haryana-cet'));
ALTER TABLE public.teacher_assignments DROP CONSTRAINT teacher_assignments_class_level_check;
CREATE OR REPLACE FUNCTION public.teacher_v2_admin_edit_application(p_teacher_user_id uuid, p_expected_revision integer, p_profile jsonb, p_qualifications jsonb, p_scopes jsonb, p_reason text, p_submit boolean, p_edit_reason text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_actor uuid:=auth.uid(); v_profile public.teacher_profiles; v_revision integer; q jsonb; s jsonb;
 p_display_name text; p_contact_email text; p_phone text; p_experience_years integer;
BEGIN
 IF v_actor IS NULL OR NOT coalesce(public.is_super_admin(),false) OR v_actor=p_teacher_user_id THEN
   RAISE EXCEPTION 'Independent Super Admin required' USING ERRCODE='42501';
 END IF;
 IF NOT private.teacher_v2_feature_enabled('registration') THEN RAISE EXCEPTION 'Teacher registration disabled' USING ERRCODE='42501'; END IF;
 IF p_edit_reason IS NULL OR char_length(btrim(p_edit_reason)) NOT BETWEEN 12 AND 1000 THEN RAISE EXCEPTION 'Invalid edit reason' USING ERRCODE='22023'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_teacher_user_id::text,0));
 SELECT * INTO v_profile FROM public.teacher_profiles WHERE user_id=p_teacher_user_id FOR UPDATE;
 IF NOT FOUND OR v_profile.status NOT IN ('pending','rejected') OR v_profile.employee_id IS NOT NULL THEN RAISE EXCEPTION 'Only pre-approval applications may be edited' USING ERRCODE='42501'; END IF;
 IF p_expected_revision IS DISTINCT FROM v_profile.revision THEN RAISE EXCEPTION 'Application changed; reload before editing' USING ERRCODE='40001'; END IF;
 IF jsonb_typeof(p_profile) IS DISTINCT FROM 'object' OR jsonb_typeof(p_qualifications) IS DISTINCT FROM 'array'
 OR jsonb_array_length(p_qualifications)>20 OR jsonb_typeof(p_scopes) IS DISTINCT FROM 'array'
 OR jsonb_array_length(p_scopes)>60 OR p_submit IS NULL
 OR (p_submit AND jsonb_array_length(p_scopes)=0)
 OR (p_reason IS NOT NULL AND char_length(btrim(p_reason))>1000) THEN
 RAISE EXCEPTION 'Invalid application' USING ERRCODE='22023'; END IF;

 p_display_name:=p_profile->>'displayName'; p_contact_email:=p_profile->>'contactEmail'; p_phone:=p_profile->>'phone'; p_experience_years:=(p_profile->>'experienceYears')::integer;
  IF p_display_name IS NULL OR char_length(btrim(p_display_name)) NOT BETWEEN 2 AND 160
     OR p_display_name ~ '[[:cntrl:]]'
     OR (p_contact_email IS NOT NULL AND (
          char_length(p_contact_email) > 254 OR
          p_contact_email ~ '[[:cntrl:]]' OR
          pg_catalog.strpos(p_contact_email,pg_catalog.chr(92)) > 0 OR
          -- Explicitly reject common Unicode format controls and bidi spoofing.
          p_contact_email ~ U&'[\00AD\061C\200B-\200F\202A-\202E\2060-\206F\FEFF]' OR
          (p_contact_email <> '' AND p_contact_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')))
     OR (p_phone IS NOT NULL AND btrim(p_phone)<>'' AND
          (char_length(p_phone)>20 OR btrim(p_phone) !~ '^[+]?[0-9 ()-]+$'
           OR char_length(regexp_replace(p_phone,'[^0-9]','','g')) NOT BETWEEN 7 AND 15))
     OR (p_experience_years IS NOT NULL AND p_experience_years NOT BETWEEN 0 AND 70)
  THEN
    RAISE EXCEPTION 'Invalid teacher profile' USING ERRCODE='22023';
  END IF;

 IF to_regclass('public.result_staff_grants') IS NOT NULL THEN
  PERFORM 1 FROM public.result_staff_grants WHERE user_id=p_teacher_user_id AND is_active FOR UPDATE;
  IF FOUND THEN RAISE EXCEPTION 'Close legacy access before editing registration' USING ERRCODE='42501'; END IF;
 END IF;
 FOR q IN SELECT value FROM jsonb_array_elements(p_qualifications) LOOP
  IF jsonb_typeof(q) IS DISTINCT FROM 'object' OR q->>'title' IS NULL OR q->>'institution' IS NULL
   OR char_length(btrim(q->>'title')) NOT BETWEEN 2 AND 120 OR char_length(btrim(q->>'institution')) NOT BETWEEN 2 AND 160
   OR (q->>'title') ~ '[[:cntrl:]]' OR (q->>'institution') ~ '[[:cntrl:]]'
   OR q->>'year' IS NULL OR (q->>'year')::integer NOT BETWEEN 1950 AND extract(year FROM now())::integer THEN
   RAISE EXCEPTION 'Invalid qualification' USING ERRCODE='22023'; END IF;
 END LOOP;
 FOR s IN SELECT value FROM jsonb_array_elements(p_scopes) LOOP
  IF (s->>'classLevel') IS NULL OR (s->>'classLevel') NOT IN ('6','7','8','9','10','11','12','exam:htet','exam:ctet','exam:ugc-net-political-science','exam:ugc-net-education','exam:upsc-hpsc','exam:teacher-recruitment','exam:railways','exam:ssc','exam:state-pcs','exam:banking','exam:haryana-cet')
   OR (s->>'subject') IS NULL OR (s->>'subject') NOT IN ('Hindi','English','Sanskrit','Punjabi','Urdu','Bengali','Gujarati','Marathi','Tamil','Telugu','Kannada','Malayalam','Odia','Assamese','French','German','Spanish','Arabic','Persian','Mathematics','Science','Social Science','Physics','Chemistry','Biology','Computer Science','Political Science','History','Geography','Economics','Accountancy','Business Studies','Psychology','Physical Education','Fine Arts','Other')
   OR (s->>'workType') IS NULL OR (s->>'workType') NOT IN ('materials.draft','materials.review','assessment.draft','result.review') THEN
   RAISE EXCEPTION 'Invalid scope' USING ERRCODE='22023'; END IF;
 END LOOP;

 DELETE FROM public.teacher_qualifications WHERE teacher_user_id=p_teacher_user_id;
 INSERT INTO public.teacher_qualifications(teacher_user_id,title,institution,passing_year)
 SELECT p_teacher_user_id,btrim(value->>'title'),btrim(value->>'institution'),(value->>'year')::integer FROM jsonb_array_elements(p_qualifications);
 UPDATE public.teacher_profiles SET display_name=btrim(p_display_name),contact_email=nullif(btrim(p_contact_email),''),phone=nullif(btrim(p_phone),''),experience_years=p_experience_years,
 status='pending',revision=revision+1,requested_scopes=p_scopes,application_reason=nullif(btrim(p_reason),''),
 submitted_at=CASE WHEN p_submit THEN now() ELSE NULL END,updated_at=now()
 WHERE user_id=p_teacher_user_id RETURNING revision INTO v_revision;
 INSERT INTO public.teacher_audit_events(actor_user_id,teacher_user_id,action,reason,details)
 VALUES(v_actor,p_teacher_user_id,'application.admin_edited',btrim(p_edit_reason),jsonb_build_object('previous_revision',p_expected_revision,'revision',v_revision,'submitted',p_submit));
 RETURN v_revision;
END $function$;
CREATE OR REPLACE FUNCTION public.teacher_v2_save_application(p_profile jsonb, p_qualifications jsonb, p_scopes jsonb, p_reason text, p_submit boolean DEFAULT false, p_expected_revision integer DEFAULT NULL::integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_actor uuid:=auth.uid(); v_profile public.teacher_profiles; v_revision integer; q jsonb; s jsonb;
BEGIN
 IF v_actor IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
 IF NOT private.teacher_v2_feature_enabled('registration') THEN RAISE EXCEPTION 'Teacher registration disabled' USING ERRCODE='42501'; END IF;
 -- Serialize even first submissions; profile updates and approval lock the same account.
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_actor::text,0));
 SELECT * INTO v_profile FROM public.teacher_profiles WHERE user_id=v_actor FOR UPDATE;
 IF (v_profile.user_id IS NOT NULL AND p_expected_revision IS DISTINCT FROM v_profile.revision)
 OR (v_profile.user_id IS NULL AND p_expected_revision IS NOT NULL) THEN
  RAISE EXCEPTION 'Profile changed; reload before saving' USING ERRCODE='40001';
 END IF;
 IF FOUND AND (v_profile.status IN ('approved','suspended') OR v_profile.submitted_at IS NOT NULL) THEN
  RAISE EXCEPTION 'Withdraw pending application before editing; approved profiles are locked' USING ERRCODE='42501';
 END IF;
 IF jsonb_typeof(p_profile) IS DISTINCT FROM 'object' OR jsonb_typeof(p_qualifications) IS DISTINCT FROM 'array'
 OR jsonb_array_length(p_qualifications)>20 OR jsonb_typeof(p_scopes) IS DISTINCT FROM 'array'
 OR jsonb_array_length(p_scopes)>60 OR p_submit IS NULL
 OR (p_submit AND jsonb_array_length(p_scopes)=0)
 OR (p_reason IS NOT NULL AND char_length(btrim(p_reason))>1000) THEN
 RAISE EXCEPTION 'Invalid application' USING ERRCODE='22023'; END IF;
 -- Never let an applicant change a Super Admin-owned legacy grant.
 IF to_regclass('public.result_staff_grants') IS NOT NULL THEN
  PERFORM 1 FROM public.result_staff_grants WHERE user_id=v_actor AND is_active FOR UPDATE;
  IF FOUND THEN RAISE EXCEPTION 'Super Admin must close legacy staff access before v2 enrollment' USING ERRCODE='42501'; END IF;
 END IF;
 -- Rejected applicants may revise. No privileged fields are taken from client JSON.
 IF v_profile.status='rejected' THEN UPDATE public.teacher_profiles SET status='pending' WHERE user_id=v_actor; END IF;
 PERFORM public.teacher_v2_save_profile(p_profile->>'displayName',p_profile->>'contactEmail',p_profile->>'phone',(p_profile->>'experienceYears')::integer);
 FOR q IN SELECT value FROM jsonb_array_elements(p_qualifications) LOOP
  IF jsonb_typeof(q) IS DISTINCT FROM 'object' OR q->>'title' IS NULL OR q->>'institution' IS NULL
   OR char_length(btrim(q->>'title')) NOT BETWEEN 2 AND 120 OR char_length(btrim(q->>'institution')) NOT BETWEEN 2 AND 160
   OR (q->>'title') ~ '[[:cntrl:]]' OR (q->>'institution') ~ '[[:cntrl:]]'
   OR q->>'year' IS NULL OR (q->>'year')::integer NOT BETWEEN 1950 AND extract(year FROM now())::integer THEN
   RAISE EXCEPTION 'Invalid qualification' USING ERRCODE='22023'; END IF;
 END LOOP;
 FOR s IN SELECT value FROM jsonb_array_elements(p_scopes) LOOP
  IF (s->>'classLevel') IS NULL OR (s->>'classLevel') NOT IN ('6','7','8','9','10','11','12','exam:htet','exam:ctet','exam:ugc-net-political-science','exam:ugc-net-education','exam:upsc-hpsc','exam:teacher-recruitment','exam:railways','exam:ssc','exam:state-pcs','exam:banking','exam:haryana-cet')
   OR (s->>'subject') IS NULL OR (s->>'subject') NOT IN ('Hindi','English','Sanskrit','Punjabi','Urdu','Bengali','Gujarati','Marathi','Tamil','Telugu','Kannada','Malayalam','Odia','Assamese','French','German','Spanish','Arabic','Persian','Mathematics','Science','Social Science','Physics','Chemistry','Biology','Computer Science','Political Science','History','Geography','Economics','Accountancy','Business Studies','Psychology','Physical Education','Fine Arts','Other')
   OR (s->>'workType') IS NULL OR (s->>'workType') NOT IN ('materials.draft','materials.review','assessment.draft','result.review') THEN
   RAISE EXCEPTION 'Invalid scope' USING ERRCODE='22023'; END IF;
 END LOOP;
 DELETE FROM public.teacher_qualifications WHERE teacher_user_id=v_actor;
 INSERT INTO public.teacher_qualifications(teacher_user_id,title,institution,passing_year)
 SELECT v_actor,btrim(value->>'title'),btrim(value->>'institution'),(value->>'year')::integer FROM jsonb_array_elements(p_qualifications);
 UPDATE public.teacher_profiles SET revision=revision+1,requested_scopes=p_scopes,application_reason=NULLIF(btrim(p_reason),''),
 submitted_at=CASE WHEN p_submit THEN now() ELSE NULL END,updated_at=now() WHERE user_id=v_actor RETURNING revision INTO v_revision;
 INSERT INTO public.teacher_audit_events(actor_user_id,teacher_user_id,action,reason,details)
 VALUES(v_actor,v_actor,CASE WHEN p_submit THEN 'application.submitted' ELSE 'profile.saved' END,'Applicant saved own teacher application',jsonb_build_object('revision',v_revision));
 RETURN v_revision;
END $function$;
CREATE OR REPLACE FUNCTION public.teacher_v2_set_assignment(p_teacher_user_id uuid, p_class_level text, p_subject text, p_work_type text, p_action text, p_reason text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_assignment_id uuid; v_status text;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(public.is_super_admin(),false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Super Admin authorization required' USING ERRCODE='42501';
  END IF;
  IF p_reason IS NULL OR char_length(trim(p_reason)) NOT BETWEEN 12 AND 1000 THEN
    RAISE EXCEPTION 'A decision reason of 12–1000 characters is required';
  END IF;
  IF p_class_level IS NULL OR p_class_level NOT IN ('6','7','8','9','10','11','12','exam:htet','exam:ctet','exam:ugc-net-political-science','exam:ugc-net-education','exam:upsc-hpsc','exam:teacher-recruitment','exam:railways','exam:ssc','exam:state-pcs','exam:banking','exam:haryana-cet')
    OR p_subject IS NULL OR p_subject NOT IN ('Hindi','English','Sanskrit','Punjabi','Urdu','Bengali','Gujarati','Marathi','Tamil','Telugu','Kannada','Malayalam','Odia','Assamese','French','German','Spanish','Arabic','Persian','Mathematics','Science','Social Science','Physics','Chemistry','Biology','Computer Science','Political Science','History','Geography','Economics','Accountancy','Business Studies','Psychology','Physical Education','Fine Arts','Other')
    OR p_work_type IS NULL OR p_work_type NOT IN ('materials.draft','materials.review','assessment.draft','result.review')
    OR p_action IS NULL OR p_action NOT IN ('grant','revoke') THEN
    RAISE EXCEPTION 'Invalid assignment scope or action';
  END IF;
  IF p_action='grant' AND NOT private.teacher_v2_feature_enabled('registration') THEN
    RAISE EXCEPTION 'Teacher assignment grants disabled' USING ERRCODE='42501'; END IF;
  -- Analytics is an independent permission: it must not enable assessment
  -- editing or general advanced assignments, and cannot be granted while OFF.
  -- Basic Beta may grant materials.draft only. Material review and assessment
  -- authoring both require the separately approved advanced-assignments flag.
  IF p_action='grant' AND p_work_type IN ('materials.review','assessment.draft')
     AND NOT private.teacher_v2_feature_enabled('advanced_assignments') THEN
    RAISE EXCEPTION 'Advanced teacher assignment grants disabled' USING ERRCODE='42501'; END IF;
  IF p_action='grant' AND p_work_type='result.review'
     AND NOT private.teacher_v2_feature_enabled('result_analytics') THEN
    RAISE EXCEPTION 'Scoped result analytics grants disabled' USING ERRCODE='42501'; END IF;
  SELECT status INTO v_status FROM public.teacher_profiles
    WHERE user_id=p_teacher_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Teacher profile does not exist' USING ERRCODE='42501';
  END IF;
  -- Suspended or rejected teachers must never receive new grants, but their
  -- existing grants must remain revocable by Super Admin for incident response.
  IF p_action='grant' AND v_status<>'approved' THEN
    RAISE EXCEPTION 'Only approved teachers can receive assignments' USING ERRCODE='42501';
  END IF;
  IF p_action='grant' THEN
    SELECT id INTO v_assignment_id FROM public.teacher_assignments
      WHERE teacher_user_id=p_teacher_user_id AND class_level=p_class_level
      AND subject=p_subject AND work_type=p_work_type AND status='active' FOR UPDATE;
    IF v_assignment_id IS NOT NULL THEN
      RAISE EXCEPTION 'Active assignment already exists';
    END IF;
    INSERT INTO public.teacher_assignments
      (teacher_user_id,class_level,subject,work_type,assigned_by)
      VALUES(p_teacher_user_id,p_class_level,p_subject,p_work_type,auth.uid())
      RETURNING id INTO v_assignment_id;
  ELSE
    UPDATE public.teacher_assignments SET status='revoked',revoked_by=auth.uid(),revoked_at=now()
      WHERE teacher_user_id=p_teacher_user_id AND class_level=p_class_level
      AND subject=p_subject AND work_type=p_work_type AND status='active'
      RETURNING id INTO v_assignment_id;
    IF v_assignment_id IS NULL THEN RAISE EXCEPTION 'No active assignment to revoke'; END IF;
  END IF;
  INSERT INTO public.teacher_audit_events(actor_user_id,teacher_user_id,action,reason,details)
    VALUES(auth.uid(),p_teacher_user_id,'assignment.'||p_action,p_reason,
      jsonb_build_object('assignment_id',v_assignment_id,'class_level',p_class_level,
        'subject',p_subject,'work_type',p_work_type));
  RETURN v_assignment_id;
END;
$function$;
