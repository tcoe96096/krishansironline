-- REVIEW ONLY. Requires approved private-publication module and hosted recovery.
-- Existing 20-digit Code 128 is a lookup reference, NOT an authenticity token.
-- A successful check is restricted to the eligible recipient's currently released
-- version and exact PDF SHA-256. The caller must hash the actual PDF bytes.
-- No public lookup, student details, object key, or write permissions.
BEGIN;
CREATE FUNCTION public.ksol_verify_my_result_barcode(
  p_reference text,p_expected_version integer,p_pdf_sha256 text
) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE
  v_prefix text;
  v_matches integer;
  v_verified boolean;
BEGIN
  IF auth.uid() IS NULL
    OR p_reference IS NULL OR p_reference !~ '^[0-9]{20}$'
    OR p_expected_version IS NULL OR p_expected_version < 1
    OR p_pdf_sha256 IS NULL OR p_pdf_sha256 !~ '^[0-9a-f]{64}$' THEN
    RETURN false;
  END IF;
  IF pg_catalog.substr(p_reference,1,10)::bigint > 4294967295
    OR pg_catalog.substr(p_reference,11,10)::bigint > 4294967295 THEN
    RETURN false;
  END IF;
  -- Invert the two unsigned 32-bit decimal chunks emitted by both renderers.
  v_prefix := pg_catalog.lpad(pg_catalog.to_hex(pg_catalog.substr(p_reference,1,10)::bigint),8,'0')
    || pg_catalog.lpad(pg_catalog.to_hex(pg_catalog.substr(p_reference,11,10)::bigint),8,'0');
  -- Fail closed on ambiguous truncated references within the authorized account.
  SELECT pg_catalog.count(*)::integer,
    COALESCE(pg_catalog.bool_and(q.result_version=p_expected_version
      AND q.artifact_sha256=p_pdf_sha256),false)
    INTO v_matches,v_verified
  FROM (
    SELECT r.result_version,r.artifact_sha256
    FROM private.ksol_result_release r
    WHERE r.recipient_id=auth.uid()
      AND r.state='released'
      AND pg_catalog.left(pg_catalog.replace(r.attempt_id::text,'-',''),16)=v_prefix
      AND public.ksol_can_view_released_result(r.attempt_id,r.result_version) IS TRUE
    LIMIT 2
  ) q;
  RETURN v_matches=1 AND v_verified IS TRUE;
END;
$$;
REVOKE ALL ON FUNCTION public.ksol_verify_my_result_barcode(text,integer,text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ksol_verify_my_result_barcode(text,integer,text)
  TO authenticated;
COMMIT;
-- Requires disposable PostgreSQL and hosted authorization checks before activation:
-- exact digest/version; changed PDF; wrong account; revoked result; ambiguous
-- prefix; malformed/overflow reference; anonymous access denied.
-- This is recipient-only byte integrity verification, not public certification.
