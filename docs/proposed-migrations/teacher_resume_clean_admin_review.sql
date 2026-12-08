-- Add clean-only independent Super Admin review, no automatic approval or upload activation.
BEGIN;
CREATE FUNCTION private.teacher_resume_admin_read_allowed(p_name text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT auth.uid() IS NOT NULL AND coalesce(public.is_super_admin(),false)
 AND EXISTS(SELECT 1 FROM public.teacher_resume_documents d JOIN public.teacher_profiles p ON p.user_id=d.teacher_user_id
 WHERE d.storage_path=p_name AND d.teacher_user_id<>auth.uid() AND d.upload_state='uploaded' AND d.scan_status='clean' AND d.scan_sha256 IS NOT NULL AND p.archived_at IS NULL AND p.submitted_at IS NOT NULL);
$$;
REVOKE ALL ON FUNCTION private.teacher_resume_admin_read_allowed(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.teacher_resume_admin_read_allowed(text) TO authenticated;
CREATE POLICY teacher_resume_clean_superadmin_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='teacher-resumes-private' AND private.teacher_resume_admin_read_allowed(name));
CREATE FUNCTION public.teacher_resume_admin_clean_list(p_teacher_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v jsonb;
BEGIN
 IF auth.uid() IS NULL OR p_teacher_user_id IS NULL OR auth.uid()=p_teacher_user_id OR NOT coalesce(public.is_super_admin(),false) THEN RAISE EXCEPTION 'Independent Super Admin required' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',d.id,'path',d.storage_path,'filename',d.original_filename,'size',d.size_bytes,'sha256',d.scan_sha256,'status',d.verification_status) ORDER BY d.uploaded_at),'[]'::jsonb) INTO v
 FROM public.teacher_resume_documents d JOIN public.teacher_profiles p ON p.user_id=d.teacher_user_id
 WHERE d.teacher_user_id=p_teacher_user_id AND d.upload_state='uploaded' AND d.scan_status='clean' AND d.scan_sha256 IS NOT NULL AND p.archived_at IS NULL AND p.submitted_at IS NOT NULL;
 RETURN v;
END $$;
CREATE FUNCTION public.teacher_resume_admin_review(p_id uuid,p_sha256 text,p_decision text,p_reason text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_uid uuid:=auth.uid(); v_teacher uuid;
BEGIN
 IF v_uid IS NULL OR NOT coalesce(public.is_super_admin(),false) THEN RAISE EXCEPTION 'Independent Super Admin required' USING ERRCODE='42501'; END IF;
 IF p_sha256 IS NULL OR p_sha256 !~ '^[0-9a-f]{64}$' OR p_decision IS NULL OR p_decision NOT IN ('verified','rejected') OR p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 12 AND 1000 THEN RAISE EXCEPTION 'Invalid review evidence' USING ERRCODE='22023'; END IF;
 SELECT teacher_user_id INTO v_teacher FROM public.teacher_resume_documents WHERE id=p_id;
 IF v_teacher IS NULL OR v_teacher=v_uid THEN RAISE EXCEPTION 'Independent Super Admin required' USING ERRCODE='42501'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_teacher::text,0));
 UPDATE public.teacher_resume_documents d SET verification_status=p_decision
 WHERE d.id=p_id AND d.teacher_user_id=v_teacher AND d.upload_state='uploaded' AND d.scan_status='clean' AND d.scan_sha256=p_sha256 AND d.verification_status='pending'
 AND EXISTS(SELECT 1 FROM public.teacher_profiles p WHERE p.user_id=v_teacher AND p.archived_at IS NULL AND p.submitted_at IS NOT NULL);
 IF NOT FOUND THEN RAISE EXCEPTION 'Clean review evidence changed or is unavailable' USING ERRCODE='40001'; END IF;
 INSERT INTO public.teacher_audit_events(actor_user_id,teacher_user_id,action,reason,details)
 VALUES(v_uid,v_teacher,'resume.'||p_decision,btrim(p_reason),jsonb_build_object('document_id',p_id,'sha256',p_sha256));
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.teacher_resume_admin_clean_list(uuid),public.teacher_resume_admin_review(uuid,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.teacher_resume_admin_clean_list(uuid),public.teacher_resume_admin_review(uuid,text,text,text) TO authenticated;
COMMIT;
