-- Reversible application deletion, never delete teacher or student data.
ALTER TABLE public.teacher_profiles ADD COLUMN archived_at timestamptz;
ALTER TABLE public.teacher_profiles ADD CONSTRAINT teacher_archive_status_check CHECK (archived_at IS NULL OR status IN ('rejected','suspended'));
CREATE FUNCTION private.teacher_guard_archived_profile() RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN
 IF OLD.archived_at IS NOT NULL AND NEW.archived_at IS NOT NULL THEN
  RAISE EXCEPTION 'Archived teacher application must be restored first' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.teacher_guard_archived_profile() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER teacher_guard_archived_profile BEFORE UPDATE ON public.teacher_profiles FOR EACH ROW EXECUTE FUNCTION private.teacher_guard_archived_profile();
CREATE FUNCTION public.teacher_v2_archive_application(p_user_id uuid,p_revision integer,p_archive boolean,p_reason text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE actor uuid:=auth.uid(); v public.teacher_profiles;
BEGIN
 IF actor IS NULL OR NOT coalesce(public.is_super_admin(),false) OR actor=p_user_id THEN RAISE EXCEPTION 'Independent Super Admin required' USING ERRCODE='42501'; END IF;
 IF p_archive IS NULL OR p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 12 AND 1000 THEN RAISE EXCEPTION 'Valid decision reason required' USING ERRCODE='22023'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,0));
 SELECT * INTO v FROM public.teacher_profiles WHERE user_id=p_user_id FOR UPDATE;
 IF NOT FOUND OR v.revision IS DISTINCT FROM p_revision OR (v.archived_at IS NOT NULL)=p_archive THEN RAISE EXCEPTION 'Application changed; refresh before saving' USING ERRCODE='40001'; END IF;
 IF p_archive THEN
  IF v.status='approved' THEN PERFORM public.teacher_v2_suspend(p_user_id,p_reason); END IF;
  UPDATE public.teacher_assignments SET status='revoked',revoked_by=actor,revoked_at=now() WHERE teacher_user_id=p_user_id AND status='active';
  IF to_regclass('public.result_staff_grants') IS NOT NULL THEN UPDATE public.result_staff_grants SET is_active=false WHERE user_id=p_user_id AND is_active; END IF;
  UPDATE public.teacher_profiles SET archived_at=now(),status=CASE WHEN status='suspended' THEN 'suspended' ELSE 'rejected' END,submitted_at=NULL,decision_reason=btrim(p_reason),reviewed_at=now(),revision=revision+1,updated_at=now() WHERE user_id=p_user_id;
 ELSE
  UPDATE public.teacher_profiles SET archived_at=NULL,decision_reason=btrim(p_reason),reviewed_at=now(),revision=revision+1,updated_at=now() WHERE user_id=p_user_id;
 END IF;
 INSERT INTO public.teacher_audit_events(actor_user_id,teacher_user_id,action,reason,details) VALUES(actor,p_user_id,CASE WHEN p_archive THEN 'application.archived' ELSE 'application.unarchived' END,btrim(p_reason),jsonb_build_object('previous_revision',p_revision));
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.teacher_v2_archive_application(uuid,integer,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.teacher_v2_archive_application(uuid,integer,boolean,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.teacher_v2_directory_filtered(p_offset integer DEFAULT 0, p_search text DEFAULT ''::text, p_status text DEFAULT 'pending'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.is_super_admin(),false) THEN
  RAISE EXCEPTION 'Super Admin required' USING ERRCODE='42501';
 END IF;
 IF p_offset IS NULL OR p_offset<0 OR p_offset>100000
    OR p_search IS NULL OR char_length(p_search)>160
    OR p_status IS NULL OR p_status NOT IN ('all','pending','draft','approved','rejected','suspended','archived') THEN
  RAISE EXCEPTION 'Invalid teacher directory filter' USING ERRCODE='22023';
 END IF;
 RETURN coalesce((
  SELECT jsonb_agg(public.teacher_v2_snapshot(p.user_id) ORDER BY p.created_at,p.user_id)
  FROM (
   SELECT t.user_id,t.created_at
   FROM public.teacher_profiles t
   WHERE (t.display_name ILIKE '%'||p_search||'%' OR t.employee_id ILIKE '%'||p_search||'%')
     AND ((p_status='archived' AND t.archived_at IS NOT NULL) OR (t.archived_at IS NULL AND (
       p_status='all'
       OR (p_status='pending' AND t.status='pending' AND t.submitted_at IS NOT NULL)
       OR (p_status='draft' AND t.status='pending' AND t.submitted_at IS NULL)
       OR (p_status IN ('approved','rejected','suspended') AND t.status=p_status)
     )))
   ORDER BY t.created_at,t.user_id
   LIMIT 25 OFFSET p_offset
  ) p
 ),'[]'::jsonb);
END $function$;
CREATE OR REPLACE FUNCTION public.teacher_v2_queue_summary()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_counts jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.is_super_admin(),false) THEN
   RAISE EXCEPTION 'Super Admin required' USING ERRCODE='42501';
 END IF;
 SELECT jsonb_build_object(
    'total', count(*),
    'pending', count(*) FILTER (WHERE status='pending' AND submitted_at IS NOT NULL),
    'drafts', count(*) FILTER (WHERE status='pending' AND submitted_at IS NULL),
    'approved', count(*) FILTER (WHERE status='approved'),
    'rejected', count(*) FILTER (WHERE status='rejected'),
    'suspended', count(*) FILTER (WHERE status='suspended')
 ) INTO v_counts FROM public.teacher_profiles WHERE archived_at IS NULL;
 RETURN v_counts;
END $function$;
CREATE OR REPLACE FUNCTION public.teacher_v2_snapshot(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v jsonb;
BEGIN
 IF auth.uid() IS NULL OR (auth.uid()<>p_user_id AND NOT coalesce(public.is_super_admin(),false)) THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('user_id',p.user_id,'archived_at',p.archived_at,'employee_id',p.employee_id,'revision',p.revision,'submitted_at',p.submitted_at,'application_reason',p.application_reason,'decision_reason',p.decision_reason,'reviewed_at',p.reviewed_at,'requested_scopes',p.requested_scopes,'display_name',p.display_name,'contact_email',p.contact_email,'phone',p.phone,'experience_years',p.experience_years,'status',p.status,'approved_by',p.approved_by,'approved_at',p.approved_at,'created_at',p.created_at,'updated_at',p.updated_at)||jsonb_build_object('qualifications',coalesce((SELECT jsonb_agg(jsonb_build_object('title',q.title,'institution',q.institution,'year',q.passing_year)) FROM public.teacher_qualifications q WHERE q.teacher_user_id=p.user_id),'[]'::jsonb),
 'assignments',coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id,'teacher_user_id',a.teacher_user_id,'class_level',a.class_level,'subject',a.subject,'work_type',a.work_type,'status',a.status,'assigned_by',a.assigned_by,'assigned_at',a.assigned_at,'revoked_by',a.revoked_by,'revoked_at',a.revoked_at)) FROM public.teacher_assignments a WHERE a.teacher_user_id=p.user_id),'[]'::jsonb),
 'resumes',coalesce((SELECT jsonb_agg(jsonb_build_object('id',d.id,'original_filename',d.original_filename,'verification_status',d.verification_status)) FROM public.teacher_resume_documents d WHERE d.teacher_user_id=p.user_id AND d.upload_state='uploaded'),'[]'::jsonb)) INTO v FROM public.teacher_profiles p WHERE p.user_id=p_user_id;
 RETURN v;
END $function$;
