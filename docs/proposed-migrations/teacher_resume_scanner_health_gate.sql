-- Fail closed for NEW reservations if scanner loses its heartbeat.
-- Previously reserved uploads can finish; no existing documents or settings changed.
BEGIN;
CREATE FUNCTION private.teacher_resume_upload_ready()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT private.teacher_v2_feature_enabled('resume_uploads')
 AND EXISTS(SELECT 1 FROM private.teacher_resume_scanner_accounts WHERE enabled)
 AND EXISTS(SELECT 1 FROM private.teacher_resume_scanner_health WHERE singleton AND last_success_at>=now()-interval '6 hours');
$$;
REVOKE ALL ON FUNCTION private.teacher_resume_upload_ready() FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.teacher_v2_resume_reserve(p_filename text, p_content_type text, p_size_bytes integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_id uuid := gen_random_uuid(); v_path text; v_ext text;
BEGIN
 IF auth.uid() IS NULL OR NOT private.teacher_resume_upload_ready()
    OR NOT private.teacher_v2_feature_enabled('registration') THEN
  RAISE EXCEPTION 'Private teacher resumes disabled' USING ERRCODE='42501';
 END IF;
 -- Serialize concurrent reservations so a teacher cannot bypass the quota.
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text,0));
 IF NOT EXISTS(SELECT 1 FROM public.teacher_profiles p
     WHERE p.user_id=auth.uid() AND p.status='pending' AND p.submitted_at IS NULL AND p.archived_at IS NULL) THEN
  RAISE EXCEPTION 'An editable teacher registration draft is required' USING ERRCODE='42501';
 END IF;
 IF (SELECT count(*) FROM public.teacher_resume_documents
     WHERE teacher_user_id=auth.uid())>=5 THEN
  RAISE EXCEPTION 'Maximum five private resume records; request administrator review' USING ERRCODE='22023';
 END IF;
 IF p_filename IS NULL OR char_length(btrim(p_filename)) NOT BETWEEN 5 AND 180
   OR position('/' in p_filename)>0 OR position(chr(92) in p_filename)>0
   OR position('..' in p_filename)>0
   OR p_filename ~ '[[:cntrl:]]' -- match client-side NUL/newline/DEL rejection
   OR p_size_bytes IS NULL OR p_size_bytes NOT BETWEEN 1 AND 5242880 THEN
  RAISE EXCEPTION 'Invalid resume metadata' USING ERRCODE='22023';
 END IF;
 IF lower(p_filename) LIKE '%.pdf' AND p_content_type='application/pdf'
 THEN v_ext:='.pdf';
 ELSIF lower(p_filename) LIKE '%.docx' AND p_content_type='application/vnd.openxmlformats-officedocument.wordprocessingml.document'
 THEN v_ext:='.docx';
 ELSE RAISE EXCEPTION 'Only PDF and DOCX allowed' USING ERRCODE='22023';
 END IF;
 v_path:=auth.uid()::text||'/'||v_id::text||v_ext;
 INSERT INTO public.teacher_resume_documents
  (id,teacher_user_id,storage_path,original_filename,content_type,size_bytes,upload_state)
 VALUES(v_id,auth.uid(),v_path,btrim(p_filename),p_content_type,p_size_bytes,'reserved');
 RETURN jsonb_build_object('document_id',v_id,'storage_path',v_path);
END $function$;
CREATE OR REPLACE FUNCTION public.teacher_v2_beta_capabilities()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('registration',private.teacher_v2_feature_enabled('registration'),
 'materials',private.teacher_v2_feature_enabled('material_authoring'),
 'analytics',private.teacher_v2_feature_enabled('result_analytics'),
 'resumes',private.teacher_resume_upload_ready(),
 'photos',private.teacher_v2_feature_enabled('profile_photos'),
 'advanced',private.teacher_v2_feature_enabled('advanced_assignments'));
END $function$;
COMMIT;