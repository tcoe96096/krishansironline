-- Review only. Machine preparation has no admin identity, no release capability.
-- Source shape follows the reviewed cumulative admin snapshot.
CREATE FUNCTION public.ksol_worker_result_snapshot(p_attempt_id uuid, p_claim_token uuid)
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
    'rightLogo',(SELECT image_data FROM public.result_card_brand_assets WHERE slot='right_logo'),
    'watermark',(SELECT image_data FROM public.result_card_brand_assets WHERE slot='watermark'),
    'signature',(SELECT image_data FROM public.result_card_brand_assets WHERE slot='signature')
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
$function$;
REVOKE ALL ON FUNCTION public.ksol_worker_result_snapshot(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.ksol_worker_result_snapshot(uuid,uuid) TO service_role;
ALTER TABLE private.ksol_result_auto_queue ADD COLUMN prepared_sha256 text CHECK(prepared_sha256 ~ '^[0-9a-f]{64}$'),
 ADD COLUMN prepared_snapshot jsonb,
 ADD COLUMN prepared_at timestamptz,
 ADD CONSTRAINT ksol_auto_prepared_complete CHECK(state<>'prepared' OR
  (prepared_sha256 IS NOT NULL AND prepared_snapshot IS NOT NULL AND prepared_at IS NOT NULL));
-- Snapshot is retained privately for explicit admin review; machine records
-- preparation, never approval. The worker verifies byte readback before calling.
CREATE FUNCTION public.ksol_record_prepared_result(p_attempt_id uuid,p_claim_token uuid,p_sha256 text,p_snapshot jsonb)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE current_snapshot jsonb; object_key text;
BEGIN
 IF p_sha256 IS NULL OR p_sha256 !~ '^[0-9a-f]{64}$' OR p_snapshot IS NULL OR jsonb_typeof(p_snapshot)<>'object'
 THEN RAISE EXCEPTION 'Invalid artifact' USING ERRCODE='22023'; END IF;
 -- Avoid blocking current exam writers; fail closed on conflicts.
 LOCK TABLE public.test_attempts,public.tests,public.student_profiles,public.result_card_templates,
   public.result_card_brand_logo,public.result_card_brand_assets,auth.users IN SHARE ROW EXCLUSIVE MODE NOWAIT;
 PERFORM 1 FROM private.ksol_result_auto_queue WHERE attempt_id=p_attempt_id AND state='claimed'
  AND claim_token=p_claim_token AND claimed_at>=clock_timestamp()-interval '5 minutes' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Claim unavailable' USING ERRCODE='22023'; END IF;
 current_snapshot:=public.ksol_worker_result_snapshot(p_attempt_id,p_claim_token);
 IF current_snapshot IS DISTINCT FROM p_snapshot THEN RAISE EXCEPTION 'Report changed' USING ERRCODE='22023'; END IF;
 object_key:=p_attempt_id::text||'/v1/'||p_sha256||'.pdf';
 IF NOT EXISTS(SELECT 1 FROM storage.objects o JOIN storage.buckets b ON b.id=o.bucket_id
  WHERE o.bucket_id='result-cards-private' AND NOT b.public AND o.name=object_key
  AND o.is_delete_marker IS FALSE AND o.archived_at IS NULL AND o.metadata->>'mimetype'='application/pdf'
  AND CASE WHEN o.metadata->>'size' ~ '^[0-9]{1,8}$' THEN (o.metadata->>'size')::bigint BETWEEN 8 AND 10485760 ELSE false END)
 THEN RAISE EXCEPTION 'Private prepared PDF missing' USING ERRCODE='22023'; END IF;
 UPDATE private.ksol_result_auto_queue SET state='prepared',claimed_at=NULL,claim_token=NULL,
  prepared_sha256=p_sha256,prepared_snapshot=p_snapshot,prepared_at=clock_timestamp() WHERE attempt_id=p_attempt_id;
 RETURN 'prepared';
END;
$fn$;
REVOKE ALL ON FUNCTION public.ksol_record_prepared_result(uuid,uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.ksol_record_prepared_result(uuid,uuid,text,jsonb) TO service_role;
-- No authenticated grant, no release table mutation, no scheduler.
