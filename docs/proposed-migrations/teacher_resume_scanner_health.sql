BEGIN;
CREATE TABLE private.teacher_resume_scanner_health(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),last_success_at timestamptz NOT NULL,last_clean integer NOT NULL CHECK(last_clean BETWEEN 0 AND 10),last_infected integer NOT NULL CHECK(last_infected BETWEEN 0 AND 10),last_error integer NOT NULL CHECK(last_error BETWEEN 0 AND 10));
ALTER TABLE private.teacher_resume_scanner_health ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.teacher_resume_scanner_health FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.teacher_resume_scanner_heartbeat(p_clean integer,p_infected integer,p_error integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT private.teacher_resume_scanner_allowed() THEN RAISE EXCEPTION 'Scanner account required' USING ERRCODE='42501'; END IF;
 IF p_clean IS NULL OR p_infected IS NULL OR p_error IS NULL OR p_clean NOT BETWEEN 0 AND 10 OR p_infected NOT BETWEEN 0 AND 10 OR p_error NOT BETWEEN 0 AND 10 OR p_clean+p_infected+p_error>10 THEN RAISE EXCEPTION 'Invalid scanner batch' USING ERRCODE='22023'; END IF;
 INSERT INTO private.teacher_resume_scanner_health(singleton,last_success_at,last_clean,last_infected,last_error) VALUES(true,now(),p_clean,p_infected,p_error)
 ON CONFLICT(singleton) DO UPDATE SET last_success_at=excluded.last_success_at,last_clean=excluded.last_clean,last_infected=excluded.last_infected,last_error=excluded.last_error;
 RETURN true;
END $$;
CREATE FUNCTION public.teacher_resume_admin_scanner_status()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.is_super_admin(),false) THEN RAISE EXCEPTION 'Super Admin required' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('uploads_enabled',private.teacher_v2_feature_enabled('resume_uploads'),'scanner_authorized',EXISTS(SELECT 1 FROM private.teacher_resume_scanner_accounts WHERE enabled),'last_success_at',(SELECT last_success_at FROM private.teacher_resume_scanner_health WHERE singleton),'pending',(SELECT count(*) FROM public.teacher_resume_documents WHERE upload_state='uploaded' AND scan_status='pending'),'clean',(SELECT count(*) FROM public.teacher_resume_documents WHERE upload_state='uploaded' AND scan_status='clean'),'flagged',(SELECT count(*) FROM public.teacher_resume_documents WHERE upload_state='uploaded' AND scan_status='infected'),'errors',(SELECT count(*) FROM public.teacher_resume_documents WHERE upload_state='uploaded' AND scan_status='error'));
END $$;
REVOKE ALL ON FUNCTION public.teacher_resume_scanner_heartbeat(integer,integer,integer),public.teacher_resume_admin_scanner_status() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.teacher_resume_scanner_heartbeat(integer,integer,integer),public.teacher_resume_admin_scanner_status() TO authenticated;
COMMIT;