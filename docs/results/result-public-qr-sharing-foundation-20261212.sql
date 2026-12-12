-- Owner controls and admin-recorded independently verified sharing consent.
-- Public endpoint remains hard-disabled. This migration never inserts consent.
BEGIN;
CREATE SCHEMA ksol_qr_owner;
REVOKE ALL ON SCHEMA ksol_qr_owner FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA ksol_qr_owner TO authenticated;
CREATE TABLE private.ksol_result_public_withdrawal (
 token_sha256 text PRIMARY KEY REFERENCES private.ksol_result_public_verification(token_sha256) ON DELETE CASCADE,
 withdrawn_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp()
);
ALTER TABLE private.ksol_result_public_withdrawal ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.ksol_result_public_withdrawal FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION ksol_qr_owner.withdraw_sharing(p_attempt_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE v_actor uuid:=auth.uid(); v_token text;
BEGIN
 IF v_actor IS NULL OR p_attempt_id IS NULL THEN RETURN false; END IF;
 SELECT v.token_sha256 INTO v_token FROM private.ksol_result_public_verification v
 JOIN private.ksol_result_release r ON r.attempt_id=v.attempt_id AND r.result_version=v.result_version AND r.artifact_sha256=v.artifact_sha256
 WHERE v.attempt_id=p_attempt_id AND r.recipient_id=v_actor FOR UPDATE OF v;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO private.ksol_result_public_withdrawal(token_sha256) VALUES(v_token) ON CONFLICT DO NOTHING;
 UPDATE private.ksol_result_public_authorization SET withdrawn_at=pg_catalog.clock_timestamp()
 WHERE token_sha256=v_token AND withdrawn_at IS NULL;
 RETURN true;
END;
$fn$;
CREATE FUNCTION ksol_qr_owner.sharing_status(p_attempt_id uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE v_actor uuid:=auth.uid(); v_status text;
BEGIN
 IF v_actor IS NULL OR p_attempt_id IS NULL THEN RETURN 'unavailable'; END IF;
 SELECT CASE WHEN w.token_sha256 IS NOT NULL OR c.withdrawn_at IS NOT NULL THEN 'withdrawn'
 WHEN c.token_sha256 IS NOT NULL AND r.state='released' AND r.released_at IS NOT NULL AND public.student_account_is_eligible(v_actor) IS TRUE THEN 'authorized'
 ELSE 'disabled' END INTO v_status
 FROM private.ksol_result_release r JOIN private.ksol_result_public_verification v ON v.attempt_id=r.attempt_id
 AND v.result_version=r.result_version AND v.artifact_sha256=r.artifact_sha256
 LEFT JOIN private.ksol_result_public_authorization c ON c.token_sha256=v.token_sha256
 LEFT JOIN private.ksol_result_public_withdrawal w ON w.token_sha256=v.token_sha256
 WHERE r.attempt_id=p_attempt_id AND r.recipient_id=v_actor;
 RETURN coalesce(v_status,'unavailable');
END;
$fn$;
-- Only an actual signed-in super-admin may record per-report independently verified consent.
-- Evidence must be a reference to an existing verified authorization record, not an ID document.
-- No implied consent, no bulk operation, and withdrawn sharing cannot be re-enabled.
CREATE FUNCTION ksol_qr_owner.record_verified_authorization(p_attempt_id uuid,p_expected_version integer,p_kind text,p_evidence text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE v_actor uuid:=auth.uid(); v_token text;
BEGIN
 IF v_actor IS NULL OR public.is_super_admin() IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
 IF p_kind IS NULL OR p_kind NOT IN ('verified_adult','verified_guardian') OR p_evidence IS NULL
 OR p_evidence !~ '^[A-Za-z0-9._:-]{8,120}$' OR p_expected_version IS NULL OR p_expected_version<1 THEN
 RAISE EXCEPTION 'Verified authorization evidence required' USING ERRCODE='22023'; END IF;
 SELECT v.token_sha256 INTO v_token FROM private.ksol_result_public_verification v
 JOIN private.ksol_result_release r ON r.attempt_id=v.attempt_id AND r.result_version=v.result_version AND r.artifact_sha256=v.artifact_sha256
 WHERE v.attempt_id=p_attempt_id AND v.result_version=p_expected_version AND r.state='released' AND r.released_at IS NOT NULL
 AND public.student_account_is_eligible(r.recipient_id) IS TRUE FOR UPDATE OF v;
 IF NOT FOUND THEN RETURN false; END IF;
 IF EXISTS(SELECT 1 FROM private.ksol_result_public_withdrawal WHERE token_sha256=v_token) THEN RETURN false; END IF;
 INSERT INTO private.ksol_result_public_authorization(token_sha256,authorized_by,authorization_kind,evidence_reference)
 VALUES(v_token,v_actor,p_kind,p_evidence) ON CONFLICT DO NOTHING;
 RETURN FOUND;
END;
$fn$;
REVOKE ALL ON FUNCTION ksol_qr_owner.withdraw_sharing(uuid),ksol_qr_owner.sharing_status(uuid),ksol_qr_owner.record_verified_authorization(uuid,integer,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION ksol_qr_owner.withdraw_sharing(uuid),ksol_qr_owner.sharing_status(uuid),ksol_qr_owner.record_verified_authorization(uuid,integer,text,text) TO authenticated;
CREATE FUNCTION public.ksol_my_withdraw_result_public_sharing(p_attempt_id uuid)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $fn$ SELECT ksol_qr_owner.withdraw_sharing(p_attempt_id); $fn$;
CREATE FUNCTION public.ksol_my_result_public_sharing_status(p_attempt_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $fn$ SELECT ksol_qr_owner.sharing_status(p_attempt_id); $fn$;
CREATE FUNCTION public.ksol_admin_record_verified_result_sharing(p_attempt_id uuid,p_expected_version integer,p_kind text,p_evidence text)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $fn$ SELECT ksol_qr_owner.record_verified_authorization(p_attempt_id,p_expected_version,p_kind,p_evidence); $fn$;
REVOKE ALL ON FUNCTION public.ksol_my_withdraw_result_public_sharing(uuid),public.ksol_my_result_public_sharing_status(uuid),public.ksol_admin_record_verified_result_sharing(uuid,integer,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.ksol_my_withdraw_result_public_sharing(uuid),public.ksol_my_result_public_sharing_status(uuid),public.ksol_admin_record_verified_result_sharing(uuid,integer,text,text) TO authenticated;
COMMIT;
