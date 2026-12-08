-- Controlled pilot access: no ordinary teacher gains upload access until explicitly released.
BEGIN;
CREATE TABLE private.teacher_resume_pilot_accounts(user_id uuid PRIMARY KEY REFERENCES auth.users(id), enabled boolean NOT NULL DEFAULT false, expires_at timestamptz NOT NULL);
ALTER TABLE private.teacher_resume_pilot_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.teacher_resume_pilot_accounts FROM PUBLIC,anon,authenticated;
CREATE FUNCTION private.teacher_resume_upload_permitted()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT auth.uid() IS NOT NULL
 AND NOT private.teacher_resume_scanner_allowed()
 AND (private.teacher_v2_feature_enabled('resume_uploads') OR EXISTS(SELECT 1 FROM private.teacher_resume_pilot_accounts a WHERE a.user_id=auth.uid() AND a.enabled AND a.expires_at>now()));
$$;
REVOKE ALL ON FUNCTION private.teacher_resume_upload_permitted() FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.teacher_v2_resume_finalize(p_document_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_record public.teacher_resume_documents; v_object storage.objects;
BEGIN
 IF auth.uid() IS NULL OR NOT private.teacher_resume_upload_permitted()
    OR NOT private.teacher_v2_feature_enabled('registration') THEN
  RAISE EXCEPTION 'Private teacher resumes disabled' USING ERRCODE='42501';
 END IF;
 SELECT d.* INTO v_record FROM public.teacher_resume_documents d
  JOIN public.teacher_profiles p ON p.user_id=d.teacher_user_id
  WHERE d.id=p_document_id AND d.teacher_user_id=auth.uid()
    AND d.upload_state='reserved'
    AND p.status='pending' AND p.submitted_at IS NULL AND p.archived_at IS NULL
  FOR UPDATE OF d;
 IF NOT FOUND THEN RAISE EXCEPTION 'Unreserved or stale resume' USING ERRCODE='42501'; END IF;
 SELECT * INTO v_object FROM storage.objects o
  WHERE o.bucket_id='teacher-resumes-private' AND o.name=v_record.storage_path
    AND o.owner_id=auth.uid()::text;
 IF NOT FOUND OR v_object.metadata IS NULL
    OR v_object.metadata->>'mimetype' IS DISTINCT FROM v_record.content_type
    OR coalesce(v_object.metadata->>'size','') !~ '^[0-9]{1,10}$'
    OR (v_object.metadata->>'size')::bigint IS DISTINCT FROM v_record.size_bytes THEN
  RAISE EXCEPTION 'Resume object not confirmed' USING ERRCODE='42501';
 END IF;
 UPDATE public.teacher_resume_documents SET upload_state='uploaded',uploaded_at=now()
  WHERE id=p_document_id AND teacher_user_id=auth.uid();
 INSERT INTO public.teacher_audit_events(actor_user_id,teacher_user_id,action,reason,details)
 VALUES(auth.uid(),auth.uid(),'resume.uploaded',
  'Teacher submitted private resume for verification',jsonb_build_object('document_id',p_document_id));
 RETURN true;
END $function$;
CREATE OR REPLACE FUNCTION private.teacher_resume_upload_ready()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT private.teacher_resume_upload_permitted()
 AND EXISTS(SELECT 1 FROM private.teacher_resume_scanner_accounts WHERE enabled)
 AND EXISTS(SELECT 1 FROM private.teacher_resume_scanner_health WHERE singleton AND last_success_at>=now()-interval '6 hours');
$function$;
CREATE OR REPLACE FUNCTION private.teacher_v2_resume_storage_allowed(p_path text, p_write boolean)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT auth.uid() IS NOT NULL
  AND private.teacher_resume_upload_permitted()
  AND EXISTS(
   SELECT 1 FROM public.teacher_resume_documents d
   JOIN public.teacher_profiles p ON p.user_id=d.teacher_user_id
   WHERE d.teacher_user_id=auth.uid() AND d.storage_path=p_path
     AND (NOT p_write OR
       (d.upload_state='reserved' AND p.status='pending' AND p.submitted_at IS NULL AND p.archived_at IS NULL))
     AND (p_write OR d.upload_state='uploaded')
  );
$function$;
COMMIT;