-- Keep unapproved automatic PDFs synchronized with the administrator-published branding.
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
   'rightLogo',(SELECT image_data FROM public.result_card_brand_assets WHERE slot='right_logo'),
   'watermark',(SELECT image_data FROM public.result_card_brand_assets WHERE slot='watermark'),
   'signature',(SELECT image_data FROM public.result_card_brand_assets WHERE slot='signature'));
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
