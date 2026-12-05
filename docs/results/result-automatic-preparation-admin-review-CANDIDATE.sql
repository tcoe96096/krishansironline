-- Review-only admin bridge. Machine preparation never approves or publishes.
CREATE FUNCTION public.ksol_admin_prepared_result_status(p_attempt_id uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE result text;
BEGIN
 IF auth.uid() IS NULL OR public.is_super_admin() IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
 SELECT q.state INTO result FROM private.ksol_result_auto_queue q WHERE q.attempt_id=p_attempt_id;
 RETURN result;
END;
$fn$;
REVOKE ALL ON FUNCTION public.ksol_admin_prepared_result_status(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.ksol_admin_prepared_result_status(uuid) TO authenticated;

-- Only the private Edge function, after verifying the actual admin JWT, can
-- obtain the prepared artifact for byte-level readback. No client paths.
CREATE FUNCTION public.ksol_admin_prepared_result_manifest(p_actor_id uuid,p_attempt_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE q private.ksol_result_auto_queue%ROWTYPE;
BEGIN
 IF p_actor_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles ur WHERE ur.user_id=p_actor_id AND lower(ur.role)='super_admin') THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
 SELECT * INTO q FROM private.ksol_result_auto_queue WHERE attempt_id=p_attempt_id AND state='prepared';
 IF NOT FOUND OR q.prepared_snapshot IS DISTINCT FROM public.ksol_result_latest_five_snapshot(p_actor_id,p_attempt_id)
 OR EXISTS(SELECT 1 FROM private.ksol_result_release WHERE attempt_id=p_attempt_id) THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('sha256',q.prepared_sha256,'requestKey',q.request_key);
END;
$fn$;
REVOKE ALL ON FUNCTION public.ksol_admin_prepared_result_manifest(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.ksol_admin_prepared_result_manifest(uuid,uuid) TO service_role;

-- Call only after real admin JWT verification and exact immutable PDF byte readback.
-- Existing approval routine repeats current snapshot, metadata, recipient and version
-- checks and records actual admin actor. No synthetic admin and no release.
CREATE FUNCTION public.ksol_admin_approve_prepared_result(p_actor_id uuid,p_attempt_id uuid,p_sha256 text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE q private.ksol_result_auto_queue%ROWTYPE; outcome text;
BEGIN
 IF p_actor_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles ur WHERE ur.user_id=p_actor_id AND lower(ur.role)='super_admin') THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
 SELECT * INTO q FROM private.ksol_result_auto_queue WHERE attempt_id=p_attempt_id AND state='prepared' FOR UPDATE;
 IF NOT FOUND OR q.prepared_sha256 IS DISTINCT FROM p_sha256 THEN RAISE EXCEPTION 'Prepared artifact unavailable' USING ERRCODE='22023'; END IF;
 outcome:=public.ksol_result_approve_latest_five_pdf(p_actor_id,p_attempt_id,1,q.prepared_sha256,q.request_key,q.prepared_snapshot);
 IF outcome IS DISTINCT FROM 'approved' THEN RAISE EXCEPTION 'Approval unconfirmed'; END IF;
 RETURN outcome;
END;
$fn$;
REVOKE ALL ON FUNCTION public.ksol_admin_approve_prepared_result(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.ksol_admin_approve_prepared_result(uuid,uuid,text) TO service_role;
