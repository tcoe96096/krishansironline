CREATE FUNCTION ksol_qr_owner.resolve_private_report(p_token_sha256 text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE v_actor uuid:=auth.uid(); v_result jsonb; v_admin boolean;
BEGIN
 IF v_actor IS NULL OR p_token_sha256 IS NULL OR p_token_sha256 !~ '^[a-f0-9]{64}$' THEN RETURN NULL; END IF;
 v_admin:=public.is_super_admin() IS TRUE;
 SELECT pg_catalog.jsonb_build_object('attemptId',r.attempt_id,'version',r.result_version,'access',CASE WHEN r.recipient_id=v_actor THEN 'owner' ELSE 'admin' END)
 INTO v_result FROM private.ksol_result_public_verification v
 JOIN private.ksol_result_release r ON r.attempt_id=v.attempt_id AND r.result_version=v.result_version AND r.artifact_sha256=v.artifact_sha256
 WHERE v.token_sha256=p_token_sha256 AND r.state='released' AND r.released_at IS NOT NULL
 AND (r.recipient_id=v_actor OR v_admin)
 AND public.student_account_is_eligible(r.recipient_id) IS TRUE;
 RETURN v_result;
END; $fn$;
REVOKE ALL ON FUNCTION ksol_qr_owner.resolve_private_report(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION ksol_qr_owner.resolve_private_report(text) TO authenticated;
CREATE FUNCTION public.ksol_resolve_my_private_report(p_token_sha256 text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $fn$
 SELECT ksol_qr_owner.resolve_private_report(p_token_sha256);
$fn$;
REVOKE ALL ON FUNCTION public.ksol_resolve_my_private_report(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.ksol_resolve_my_private_report(text) TO authenticated;