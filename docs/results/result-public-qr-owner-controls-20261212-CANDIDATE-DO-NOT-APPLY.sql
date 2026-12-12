-- Candidate only. Requires reviewed public verification storage and a real
-- verified adult/guardian authorization procedure. No consent is inferred.
BEGIN;
-- Recipient may always stop sharing their own issued report. A recipient
-- cannot enable sharing or restore withdrawn authorization with this RPC.
CREATE FUNCTION public.ksol_my_withdraw_result_public_sharing(p_attempt_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $fn$
DECLARE
 v_actor uuid:=auth.uid();
BEGIN
 IF v_actor IS NULL OR p_attempt_id IS NULL THEN RETURN false; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.test_attempts a
 WHERE a.id=p_attempt_id AND a.student_id=v_actor) THEN RETURN false; END IF;
 UPDATE private.ksol_result_public_authorization c
 SET withdrawn_at=pg_catalog.clock_timestamp()
 FROM private.ksol_result_public_verification v
 JOIN private.ksol_result_release r ON r.attempt_id=v.attempt_id
 WHERE v.attempt_id=p_attempt_id AND r.recipient_id=v_actor
 AND c.token_sha256=v.token_sha256 AND c.withdrawn_at IS NULL;
 RETURN true;
END;
$fn$;
REVOKE ALL ON FUNCTION public.ksol_my_withdraw_result_public_sharing(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.ksol_my_withdraw_result_public_sharing(uuid) TO authenticated;
-- Safe owner-only status, no credentials, identifiers beyond input or PII.
CREATE FUNCTION public.ksol_my_result_public_sharing_status(p_attempt_id uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $fn$
DECLARE
 v_actor uuid:=auth.uid();
 v_status text;
BEGIN
 IF v_actor IS NULL OR p_attempt_id IS NULL THEN RETURN 'unavailable'; END IF;
 SELECT CASE WHEN c.withdrawn_at IS NOT NULL THEN 'withdrawn'
 WHEN c.token_sha256 IS NOT NULL AND r.state='released' AND r.released_at IS NOT NULL
 AND public.student_account_is_eligible(v_actor) IS TRUE THEN 'authorized'
 ELSE 'disabled' END INTO v_status
 FROM private.ksol_result_release r
 JOIN private.ksol_result_public_verification v ON v.attempt_id=r.attempt_id
 AND v.result_version=r.result_version AND v.artifact_sha256=r.artifact_sha256
 LEFT JOIN private.ksol_result_public_authorization c ON c.token_sha256=v.token_sha256
 WHERE r.attempt_id=p_attempt_id AND r.recipient_id=v_actor;
 RETURN coalesce(v_status,'unavailable');
END;
$fn$;
REVOKE ALL ON FUNCTION public.ksol_my_result_public_sharing_status(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.ksol_my_result_public_sharing_status(uuid) TO authenticated;
COMMIT;
-- No public data or activation. Verify cross-account denial, withdrawal,
-- race with consent approval, account removal, and no implicit reauthorization.
