-- Modify existing routines only; preserve grants, queue uniqueness and final PDF validation.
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
 -- Rendering is external and read-only; unrelated in-progress exams do not block a claim.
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
 WHERE n.student_id=a.student_id AND (CASE WHEN t.audience_type='competitive' THEN 'exam:'||lower(btrim(t.target_exam)) ELSE 'class:'||t.class_level END)=(SELECT (CASE WHEN anchor_test.audience_type='competitive' THEN 'exam:'||lower(btrim(anchor_test.target_exam)) ELSE 'class:'||anchor_test.class_level END) FROM public.tests anchor_test WHERE anchor_test.id=a.test_id) AND n.status='submitted' AND n.submitted_at IS NOT NULL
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
CREATE OR REPLACE FUNCTION private.ksol_auto_release_tick()
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE q private.ksol_result_auto_queue%ROWTYPE;
  b private.ksol_result_public_prepared%ROWTYPE;
  r private.ksol_result_release%ROWTYPE;
  has_release boolean; has_binding boolean; v_student uuid;
  fresh jsonb; obj text; ref_prefix text; ref_value text; display_rows jsonb;
BEGIN
  IF current_user <> 'postgres' OR session_user <> 'postgres' THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
  IF NOT EXISTS (SELECT 1 FROM private.ksol_result_auto_config WHERE id=1 AND enabled) THEN RETURN 'disabled'; END IF;
  -- No global active-exam gate. Existing NOWAIT consistency lock skips actual writer conflicts.
  IF NOT pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('ksol-result-preparation-worker-v1',0)) THEN RETURN 'busy'; END IF;
  IF EXISTS (SELECT 1 FROM private.ksol_result_auto_queue WHERE state='claimed') THEN RETURN 'busy'; END IF;
  -- Match the existing approval concurrency guard; never wait on an exam writer.
  BEGIN
    LOCK TABLE public.test_attempts,public.tests,public.student_profiles,public.result_card_templates,public.result_card_brand_logo,public.result_card_brand_assets,auth.users IN SHARE ROW EXCLUSIVE MODE NOWAIT;
  EXCEPTION WHEN lock_not_available THEN RETURN 'busy'; END;
  -- No global active-exam gate. Existing NOWAIT consistency lock skips actual writer conflicts.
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
$function$
;
-- Maintain strict short lock budget in the existing release job.
SELECT cron.alter_job(job_id := (SELECT jobid FROM cron.job WHERE jobname='ksol-result-private-release-v1'),command := 'SET statement_timeout=''1000ms''; SET lock_timeout=''100ms''; SELECT private.ksol_enqueue_latest_result_cards(); SELECT private.ksol_auto_release_tick();');
