-- Independent Academic Team and Mentor signatures; publish via authenticated super-admin RPC.
ALTER TABLE public.result_card_brand_assets DROP CONSTRAINT result_card_brand_assets_slot_check;
ALTER TABLE public.result_card_brand_assets ADD CONSTRAINT result_card_brand_assets_slot_check CHECK(slot IN ('right_logo','watermark','signature','academic_signature'));
CREATE FUNCTION public.ksol_save_result_brand_asset(p_slot text,p_image_data text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE actor uuid:=auth.uid();
BEGIN
 IF actor IS NULL OR public.is_super_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
 IF p_slot IS NULL OR p_slot NOT IN ('right_logo','watermark','signature','academic_signature') OR (p_slot='watermark' AND p_image_data IS NULL)
 OR (p_image_data IS NOT NULL AND (octet_length(p_image_data)>120000 OR p_image_data !~ '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]+={0,2}$')) THEN RAISE EXCEPTION 'Invalid branding image' USING ERRCODE='22023'; END IF;
 INSERT INTO public.result_card_brand_assets(slot,image_data,updated_by) VALUES(p_slot,p_image_data,actor)
 ON CONFLICT(slot) DO UPDATE SET image_data=excluded.image_data,updated_by=excluded.updated_by;
 RETURN true;
END;
$fn$;
REVOKE ALL ON FUNCTION public.ksol_save_result_brand_asset(text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.ksol_save_result_brand_asset(text,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.ksol_claim_result_preparation()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE job private.ksol_result_auto_queue%ROWTYPE;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM private.ksol_result_auto_config WHERE id=1 AND enabled) THEN RETURN NULL; END IF;
 UPDATE private.ksol_result_auto_queue q SET state='needs_review',claim_token=NULL,claimed_at=NULL
 WHERE q.state='claimed' AND q.claimed_at<clock_timestamp()-interval '5 minutes';
 -- Do not start a new render during an active exam; keep the exam path independent.
 IF EXISTS(SELECT 1 FROM public.test_attempts WHERE status='in_progress' AND (expires_at IS NULL OR expires_at>clock_timestamp())) THEN RETURN NULL; END IF;
 -- Only one active background render, even with parallel HTTP invocations.
 IF NOT pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('ksol-result-preparation-worker-v1',0)) THEN RETURN NULL; END IF;
 IF EXISTS(SELECT 1 FROM private.ksol_result_auto_queue WHERE state='claimed') THEN RETURN NULL; END IF;
 -- Rebuild only unpublished prepared cards when their published branding changes.
 -- Preserve existing artifacts and approval/release records.
 UPDATE private.ksol_result_auto_queue q
 SET state='queued',tries=0,enqueued_at=clock_timestamp(),request_key=gen_random_uuid(),
     prepared_sha256=NULL,prepared_snapshot=NULL,prepared_at=NULL
 WHERE q.state='prepared'
 AND NOT EXISTS(SELECT 1 FROM private.ksol_result_release r WHERE r.attempt_id=q.attempt_id)
 AND q.prepared_snapshot->'branding' IS DISTINCT FROM jsonb_build_object(
   'leftLogo',(SELECT image_data FROM public.result_card_brand_logo WHERE id=1),
   'rightLogo',coalesce((SELECT image_data FROM public.result_card_brand_assets WHERE slot='right_logo'),(SELECT image_data FROM public.result_card_brand_logo WHERE id=1)),
   'watermark',(SELECT image_data FROM public.result_card_brand_assets WHERE slot='watermark'),
   'signature',(SELECT image_data FROM public.result_card_brand_assets WHERE slot='signature'),
   'academicSignature',(SELECT image_data FROM public.result_card_brand_assets WHERE slot='academic_signature'));
 UPDATE private.ksol_result_auto_queue q SET state='superseded'
 WHERE q.state='queued' AND (
 EXISTS(SELECT 1 FROM private.ksol_result_release r WHERE r.attempt_id=q.attempt_id)
 OR NOT EXISTS(SELECT 1 FROM public.test_attempts a WHERE a.id=q.attempt_id AND a.status='submitted'
 AND public.student_account_is_eligible(a.student_id) IS TRUE
 AND a.id=(SELECT n.id FROM public.test_attempts n JOIN public.tests t ON t.id=n.test_id
 WHERE n.student_id=a.student_id AND n.status='submitted' AND n.submitted_at IS NOT NULL
 AND n.total_marks>0 AND n.score>=0 AND n.score<=n.total_marks
 ORDER BY n.submitted_at DESC,n.id ASC LIMIT 1)));
 SELECT * INTO job FROM private.ksol_result_auto_queue q
 WHERE q.state='queued' AND q.tries<3 ORDER BY q.enqueued_at,q.attempt_id
 LIMIT 1 FOR UPDATE SKIP LOCKED;
 IF NOT FOUND THEN RETURN NULL; END IF;
 UPDATE private.ksol_result_auto_queue q SET state='claimed',claimed_at=clock_timestamp(),claim_token=gen_random_uuid(),tries=q.tries+1
 WHERE q.attempt_id=job.attempt_id RETURNING * INTO job;
 RETURN jsonb_build_object('attemptId',job.attempt_id,'requestKey',job.request_key,'claimToken',job.claim_token,'try',job.tries);
END;
$function$
;

CREATE OR REPLACE FUNCTION public.ksol_result_latest_five_snapshot(p_actor_id uuid, p_attempt_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_anchor jsonb;
  v_student uuid;
  v_rows jsonb;
  v_identity jsonb;
  v_branding jsonb;
  v_count integer;
  v_score numeric;
  v_max numeric;
BEGIN
  -- Cumulative reports also support competitive learners without school roll numbers.
  IF p_actor_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id=p_actor_id AND lower(ur.role)='super_admin'
  ) THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
  IF p_attempt_id IS NULL THEN
    RAISE EXCEPTION 'Invalid attempt' USING ERRCODE='22023';
  END IF;
  SELECT pg_catalog.jsonb_build_object(
    'attemptId',a.id,'studentId',a.student_id,'studentName',s.student_name,
    'templateVersion',d.version,'rollNo',s.roll_no,'classLevel',s.class_level
  ) INTO STRICT v_anchor
  FROM public.test_attempts a
  JOIN public.student_profiles s ON s.user_id=a.student_id
  JOIN public.result_card_templates d ON d.template_key='default' AND d.is_published
  WHERE a.id=p_attempt_id AND a.status='submitted'
    AND public.student_account_is_eligible(a.student_id) IS TRUE
    AND a.submitted_at IS NOT NULL AND a.total_marks>0
    AND a.score>=0 AND a.score<=a.total_marks
    AND nullif(btrim(s.student_name),'') IS NOT NULL;
  v_student := (v_anchor->>'studentId')::uuid;
  IF v_student IS NULL THEN
    RAISE EXCEPTION 'Result unavailable' USING ERRCODE='22023';
  END IF;
  SELECT pg_catalog.jsonb_build_object(
    'courseLabel',CASE WHEN to_jsonb(s)->>'learner_type'='competitive'
      THEN coalesce(nullif(to_jsonb(s)->>'target_exam',''),'Competitive Exams')
      WHEN to_jsonb(s)->>'learner_type' IN ('higher','general')
      THEN coalesce(nullif(to_jsonb(s)->>'course',''),nullif(s.class_level,''))
      ELSE coalesce('Class '||nullif(s.class_level,''),nullif(to_jsonb(s)->>'course','')) END,
    'schoolName',CASE WHEN coalesce(to_jsonb(s)->>'learner_type','school')='school'
      THEN s.school_name ELSE NULL END,
    'state',to_jsonb(s)->>'state','district',to_jsonb(s)->>'district',
    'email',CASE WHEN u.email ~* '^student[.][0-9]+@login[.]krishansir[.]online$' THEN NULL ELSE u.email END,
    'phone',coalesce(nullif(u.phone,''),substring(lower(u.email) from '^student[.]([0-9]+)@login[.]krishansir[.]online$'))
  ) INTO STRICT v_identity
  FROM public.student_profiles s JOIN auth.users u ON u.id=s.user_id
  WHERE s.user_id=v_student;
  SELECT pg_catalog.jsonb_build_object(
    'leftLogo',(SELECT image_data FROM public.result_card_brand_logo WHERE id=1),
    'rightLogo',coalesce((SELECT image_data FROM public.result_card_brand_assets WHERE slot='right_logo'),(SELECT image_data FROM public.result_card_brand_logo WHERE id=1)),
    'watermark',(SELECT image_data FROM public.result_card_brand_assets WHERE slot='watermark'),
    'signature',(SELECT image_data FROM public.result_card_brand_assets WHERE slot='signature'),
   'academicSignature',(SELECT image_data FROM public.result_card_brand_assets WHERE slot='academic_signature')
  ) INTO v_branding;
  WITH latest AS (
    SELECT a.id,a.test_id,t.title,a.score,a.total_marks,a.submitted_at
    FROM public.test_attempts a JOIN public.tests t ON t.id=a.test_id
    WHERE a.student_id=v_student AND a.status='submitted'
      AND a.submitted_at IS NOT NULL AND a.total_marks>0
      AND a.score>=0 AND a.score<=a.total_marks
    ORDER BY a.submitted_at DESC,a.id ASC LIMIT 5
  )
  SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'attemptId',id,'testId',test_id,'testTitle',title,
      'score',score,'totalMarks',total_marks,
      'percentage',pg_catalog.round(100*score::numeric/total_marks::numeric,1),
      'submittedAt',submitted_at
    ) ORDER BY submitted_at DESC,id ASC),
    count(*)::integer,sum(score),sum(total_marks)
    INTO v_rows,v_count,v_score,v_max FROM latest;
  IF v_count<1 OR v_max<=0 THEN
    RAISE EXCEPTION 'Result unavailable' USING ERRCODE='22023';
  END IF;
  -- The newest examination anchors the cumulative PDF and its barcode.
  -- Do not return a misleading snapshot for an older attempt.
  IF v_rows->0->>'attemptId' IS DISTINCT FROM p_attempt_id::text THEN
    RAISE EXCEPTION 'Newest submitted attempt required' USING ERRCODE='22023';
  END IF;
  RETURN v_anchor || v_identity || pg_catalog.jsonb_build_object(
    'branding',v_branding,'examinations',v_rows,'examCount',v_count,
    'aggregateScore',v_score,'aggregateTotalMarks',v_max,
    'aggregatePercentage',pg_catalog.round(100*v_score/v_max,1)
  );
