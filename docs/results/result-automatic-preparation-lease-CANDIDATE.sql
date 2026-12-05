-- Review-only. Install after the private automatic preparation queue candidate.
-- Service-only machine claims; no admin impersonation, release, or approval.
-- An uncertain claim is quarantined for review rather than blindly re-uploaded.
CREATE FUNCTION public.ksol_claim_result_preparation()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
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
$fn$;
REVOKE ALL ON FUNCTION public.ksol_claim_result_preparation() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.ksol_claim_result_preparation() TO service_role;

CREATE FUNCTION public.ksol_fail_result_preparation(p_attempt_id uuid,p_claim_token uuid,p_safe_before_upload boolean)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE outcome text;
BEGIN
 -- Only an explicitly pre-upload error may retry; uncertain writes need review.
 UPDATE private.ksol_result_auto_queue q
 SET state=CASE WHEN p_safe_before_upload IS TRUE AND q.tries<3 THEN 'queued' ELSE 'needs_review' END,
 claim_token=NULL,claimed_at=NULL
 WHERE q.attempt_id=p_attempt_id AND q.claim_token=p_claim_token AND q.state='claimed'
 AND q.claimed_at>=clock_timestamp()-interval '5 minutes'
 RETURNING state INTO outcome;
 IF NOT FOUND THEN RAISE EXCEPTION 'Claim no longer valid' USING ERRCODE='22023'; END IF;
 RETURN outcome;
END;
$fn$;
REVOKE ALL ON FUNCTION public.ksol_fail_result_preparation(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.ksol_fail_result_preparation(uuid,uuid,boolean) TO service_role;
-- Deliberately no prepared-state or approval RPC yet: completing a job requires
-- independently verified immutable PDF bytes and snapshot-bound machine audit.
