-- Isolated private preparation and approval bridge. Existing endpoints unchanged; no sharing authorization.
BEGIN;
CREATE TABLE private.ksol_result_public_prepared (
 attempt_id uuid PRIMARY KEY REFERENCES private.ksol_result_auto_queue(attempt_id) ON DELETE CASCADE,
 artifact_sha256 text NOT NULL CHECK(artifact_sha256 ~ '^[0-9a-f]{64}$'),
 token_sha256 text UNIQUE NOT NULL CHECK(token_sha256 ~ '^[0-9a-f]{64}$')
);
ALTER TABLE private.ksol_result_public_prepared ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.ksol_result_public_prepared FROM PUBLIC,anon,authenticated,service_role;
-- No direct access to private tables.
-- Keep token and prepared PDF digest in the same transaction as the existing lease,
-- snapshot and storage verification. Any failure rolls back the entire operation.
CREATE FUNCTION ksol_qr_runtime.record_prepared_qr(
 p_attempt_id uuid,p_claim_token uuid,p_sha256 text,p_snapshot jsonb,p_token_sha256 text
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE outcome text;
BEGIN
 IF pg_catalog.current_setting('role',true) IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
 IF p_token_sha256 IS NULL OR p_token_sha256 !~ '^[0-9a-f]{64}$' THEN
  RAISE EXCEPTION 'Invalid verification binding';
 END IF;
 outcome:=public.ksol_record_prepared_result(p_attempt_id,p_claim_token,p_sha256,p_snapshot);
 IF outcome IS DISTINCT FROM 'prepared' THEN RAISE EXCEPTION 'Preparation unconfirmed'; END IF;
 INSERT INTO private.ksol_result_public_prepared(attempt_id,artifact_sha256,token_sha256)
 VALUES(p_attempt_id,p_sha256,p_token_sha256);
 RETURN outcome;
END;
$fn$;
REVOKE ALL ON FUNCTION ksol_qr_runtime.record_prepared_qr(uuid,uuid,text,jsonb,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION ksol_qr_runtime.record_prepared_qr(uuid,uuid,text,jsonb,text) TO service_role;

-- Called by the trusted admin review adapter after verifying admin JWT and PDF bytes.
-- Preserve original approval checks; project the same approved immutable snapshot,
-- not the learner's current profile or a fresh list of attempts.
CREATE FUNCTION ksol_qr_runtime.approve_prepared_qr(p_actor_id uuid,p_attempt_id uuid,p_sha256 text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE
 q private.ksol_result_auto_queue%ROWTYPE;
 b private.ksol_result_public_prepared%ROWTYPE;
 outcome text;
 display_rows jsonb;
 reference text;
 prefix text;
BEGIN
 IF pg_catalog.current_setting('role',true) IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
 IF p_actor_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles ur WHERE ur.user_id=p_actor_id AND lower(ur.role)='super_admin')
 THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
 SELECT * INTO q FROM private.ksol_result_auto_queue WHERE attempt_id=p_attempt_id AND state='prepared';
 IF NOT FOUND OR q.prepared_sha256 IS DISTINCT FROM p_sha256 THEN RAISE EXCEPTION 'Prepared artifact unavailable'; END IF;
 SELECT * INTO b FROM private.ksol_result_public_prepared WHERE attempt_id=p_attempt_id AND artifact_sha256=p_sha256;
 IF NOT FOUND THEN RAISE EXCEPTION 'QR binding unavailable'; END IF;
 IF q.prepared_snapshot->>'attemptId' IS DISTINCT FROM p_attempt_id::text
 OR q.prepared_snapshot->'examinations'->0->>'attemptId' IS DISTINCT FROM p_attempt_id::text
 THEN RAISE EXCEPTION 'Snapshot anchor mismatch'; END IF;
 SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
  'title',coalesce(nullif(value->'testTitle'->>'hi',''),value->'testTitle'->>'en'),
  'submittedAt',value->>'submittedAt','score',value->'score','totalMarks',value->'totalMarks','percentage',value->'percentage'
 ) ORDER BY ordinal) INTO display_rows
 FROM pg_catalog.jsonb_array_elements(q.prepared_snapshot->'examinations') WITH ORDINALITY AS e(value,ordinal);
 prefix:=pg_catalog.substr(pg_catalog.replace(p_attempt_id::text,'-',''),1,16);
 reference:=pg_catalog.lpad((('x'||pg_catalog.substr(prefix,1,8))::bit(32)::bigint)::text,10,'0')
 ||pg_catalog.lpad((('x'||pg_catalog.substr(prefix,9,8))::bit(32)::bigint)::text,10,'0');
 outcome:=public.ksol_admin_approve_prepared_result(p_actor_id,p_attempt_id,p_sha256);
 IF outcome IS DISTINCT FROM 'approved' THEN RAISE EXCEPTION 'Approval unconfirmed'; END IF;
 INSERT INTO private.ksol_result_public_verification(attempt_id,result_version,artifact_sha256,token_sha256,student_name,examinations,report_reference)
 VALUES(p_attempt_id,1,p_sha256,b.token_sha256,q.prepared_snapshot->>'studentName',display_rows,reference);
 RETURN outcome;
