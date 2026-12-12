-- Private, read-only projection for the service endpoint. No public activation.
BEGIN;
CREATE FUNCTION ksol_qr_runtime.lookup_authorized_result(p_token_sha256 text,p_pdf_sha256 text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE
  v_row private.ksol_result_public_verification%ROWTYPE;
  v_rows jsonb;
BEGIN
  -- Machine endpoint only. No student identity is impersonated.
  IF pg_catalog.current_setting('role',true) IS DISTINCT FROM 'service_role' THEN RETURN NULL; END IF;
  IF p_token_sha256 IS NULL OR p_token_sha256 !~ '^[0-9a-f]{64}$'
     OR (p_pdf_sha256 IS NOT NULL AND p_pdf_sha256 !~ '^[0-9a-f]{64}$') THEN
    RETURN NULL;
  END IF;
  SELECT v.* INTO v_row
  FROM private.ksol_result_public_verification v
  JOIN private.ksol_result_public_authorization c ON c.token_sha256=v.token_sha256
  JOIN private.ksol_result_release r ON r.attempt_id=v.attempt_id
    AND r.result_version=v.result_version AND r.artifact_sha256=v.artifact_sha256
  WHERE v.token_sha256=p_token_sha256 AND c.withdrawn_at IS NULL
    AND r.state='released' AND r.released_at IS NOT NULL
    AND public.student_account_is_eligible(r.recipient_id) IS TRUE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  -- Strict field projection; never return raw stored snapshot or internal IDs.
  IF EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(v_row.examinations) AS e(value)
      WHERE jsonb_typeof(value) IS DISTINCT FROM 'object'
      OR jsonb_typeof(value->'title') IS DISTINCT FROM 'string'
      OR jsonb_typeof(value->'submittedAt') IS DISTINCT FROM 'string'
      OR jsonb_typeof(value->'score') IS DISTINCT FROM 'number'
      OR jsonb_typeof(value->'totalMarks') IS DISTINCT FROM 'number'
      OR jsonb_typeof(value->'percentage') IS DISTINCT FROM 'number') THEN
    RETURN NULL;
  END IF;
  SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'title',value->'title','submittedAt',value->'submittedAt',
    'score',value->'score','totalMarks',value->'totalMarks','percentage',value->'percentage'
  ) ORDER BY ordinal) INTO v_rows
  FROM pg_catalog.jsonb_array_elements(v_row.examinations) WITH ORDINALITY AS e(value,ordinal);
  RETURN pg_catalog.jsonb_build_object(
    'status','verified','studentName',v_row.student_name,
    'examinations',v_rows,'reportReference',v_row.report_reference,
    'pdfMatches',CASE WHEN p_pdf_sha256 IS NULL THEN NULL ELSE p_pdf_sha256=v_row.artifact_sha256 END
  );
END;
$$;

REVOKE ALL ON FUNCTION ksol_qr_runtime.lookup_authorized_result(text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION ksol_qr_runtime.lookup_authorized_result(text,text) TO service_role;
CREATE FUNCTION public.ksol_result_public_lookup_server(p_token_sha256 text,p_pdf_sha256 text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$ SELECT ksol_qr_runtime.lookup_authorized_result(p_token_sha256,p_pdf_sha256); $$;
REVOKE ALL ON FUNCTION public.ksol_result_public_lookup_server(text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.ksol_result_public_lookup_server(text,text) TO service_role;
COMMIT;
