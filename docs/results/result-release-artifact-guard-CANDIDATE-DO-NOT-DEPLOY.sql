-- Review-only, separate Official Result release authorization required.
-- Keep transition EXECUTE grants disabled. Preserve revocation and replay paths.
-- This guard validates catalog metadata; download must still hash actual PDF bytes.
DO $patch$
DECLARE
  v_def text := pg_get_functiondef('public.ksol_result_transition(uuid,integer,text,uuid)'::regprocedure);
  v_marker text := 'IF p_operation=''release'' AND v_row.state=''approved'' THEN v_next:=''released'';';
  v_guard text := $guard$
  IF p_operation='release' THEN
    IF public.ksol_result_preparation_eligibility(p_attempt_id) IS DISTINCT FROM 'eligible'
       OR v_row.artifact_sha256 IS NULL OR v_row.artifact_sha256 !~ '^[0-9a-f]{64}$'
       OR v_row.pdf_object_key IS DISTINCT FROM p_attempt_id::text||'/v'||p_expected_version::text||'/'||v_row.artifact_sha256||'.pdf'
       OR NOT EXISTS (
         SELECT 1 FROM storage.objects o JOIN storage.buckets b ON b.id=o.bucket_id
         WHERE o.bucket_id='result-cards-private' AND b.public IS FALSE AND o.name=v_row.pdf_object_key
           AND o.metadata->>'mimetype'='application/pdf'
           AND CASE WHEN o.metadata->>'size' ~ '^[0-9]{1,8}$' THEN (o.metadata->>'size')::bigint BETWEEN 8 AND 10485760 ELSE FALSE END
       ) THEN RAISE EXCEPTION 'Result artifact not eligible for release' USING ERRCODE='22023';
    END IF;
  END IF;
$guard$;
BEGIN
 IF has_function_privilege('authenticated','public.ksol_result_transition(uuid,integer,text,uuid)','EXECUTE')
    OR has_function_privilege('anon','public.ksol_result_transition(uuid,integer,text,uuid)','EXECUTE') THEN
   RAISE EXCEPTION 'Transition gate must remain closed during review';
 END IF;
 IF position('Result artifact not eligible for release' in v_def)>0 THEN RETURN; END IF;
 IF (length(v_def)-length(replace(v_def,v_marker,'')))/length(v_marker)<>1 THEN
   RAISE EXCEPTION 'Reviewed transition boundary changed';
 END IF;
 EXECUTE replace(v_def,v_marker,v_guard||E'\n  '||v_marker);
END;
$patch$;
REVOKE ALL ON FUNCTION public.ksol_result_transition(uuid,integer,text,uuid) FROM PUBLIC,anon,authenticated,service_role;
-- No release, grants or new result rows are authorized by this candidate.