END;
$fn$;
REVOKE ALL ON FUNCTION ksol_qr_runtime.approve_prepared_qr(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION ksol_qr_runtime.approve_prepared_qr(uuid,uuid,text) TO service_role;
-- Server-only dispatcher for mixed legacy and QR-enabled prepared records.
-- A QR binding must match the exact reviewed digest; never downgrade on failure.
CREATE FUNCTION ksol_qr_runtime.approve_prepared_dispatch(p_actor_id uuid,p_attempt_id uuid,p_sha256 text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE b private.ksol_result_public_prepared%ROWTYPE; q private.ksol_result_auto_queue%ROWTYPE;
BEGIN
 IF pg_catalog.current_setting('role',true) IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
 IF p_actor_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles ur WHERE ur.user_id=p_actor_id AND lower(ur.role)='super_admin')
 THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
 SELECT * INTO q FROM private.ksol_result_auto_queue WHERE attempt_id=p_attempt_id AND state='prepared' FOR UPDATE;
 IF NOT FOUND OR q.prepared_sha256 IS DISTINCT FROM p_sha256 THEN RAISE EXCEPTION 'Prepared artifact unavailable'; END IF;
 SELECT * INTO b FROM private.ksol_result_public_prepared WHERE attempt_id=p_attempt_id;
 IF NOT FOUND THEN
  RETURN public.ksol_admin_approve_prepared_result(p_actor_id,p_attempt_id,p_sha256);
 END IF;
 IF b.artifact_sha256 IS DISTINCT FROM p_sha256 THEN RAISE EXCEPTION 'QR binding mismatch'; END IF;
 RETURN ksol_qr_runtime.approve_prepared_qr(p_actor_id,p_attempt_id,p_sha256);
END;
$fn$;
REVOKE ALL ON FUNCTION ksol_qr_runtime.approve_prepared_dispatch(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION ksol_qr_runtime.approve_prepared_dispatch(uuid,uuid,text) TO service_role;
CREATE FUNCTION public.ksol_record_prepared_result_with_qr(p_attempt_id uuid,p_claim_token uuid,p_sha256 text,p_snapshot jsonb,p_token_sha256 text) RETURNS text LANGUAGE sql SECURITY INVOKER SET search_path='' AS $rpc$ SELECT ksol_qr_runtime.record_prepared_qr(p_attempt_id,p_claim_token,p_sha256,p_snapshot,p_token_sha256 ); $rpc$;
REVOKE ALL ON FUNCTION public.ksol_record_prepared_result_with_qr(uuid,uuid,text,jsonb,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.ksol_record_prepared_result_with_qr(uuid,uuid,text,jsonb,text) TO service_role;
CREATE FUNCTION public.ksol_admin_approve_prepared_result_dispatch(p_actor_id uuid,p_attempt_id uuid,p_sha256 text) RETURNS text LANGUAGE sql SECURITY INVOKER SET search_path='' AS $rpc$ SELECT ksol_qr_runtime.approve_prepared_dispatch(p_actor_id,p_attempt_id,p_sha256 ); $rpc$;
REVOKE ALL ON FUNCTION public.ksol_admin_approve_prepared_result_dispatch(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.ksol_admin_approve_prepared_result_dispatch(uuid,uuid,text) TO service_role;
COMMIT;