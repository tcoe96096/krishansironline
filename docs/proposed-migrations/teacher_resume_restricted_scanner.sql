-- Restricted scanner identity, no broad service-role secret required.
-- Does not activate resume uploads or authorize any account automatically.
BEGIN;
CREATE TABLE private.teacher_resume_scanner_accounts(
 user_id uuid PRIMARY KEY REFERENCES auth.users(id),
 enabled boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.teacher_resume_scanner_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.teacher_resume_scanner_accounts FROM PUBLIC,anon,authenticated;
CREATE FUNCTION private.teacher_resume_scanner_allowed()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM private.teacher_resume_scanner_accounts a WHERE a.user_id=auth.uid() AND a.enabled);
$$;
REVOKE ALL ON FUNCTION private.teacher_resume_scanner_allowed() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.teacher_resume_scanner_allowed() TO authenticated;
CREATE FUNCTION private.teacher_resume_scanner_object_allowed(p_name text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT private.teacher_resume_scanner_allowed() AND EXISTS(SELECT 1 FROM public.teacher_resume_documents d WHERE d.storage_path=p_name AND d.upload_state='uploaded' AND d.scan_status='pending');
$$;
REVOKE ALL ON FUNCTION private.teacher_resume_scanner_object_allowed(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.teacher_resume_scanner_object_allowed(text) TO authenticated;
CREATE POLICY teacher_resume_scanner_pending_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='teacher-resumes-private' AND private.teacher_resume_scanner_object_allowed(name));
CREATE FUNCTION public.teacher_resume_scanner_queue()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 IF NOT private.teacher_resume_scanner_allowed() THEN RAISE EXCEPTION 'Scanner account required' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'path',storage_path,'size',size_bytes,'mime',content_type)),'[]'::jsonb) INTO result
 FROM (SELECT id,storage_path,size_bytes,content_type FROM public.teacher_resume_documents WHERE upload_state='uploaded' AND scan_status='pending' ORDER BY uploaded_at,id LIMIT 10) q;
 RETURN result;
END $$;
CREATE FUNCTION public.teacher_resume_scanner_attest(p_id uuid,p_result text,p_sha256 text,p_engine text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT private.teacher_resume_scanner_allowed() THEN RAISE EXCEPTION 'Scanner account required' USING ERRCODE='42501'; END IF;
 IF p_result IS NULL OR p_result NOT IN ('clean','infected','error') OR p_engine IS NULL OR char_length(btrim(p_engine)) NOT BETWEEN 3 AND 80 OR (p_sha256 IS NOT NULL AND p_sha256 !~ '^[0-9a-f]{64}$') OR (p_result='clean' AND p_sha256 IS NULL) THEN RAISE EXCEPTION 'Invalid scan attestation' USING ERRCODE='22023'; END IF;
 UPDATE public.teacher_resume_documents SET scan_status=p_result,scan_engine=p_engine,scan_sha256=p_sha256,scan_completed_at=now()
 WHERE id=p_id AND upload_state='uploaded' AND scan_status='pending';
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.teacher_resume_scanner_queue(),public.teacher_resume_scanner_attest(uuid,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.teacher_resume_scanner_queue(),public.teacher_resume_scanner_attest(uuid,text,text,text) TO authenticated;
COMMIT;
