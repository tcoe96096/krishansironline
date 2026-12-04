-- REVIEW ONLY. Do not apply automatically. Requires reviewed cumulative snapshot
-- and original private publication package. No change to existing issued PDFs.
BEGIN;
CREATE FUNCTION public.ksol_result_approve_latest_five_pdf(
  p_actor_id uuid,p_attempt_id uuid,p_expected_version integer,
  p_artifact_sha256 text,p_request_key uuid,p_expected_snapshot jsonb
) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE
  v_current jsonb;
  v_anchor jsonb;
BEGIN
  IF p_actor_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id=p_actor_id AND lower(ur.role)='super_admin'
  ) THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
  IF p_attempt_id IS NULL OR p_expected_version IS NULL OR p_expected_version<1
    OR p_request_key IS NULL OR p_artifact_sha256 IS NULL
    OR p_artifact_sha256 !~ '^[0-9a-f]{64}$'
    OR jsonb_typeof(p_expected_snapshot) IS DISTINCT FROM 'object'
  THEN RAISE EXCEPTION 'Invalid approval request' USING ERRCODE='22023'; END IF;
  -- Short fail-closed candidate guard: prevent concurrent writes to snapshot
  -- inputs, including new attempts and branding inserts. NOWAIT avoids waiting
  -- behind exam submission; contention must cause a retry, not data loss.
  -- Review lock scope, hosted permissions and eligibility dependencies before use.
  LOCK TABLE public.test_attempts,public.tests,public.student_profiles,
    public.user_roles,public.result_card_templates,public.result_card_brand_logo,
    public.result_card_brand_assets,auth.users IN SHARE MODE NOWAIT;
  v_current := public.ksol_result_latest_five_snapshot(p_actor_id,p_attempt_id);
  IF v_current IS DISTINCT FROM p_expected_snapshot
    OR v_current->'examinations'->0->>'attemptId' IS DISTINCT FROM p_attempt_id::text
  THEN RAISE EXCEPTION 'Report inputs changed; regenerate using latest attempt'
    USING ERRCODE='22023'; END IF;
  v_anchor := public.ksol_result_generation_snapshot(p_actor_id,p_attempt_id);
  -- Reuse immutable object, recipient, version, audit and request-key guards.
  -- The caller must have verified trusted rendering and exact stored PDF bytes.
  RETURN public.ksol_result_approve_pdf(p_actor_id,p_attempt_id,p_expected_version,
    p_artifact_sha256,p_request_key,v_anchor);
END;
$$;
REVOKE ALL ON FUNCTION public.ksol_result_approve_latest_five_pdf(uuid,uuid,integer,text,uuid,jsonb)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ksol_result_approve_latest_five_pdf(uuid,uuid,integer,text,uuid,jsonb)
  TO service_role;
COMMIT;
-- No endpoint wiring or release authorization. Draft-labelled PDFs must never
-- be approved for publication. Validate exact renderer, full recovery, lock
-- contention, cross-account denial and stale snapshots in isolated runtime.
