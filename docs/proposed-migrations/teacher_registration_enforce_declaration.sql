-- Require versioned personal consent on every new self-submission.
-- Existing submitted/approved records are not rewritten. Admin edits remain draft-only.
BEGIN;
ALTER FUNCTION public.teacher_v2_save_application(jsonb,jsonb,jsonb,text,boolean,integer) SET SCHEMA private;
ALTER FUNCTION private.teacher_v2_save_application(jsonb,jsonb,jsonb,text,boolean,integer) RENAME TO teacher_v2_save_application_internal;
REVOKE ALL ON FUNCTION private.teacher_v2_save_application_internal(jsonb,jsonb,jsonb,text,boolean,integer) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.teacher_v2_save_application(p_profile jsonb,p_qualifications jsonb,p_scopes jsonb,p_reason text,p_submit boolean DEFAULT false,p_expected_revision integer DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR p_submit IS DISTINCT FROM false THEN
  RAISE EXCEPTION 'Use the declaration submission endpoint; consent is required' USING ERRCODE='42501';
 END IF;
 RETURN private.teacher_v2_save_application_internal(p_profile,p_qualifications,p_scopes,p_reason,false,p_expected_revision);
END $$;
REVOKE ALL ON FUNCTION public.teacher_v2_save_application(jsonb,jsonb,jsonb,text,boolean,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.teacher_v2_save_application(jsonb,jsonb,jsonb,text,boolean,integer) TO authenticated;
CREATE OR REPLACE FUNCTION public.teacher_v2_submit_with_declaration(p_profile jsonb,p_qualifications jsonb,p_scopes jsonb,p_reason text,p_expected_revision integer,p_declaration_version text,p_truthful boolean,p_privacy boolean,p_conduct boolean)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_uid uuid:=auth.uid();v_revision integer;v_hash text;
BEGIN
 IF v_uid IS NULL OR p_declaration_version IS DISTINCT FROM 'KSOL-TEACHER-2026-12-08-v1' OR p_truthful IS DISTINCT FROM true OR p_privacy IS DISTINCT FROM true OR p_conduct IS DISTINCT FROM true THEN RAISE EXCEPTION 'Declaration and consent required' USING ERRCODE='22023'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text,0));
 IF EXISTS(SELECT 1 FROM public.teacher_profiles WHERE user_id=v_uid AND archived_at IS NOT NULL) THEN RAISE EXCEPTION 'Archived application cannot be submitted' USING ERRCODE='42501'; END IF;
 SELECT pg_catalog.encode(pg_catalog.sha256(image_bytes),'hex') INTO v_hash FROM private.teacher_registration_signatures WHERE teacher_user_id=v_uid;
 v_revision:=private.teacher_v2_save_application_internal(p_profile,p_qualifications,p_scopes,p_reason,true,p_expected_revision);
 INSERT INTO private.teacher_registration_declarations(teacher_user_id,profile_revision,declaration_version,signature_sha256) VALUES(v_uid,v_revision,p_declaration_version,v_hash);
 RETURN v_revision;
END $$;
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
 IF p_submit IS DISTINCT FROM false THEN RAISE EXCEPTION 'Teacher must personally accept the declaration and submit the revised application' USING ERRCODE='42501'; END IF;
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
  IF (s->>'classLevel') IS NULL OR NOT private.teacher_scope_allowed(s->>'classLevel',true)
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
COMMIT;
