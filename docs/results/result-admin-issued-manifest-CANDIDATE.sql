-- Review before deployment. No change to student access.
BEGIN;
CREATE FUNCTION public.ksol_admin_issued_pdf_manifest(p_attempt_id uuid,p_expected_version integer)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE key text;
BEGIN
 IF auth.uid() IS NULL OR public.is_super_admin() IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501';
 END IF;
 SELECT r.pdf_object_key INTO key FROM private.ksol_result_release r
 WHERE r.attempt_id=p_attempt_id AND r.result_version=p_expected_version
 AND r.state='released' AND p_expected_version>0;
 RETURN key;
END;
$$;
REVOKE ALL ON FUNCTION public.ksol_admin_issued_pdf_manifest(uuid,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.ksol_admin_issued_pdf_manifest(uuid,integer) TO authenticated;
COMMIT;
