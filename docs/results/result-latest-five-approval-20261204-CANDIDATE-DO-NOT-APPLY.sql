-- REVIEW ONLY. Cumulative approval maintains original version, ownership, storage and audit contract.
-- No automatic migration. Validate lock scope and live permissions before deployment.
BEGIN;
-- MODULE 3 docs/results/ksol-result-approve-pdf-CANDIDATE-DO-NOT-APPLY.sql
CREATE FUNCTION public.ksol_result_approve_latest_five_pdf(
  p_actor_id uuid, p_attempt_id uuid, p_expected_version integer,
  p_artifact_sha256 text, p_request_key uuid, p_expected_snapshot jsonb
) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE
  v_actor uuid := p_actor_id;
  v_prior private.ksol_result_request%ROWTYPE;
  v_row private.ksol_result_release%ROWTYPE;
  v_attempt_locked uuid;
  v_status text;
  v_student uuid;
  v_object_key text;
  v_object_exists boolean;
  v_previous text;
  v_current jsonb;
BEGIN
  IF v_actor IS NULL OR NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id=v_actor AND lower(ur.role)='super_admin') THEN
    RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501';
  END IF;
  IF p_attempt_id IS NULL OR p_expected_version IS NULL OR p_expected_version < 1
    OR p_request_key IS NULL OR p_artifact_sha256 IS NULL
    OR p_expected_snapshot IS NULL OR jsonb_typeof(p_expected_snapshot) IS DISTINCT FROM 'object'
    OR p_artifact_sha256 !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Invalid approval request' USING ERRCODE='22023';
  END IF;
  -- Serialize retries with the same actor and approval key.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_actor::text||':approve:'||p_request_key::text,0)
  );
  SELECT * INTO v_prior FROM private.ksol_result_request
    WHERE actor_id=v_actor AND operation='approve' AND request_key=p_request_key;
  IF FOUND THEN
    IF v_prior.attempt_id IS DISTINCT FROM p_attempt_id
      OR v_prior.expected_version IS DISTINCT FROM p_expected_version
      OR v_prior.artifact_sha256 IS DISTINCT FROM p_artifact_sha256 THEN
      RAISE EXCEPTION 'Conflicting approval request key' USING ERRCODE='23505';
    END IF;
    RETURN v_prior.outcome;
  END IF;

  -- Review-only coarse concurrency guard; do not run during exams.
  -- Avoid blocking an existing writer and serialize cumulative approvals.
  LOCK TABLE public.test_attempts,public.tests,public.student_profiles,
    public.user_roles,public.result_card_templates,public.result_card_brand_logo,
    public.result_card_brand_assets,auth.users IN SHARE ROW EXCLUSIVE MODE NOWAIT;
  SELECT a.id,a.status,a.student_id INTO v_attempt_locked,v_status,v_student
    FROM public.test_attempts a WHERE a.id=p_attempt_id FOR UPDATE;
  IF v_attempt_locked IS NULL OR v_status IS DISTINCT FROM 'submitted'
    OR v_student IS NULL
    OR public.student_account_is_eligible(v_student) IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Attempt is not eligible' USING ERRCODE='22023';
  END IF;
  -- Hold the published template row until approval commits. Concurrent template
  -- updates must wait; a stale snapshot is rejected by the comparison below.
  PERFORM 1 FROM public.result_card_templates d
    WHERE d.template_key='default' AND d.is_published FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Published template unavailable' USING ERRCODE='22023'; END IF;
  v_current := public.ksol_result_latest_five_snapshot(v_actor,p_attempt_id);
  IF v_current IS DISTINCT FROM p_expected_snapshot
    OR v_current->'examinations'->0->>'attemptId' IS DISTINCT FROM p_attempt_id::text THEN
    RAISE EXCEPTION 'Result changed after preparation; regenerate or review PDF' USING ERRCODE='22023';
  END IF;
  v_object_key := p_attempt_id::text || '/v' || p_expected_version::text
    || '/' || p_artifact_sha256 || '.pdf';

  SELECT EXISTS (
    SELECT 1 FROM storage.objects o
    WHERE o.bucket_id='result-cards-private'
      AND o.name=v_object_key
      AND o.is_delete_marker IS FALSE
      AND o.archived_at IS NULL
      AND o.metadata->>'mimetype'='application/pdf'
      AND CASE WHEN o.metadata->>'size' ~ '^[0-9]{1,8}$' THEN (o.metadata->>'size')::bigint BETWEEN 8 AND 10485760 ELSE false END
  ) INTO v_object_exists;
  IF v_object_exists IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Private PDF artifact not found or invalid' USING ERRCODE='22023';
  END IF;

  SELECT * INTO v_row FROM private.ksol_result_release
    WHERE attempt_id=p_attempt_id FOR UPDATE;
  IF FOUND THEN
    -- A revised result must advance exactly one version from revoked state.
    IF v_row.state IS DISTINCT FROM 'revoked'
      OR v_row.recipient_id IS DISTINCT FROM v_student
      OR p_expected_version <> v_row.result_version+1 THEN
      RAISE EXCEPTION 'Existing result must first be revoked' USING ERRCODE='22023';
    END IF;
    v_previous := 'revoked';
    UPDATE private.ksol_result_release SET
      result_version=p_expected_version,
      artifact_sha256=p_artifact_sha256,
      pdf_object_key=v_object_key,
      state='approved',
      released_at=NULL,revoked_at=NULL,updated_at=pg_catalog.now()
      WHERE attempt_id=p_attempt_id;
  ELSE
    IF p_expected_version <> 1 THEN
      RAISE EXCEPTION 'First result version must be 1' USING ERRCODE='22023';
    END IF;
    v_previous := 'not_created';
    INSERT INTO private.ksol_result_release
      (attempt_id,recipient_id,result_version,artifact_sha256,pdf_object_key,state)
      VALUES(p_attempt_id,v_student,p_expected_version,p_artifact_sha256,v_object_key,'approved');
  END IF;

  INSERT INTO private.ksol_result_audit
    (actor_id,attempt_id,result_version,operation,previous_state,next_state,request_key)
    VALUES(v_actor,p_attempt_id,p_expected_version,'approve',v_previous,'approved',p_request_key);
  INSERT INTO private.ksol_result_request
    (actor_id,operation,request_key,attempt_id,expected_version,artifact_sha256,outcome)
    VALUES(v_actor,'approve',p_request_key,p_attempt_id,p_expected_version,p_artifact_sha256,'approved');
  RETURN 'approved';
END;
$$;
REVOKE ALL ON FUNCTION public.ksol_result_approve_latest_five_pdf(uuid,uuid,integer,text,uuid,jsonb)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ksol_result_approve_latest_five_pdf(uuid,uuid,integer,text,uuid,jsonb)
  TO service_role;

COMMIT;
-- No endpoint wiring. Draft PDFs must never be officially approved.
-- Validate competitive learners, changed snapshots, retry and concurrent exam writes.
