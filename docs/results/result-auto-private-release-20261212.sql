-- Production-only additive migration. No public RPC or impersonated human actor.
-- Activation is separate; do not schedule before reviewing access and snapshot checks.
CREATE TABLE private.ksol_result_automation_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  attempt_id uuid NOT NULL,
  request_key uuid NOT NULL,
  artifact_sha256 text,
  operation text NOT NULL CHECK(operation IN ('requeue_qr','release','needs_review')),
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(attempt_id,request_key,operation)
);
ALTER TABLE private.ksol_result_automation_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.ksol_result_automation_events FROM PUBLIC, anon, authenticated, service_role;
CREATE OR REPLACE FUNCTION private.ksol_auto_release_snapshot(p_attempt_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY INVOKER
 SET search_path TO ''
AS $function$
DECLARE
  v_anchor jsonb;
  v_student uuid;
  v_category text;
  v_course_label text;
  v_rows jsonb;
  v_identity jsonb;
  v_branding jsonb;
  v_count integer;
  v_score numeric;
  v_max numeric;
BEGIN
  -- Cumulative reports also support competitive learners without school roll numbers.
  IF current_user <> 'postgres' OR session_user <> 'postgres' THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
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
  SELECT (CASE WHEN t.audience_type='competitive' THEN 'exam:'||lower(btrim(t.target_exam)) ELSE 'class:'||t.class_level END), CASE WHEN t.audience_type='competitive' THEN t.target_exam ELSE 'Class '||t.class_level END
    INTO STRICT v_category,v_course_label FROM public.test_attempts a JOIN public.tests t ON t.id=a.test_id WHERE a.id=p_attempt_id AND a.student_id=v_student;
  IF v_category IS NULL OR v_course_label IS NULL THEN RAISE EXCEPTION 'Result category unavailable' USING ERRCODE='22023'; END IF;
  SELECT pg_catalog.jsonb_build_object(
    'courseLabel',v_course_label,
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
    WHERE a.student_id=v_student AND (CASE WHEN t.audience_type='competitive' THEN 'exam:'||lower(btrim(t.target_exam)) ELSE 'class:'||t.class_level END)=v_category AND a.status='submitted'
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
REVOKE ALL ON FUNCTION private.ksol_auto_release_snapshot(uuid) FROM PUBLIC, anon, authenticated, service_role;
CREATE FUNCTION private.ksol_auto_release_tick()
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $fn$
DECLARE q private.ksol_result_auto_queue%ROWTYPE;
  b private.ksol_result_public_prepared%ROWTYPE;
  r private.ksol_result_release%ROWTYPE;
  has_release boolean; has_binding boolean; v_student uuid;
  fresh jsonb; obj text; ref_prefix text; ref_value text; display_rows jsonb;
BEGIN
  IF current_user <> 'postgres' OR session_user <> 'postgres' THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
  IF NOT EXISTS (SELECT 1 FROM private.ksol_result_auto_config WHERE id=1 AND enabled) THEN RETURN 'disabled'; END IF;
  IF EXISTS (SELECT 1 FROM public.test_attempts WHERE status='in_progress' AND (expires_at IS NULL OR expires_at>clock_timestamp())) THEN RETURN 'active_exam'; END IF;
  IF NOT pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('ksol-result-preparation-worker-v1',0)) THEN RETURN 'busy'; END IF;
  IF EXISTS (SELECT 1 FROM private.ksol_result_auto_queue WHERE state='claimed') THEN RETURN 'busy'; END IF;
  -- Match the existing approval concurrency guard; never wait on an exam writer.
  BEGIN
    LOCK TABLE public.test_attempts,public.tests,public.student_profiles,public.result_card_templates,public.result_card_brand_logo,public.result_card_brand_assets,auth.users IN SHARE ROW EXCLUSIVE MODE NOWAIT;
  EXCEPTION WHEN lock_not_available THEN RETURN 'busy'; END;
  IF EXISTS (SELECT 1 FROM public.test_attempts WHERE status='in_progress' AND (expires_at IS NULL OR expires_at>clock_timestamp())) THEN RETURN 'active_exam'; END IF;
  SELECT qq.* INTO q
  FROM private.ksol_result_auto_queue qq
  JOIN public.test_attempts a ON a.id=qq.attempt_id
  JOIN public.tests t ON t.id=a.test_id
  LEFT JOIN private.ksol_result_release rr ON rr.attempt_id=qq.attempt_id
  WHERE qq.state='prepared' AND (rr.attempt_id IS NULL OR rr.state='approved')
    AND a.status='submitted' AND a.submitted_at IS NOT NULL AND a.total_marks>0 AND a.score BETWEEN 0 AND a.total_marks
    AND public.student_account_is_eligible(a.student_id) IS TRUE
    AND a.id=(SELECT n.id FROM public.test_attempts n JOIN public.tests nt ON nt.id=n.test_id
      WHERE n.student_id=a.student_id AND (CASE WHEN nt.audience_type='competitive' THEN 'exam:'||lower(btrim(nt.target_exam)) ELSE 'class:'||nt.class_level END)
      =(CASE WHEN t.audience_type='competitive' THEN 'exam:'||lower(btrim(t.target_exam)) ELSE 'class:'||t.class_level END)
      AND n.status='submitted' AND n.submitted_at IS NOT NULL AND n.total_marks>0 AND n.score BETWEEN 0 AND n.total_marks
      ORDER BY n.submitted_at DESC,n.id ASC LIMIT 1)
    AND NOT EXISTS (SELECT 1 FROM private.ksol_result_automation_events e WHERE e.attempt_id=qq.attempt_id AND e.request_key=qq.request_key AND e.operation='needs_review')
  ORDER BY qq.prepared_at,qq.attempt_id LIMIT 1 FOR UPDATE OF qq SKIP LOCKED;
  IF NOT FOUND THEN RETURN 'idle'; END IF;
  SELECT * INTO r FROM private.ksol_result_release WHERE attempt_id=q.attempt_id FOR UPDATE;
  has_release:=FOUND;
  IF has_release AND r.state<>'approved' THEN RETURN 'already_handled'; END IF;
  SELECT * INTO b FROM private.ksol_result_public_prepared WHERE attempt_id=q.attempt_id FOR UPDATE;
  has_binding:=FOUND;
  -- Old pre-QR PDFs are preserved in storage. Regenerate only unpublished cards.
  IF NOT has_binding AND NOT has_release THEN
    INSERT INTO private.ksol_result_automation_events(attempt_id,request_key,artifact_sha256,operation,reason)
      VALUES(q.attempt_id,q.request_key,q.prepared_sha256,'requeue_qr','legacy prepared PDF requires current QR') ON CONFLICT DO NOTHING;
    UPDATE private.ksol_result_auto_queue SET state='queued',tries=0,enqueued_at=clock_timestamp(),request_key=gen_random_uuid(),prepared_sha256=NULL,prepared_snapshot=NULL,prepared_at=NULL WHERE attempt_id=q.attempt_id;
    RETURN 'requeued_qr';
  END IF;
  BEGIN
    fresh:=private.ksol_auto_release_snapshot(q.attempt_id);
    v_student:=(fresh->>'studentId')::uuid;
    obj:=q.attempt_id::text||'/v1/'||q.prepared_sha256||'.pdf';
    IF fresh IS DISTINCT FROM q.prepared_snapshot OR v_student IS NULL OR fresh->'examinations'->0->>'attemptId' IS DISTINCT FROM q.attempt_id::text
      OR NOT has_binding OR b.artifact_sha256 IS DISTINCT FROM q.prepared_sha256
      OR NOT EXISTS(SELECT 1 FROM storage.objects o JOIN storage.buckets sb ON sb.id=o.bucket_id WHERE o.bucket_id='result-cards-private' AND NOT sb.public AND o.name=obj AND o.is_delete_marker IS FALSE AND o.archived_at IS NULL AND o.metadata->>'mimetype'='application/pdf' AND CASE WHEN o.metadata->>'size' ~ '^[0-9]{1,8}$' THEN (o.metadata->>'size')::bigint BETWEEN 8 AND 10485760 ELSE false END)
      OR (has_release AND (r.result_version<>1 OR r.recipient_id IS DISTINCT FROM v_student OR r.artifact_sha256 IS DISTINCT FROM q.prepared_sha256 OR r.pdf_object_key IS DISTINCT FROM obj))
    THEN RAISE EXCEPTION 'stale or invalid prepared artifact' USING ERRCODE='22023'; END IF;
    IF NOT has_release THEN
      INSERT INTO private.ksol_result_release(attempt_id,recipient_id,result_version,artifact_sha256,pdf_object_key,state,released_at)
      VALUES(q.attempt_id,v_student,1,q.prepared_sha256,obj,'released',clock_timestamp());
    ELSE
      UPDATE private.ksol_result_release SET state='released',released_at=clock_timestamp(),updated_at=clock_timestamp() WHERE attempt_id=q.attempt_id AND state='approved';
    END IF;
    SELECT jsonb_agg(jsonb_build_object('title',coalesce(nullif(value->'testTitle'->>'hi',''),value->'testTitle'->>'en'),'submittedAt',value->>'submittedAt','score',value->'score','totalMarks',value->'totalMarks','percentage',value->'percentage') ORDER BY ordinal)
      INTO display_rows FROM jsonb_array_elements(fresh->'examinations') WITH ORDINALITY AS e(value,ordinal);
    ref_prefix:=substr(replace(q.attempt_id::text,'-',''),1,16);
    ref_value:=lpad((('x'||substr(ref_prefix,1,8))::bit(32)::bigint)::text,10,'0')||lpad((('x'||substr(ref_prefix,9,8))::bit(32)::bigint)::text,10,'0');
    INSERT INTO private.ksol_result_public_verification(attempt_id,result_version,artifact_sha256,token_sha256,student_name,examinations,report_reference)
      VALUES(q.attempt_id,1,q.prepared_sha256,b.token_sha256,fresh->>'studentName',display_rows,ref_value)
      ON CONFLICT (attempt_id,result_version) DO NOTHING;
    IF NOT EXISTS(SELECT 1 FROM private.ksol_result_public_verification v WHERE v.attempt_id=q.attempt_id AND v.result_version=1 AND v.token_sha256=b.token_sha256 AND v.artifact_sha256=q.prepared_sha256) THEN RAISE EXCEPTION 'QR binding conflict' USING ERRCODE='22023'; END IF;
    -- Do not grant public sharing authorization. Existing consent/withdrawal remains separate.
    INSERT INTO private.ksol_result_automation_events(attempt_id,request_key,artifact_sha256,operation,reason)
      VALUES(q.attempt_id,q.request_key,q.prepared_sha256,'release','validated snapshot, private artifact, QR binding; system release');
    RETURN 'released';
  EXCEPTION WHEN data_exception OR integrity_constraint_violation OR no_data_found THEN
    INSERT INTO private.ksol_result_automation_events(attempt_id,request_key,artifact_sha256,operation,reason)
      VALUES(q.attempt_id,q.request_key,q.prepared_sha256,'needs_review','stale/invalid snapshot, QR, or artifact; no release') ON CONFLICT DO NOTHING;
    RETURN 'needs_review';
  END;
END;
$fn$;
REVOKE ALL ON FUNCTION private.ksol_auto_release_tick() FROM PUBLIC, anon, authenticated, service_role;
