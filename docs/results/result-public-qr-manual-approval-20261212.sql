BEGIN;
CREATE FUNCTION ksol_qr_runtime.approve_manual_qr(p_actor_id uuid,p_attempt_id uuid,p_expected_version integer,p_artifact_sha256 text,p_request_key uuid,p_expected_snapshot jsonb,p_token_sha256 text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE outcome text; display_rows jsonb; prefix text; reference text;
BEGIN
 IF pg_catalog.current_setting('role',true) IS DISTINCT FROM 'service_role' OR p_actor_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=p_actor_id AND lower(role)='super_admin') THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
 IF p_token_sha256 IS NULL OR p_token_sha256 !~ '^[0-9a-f]{64}$' OR p_expected_snapshot->>'attemptId' IS DISTINCT FROM p_attempt_id::text OR p_expected_snapshot->'examinations'->0->>'attemptId' IS DISTINCT FROM p_attempt_id::text THEN RAISE EXCEPTION 'Invalid QR binding'; END IF;
 SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('title',coalesce(nullif(value->'testTitle'->>'hi',''),value->'testTitle'->>'en'),'submittedAt',value->>'submittedAt','score',value->'score','totalMarks',value->'totalMarks','percentage',value->'percentage') ORDER BY ordinal)
 INTO display_rows FROM pg_catalog.jsonb_array_elements(p_expected_snapshot->'examinations') WITH ORDINALITY AS e(value,ordinal);
 prefix:=pg_catalog.substr(pg_catalog.replace(p_attempt_id::text,'-',''),1,16);
 reference:=pg_catalog.lpad((('x'||pg_catalog.substr(prefix,1,8))::bit(32)::bigint)::text,10,'0')||pg_catalog.lpad((('x'||pg_catalog.substr(prefix,9,8))::bit(32)::bigint)::text,10,'0');
 outcome:=public.ksol_result_approve_latest_five_pdf(p_actor_id,p_attempt_id,p_expected_version,p_artifact_sha256,p_request_key,p_expected_snapshot);
 IF outcome IS DISTINCT FROM 'approved' OR NOT EXISTS(SELECT 1 FROM private.ksol_result_release WHERE attempt_id=p_attempt_id AND result_version=p_expected_version AND artifact_sha256=p_artifact_sha256 AND state='approved') THEN RAISE EXCEPTION 'Approval not confirmed'; END IF;
 INSERT INTO private.ksol_result_public_verification(attempt_id,result_version,artifact_sha256,token_sha256,student_name,examinations,report_reference)
 VALUES(p_attempt_id,p_expected_version,p_artifact_sha256,p_token_sha256,p_expected_snapshot->>'studentName',display_rows,reference)
 ON CONFLICT (attempt_id,result_version) DO NOTHING;
 IF NOT EXISTS(SELECT 1 FROM private.ksol_result_public_verification WHERE attempt_id=p_attempt_id AND result_version=p_expected_version AND artifact_sha256=p_artifact_sha256 AND token_sha256=p_token_sha256) THEN RAISE EXCEPTION 'QR binding conflict'; END IF;
 RETURN outcome;
END;
$fn$;
REVOKE ALL ON FUNCTION ksol_qr_runtime.approve_manual_qr(uuid,uuid,integer,text,uuid,jsonb,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION ksol_qr_runtime.approve_manual_qr(uuid,uuid,integer,text,uuid,jsonb,text) TO service_role;
CREATE FUNCTION public.ksol_result_approve_latest_five_pdf_with_qr(p_actor_id uuid,p_attempt_id uuid,p_expected_version integer,p_artifact_sha256 text,p_request_key uuid,p_expected_snapshot jsonb,p_token_sha256 text)
RETURNS text LANGUAGE sql SECURITY INVOKER SET search_path='' AS $fn$ SELECT ksol_qr_runtime.approve_manual_qr(p_actor_id,p_attempt_id,p_expected_version,p_artifact_sha256,p_request_key,p_expected_snapshot,p_token_sha256); $fn$;
REVOKE ALL ON FUNCTION public.ksol_result_approve_latest_five_pdf_with_qr(uuid,uuid,integer,text,uuid,jsonb,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.ksol_result_approve_latest_five_pdf_with_qr(uuid,uuid,integer,text,uuid,jsonb,text) TO service_role;
COMMIT;