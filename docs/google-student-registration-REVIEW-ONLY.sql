-- REVIEW CANDIDATE: do not auto-apply to Production.
-- Google verifies the account, not the school/roll identity.
-- Before release, verify notification visibility, school identity collision handling,
-- parental consent requirements, OAuth redirect allowlist and backup/recovery.
BEGIN;
CREATE FUNCTION public.ksol_register_google_student(
  p_name text, p_class text, p_roll text, p_school text
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT EXISTS (
    SELECT 1 FROM auth.identities i
    JOIN auth.users u ON u.id=i.user_id
    WHERE i.user_id=v_uid AND i.provider='google'
      AND i.identity_data->>'email_verified'='true'
      AND u.email_confirmed_at IS NOT NULL
      AND lower(i.identity_data->>'email')=lower(u.email)
  ) THEN
    RAISE EXCEPTION 'Verified Google account required' USING ERRCODE='42501';
  END IF;
  IF EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id=v_uid AND r.role <> 'student')
     OR EXISTS (SELECT 1 FROM public.teacher_profiles t WHERE t.user_id=v_uid)
  THEN RAISE EXCEPTION 'Use the appropriate staff portal' USING ERRCODE='42501'; END IF;
  IF EXISTS (SELECT 1 FROM public.student_profiles s WHERE s.user_id=v_uid) THEN
    RAISE EXCEPTION 'Student profile already exists; contact support if inactive';
  END IF;
  IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 1 AND 120
    OR p_class IS NULL OR p_class NOT IN ('6','7','8','9','10','11','12')
    OR p_roll IS NULL OR length(btrim(p_roll)) NOT BETWEEN 1 AND 40
    OR p_school IS NULL OR length(btrim(p_school)) NOT BETWEEN 1 AND 160
  THEN RAISE EXCEPTION 'Invalid student profile details' USING ERRCODE='22023'; END IF;
  INSERT INTO public.student_profiles
    (user_id,student_name,class_level,roll_no,school_name,approval_status,account_status,approved_at,approval_note)
  VALUES (v_uid,btrim(p_name),p_class,btrim(p_roll),btrim(p_school),'approved','active',now(),
    'Google account verified; school identity self-reported');
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Registration cannot be completed; contact support' USING ERRCODE='23505';
END;
$$;
REVOKE ALL ON FUNCTION public.ksol_register_google_student(text,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ksol_register_google_student(text,text,text,text) TO authenticated;
COMMIT;