END;
$function$
;

CREATE OR REPLACE FUNCTION public.ksol_worker_result_snapshot(p_attempt_id uuid, p_claim_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_anchor jsonb;
  v_student uuid;
  v_rows jsonb;
  v_identity jsonb;
  v_branding jsonb;
  v_count integer;
  v_score numeric;
  v_max numeric;
BEGIN
  -- Cumulative reports also support competitive learners without school roll numbers.
  IF NOT EXISTS(SELECT 1 FROM private.ksol_result_auto_config WHERE id=1 AND enabled)
     OR NOT EXISTS(SELECT 1 FROM private.ksol_result_auto_queue q WHERE q.attempt_id=p_attempt_id
        AND q.state='claimed' AND q.claim_token=p_claim_token AND q.claimed_at>=clock_timestamp()-interval '5 minutes')
     OR EXISTS(SELECT 1 FROM private.ksol_result_release r WHERE r.attempt_id=p_attempt_id)
  THEN RAISE EXCEPTION 'Worker claim unavailable' USING ERRCODE='42501'; END IF;
  IF p_attempt_id IS NULL THEN
    RAISE EXCEPTION 'Invalid attempt' USING ERRCODE='22023';
  END IF;
  SELECT pg_catalog.jsonb_build_object(
    'attemptId',a.id,'studentId',a.student_id,'studentName',s.student_name,
    'templateVersion',d.version,'rollNo',s.roll_no,'classLevel',s.class_level
  ) INTO STRICT v_anchor
  FROM public.test_attempts a
  JOIN public.student_profiles s ON s.user_id=a.student_id
  JOIN public.result_card_templates d ON d.template_key='default' AND d.is_published
  WHERE a.id=p_attempt_id AND a.status='submitted'
    AND public.student_account_is_eligible(a.student_id) IS TRUE
    AND a.submitted_at IS NOT NULL AND a.total_marks>0
    AND a.score>=0 AND a.score<=a.total_marks
    AND nullif(btrim(s.student_name),'') IS NOT NULL;
  v_student := (v_anchor->>'studentId')::uuid;
  IF v_student IS NULL THEN
    RAISE EXCEPTION 'Result unavailable' USING ERRCODE='22023';
  END IF;
  SELECT pg_catalog.jsonb_build_object(
    'courseLabel',CASE WHEN to_jsonb(s)->>'learner_type'='competitive'
      THEN coalesce(nullif(to_jsonb(s)->>'target_exam',''),'Competitive Exams')
      WHEN to_jsonb(s)->>'learner_type' IN ('higher','general')
      THEN coalesce(nullif(to_jsonb(s)->>'course',''),nullif(s.class_level,''))
      ELSE coalesce('Class '||nullif(s.class_level,''),nullif(to_jsonb(s)->>'course','')) END,
    'schoolName',CASE WHEN coalesce(to_jsonb(s)->>'learner_type','school')='school'
      THEN s.school_name ELSE NULL END,
    'state',to_jsonb(s)->>'state','district',to_jsonb(s)->>'district',
    'email',CASE WHEN u.email ~* '^student[.][0-9]+@login[.]krishansir[.]online$' THEN NULL ELSE u.email END,
    'phone',coalesce(nullif(u.phone,''),substring(lower(u.email) from '^student[.]([0-9]+)@login[.]krishansir[.]online$'))
  ) INTO STRICT v_identity
  FROM public.student_profiles s JOIN auth.users u ON u.id=s.user_id
  WHERE s.user_id=v_student;
  SELECT pg_catalog.jsonb_build_object(
    'leftLogo',(SELECT image_data FROM public.result_card_brand_logo WHERE id=1),
    'rightLogo',coalesce((SELECT image_data FROM public.result_card_brand_assets WHERE slot='right_logo'),(SELECT image_data FROM public.result_card_brand_logo WHERE id=1)),
    'watermark',(SELECT image_data FROM public.result_card_brand_assets WHERE slot='watermark'),
    'signature',(SELECT image_data FROM public.result_card_brand_assets WHERE slot='signature'),
   'academicSignature',(SELECT image_data FROM public.result_card_brand_assets WHERE slot='academic_signature')
  ) INTO v_branding;
  WITH latest AS (
    SELECT a.id,a.test_id,t.title,a.score,a.total_marks,a.submitted_at
    FROM public.test_attempts a JOIN public.tests t ON t.id=a.test_id
    WHERE a.student_id=v_student AND a.status='submitted'
      AND a.submitted_at IS NOT NULL AND a.total_marks>0
      AND a.score>=0 AND a.score<=a.total_marks
    ORDER BY a.submitted_at DESC,a.id ASC LIMIT 5
  )
  SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'attemptId',id,'testId',test_id,'testTitle',title,
      'score',score,'totalMarks',total_marks,
      'percentage',pg_catalog.round(100*score::numeric/total_marks::numeric,1),
      'submittedAt',submitted_at
    ) ORDER BY submitted_at DESC,id ASC),
    count(*)::integer,sum(score),sum(total_marks)
    INTO v_rows,v_count,v_score,v_max FROM latest;
  IF v_count<1 OR v_max<=0 THEN
    RAISE EXCEPTION 'Result unavailable' USING ERRCODE='22023';
  END IF;
  -- The newest examination anchors the cumulative PDF and its barcode.
  -- Do not return a misleading snapshot for an older attempt.
  IF v_rows->0->>'attemptId' IS DISTINCT FROM p_attempt_id::text THEN
    RAISE EXCEPTION 'Newest submitted attempt required' USING ERRCODE='22023';
  END IF;
  RETURN v_anchor || v_identity || pg_catalog.jsonb_build_object(
    'branding',v_branding,'examinations',v_rows,'examCount',v_count,
    'aggregateScore',v_score,'aggregateTotalMarks',v_max,
    'aggregatePercentage',pg_catalog.round(100*v_score/v_max,1)
  );
END;
$function$
;

