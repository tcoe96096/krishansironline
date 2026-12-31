-- Rollback plan for 20261231180000_ksol_email_otp_instant_auto_approval.sql
--
-- IMPORTANT:
--   1. FIRST disable the policy via Admin UI or:
--        SELECT public.ksol_email_auto_approval_control(false, 'Rollback');
--   2. Deploy the previous Edge Function version BEFORE dropping _v2 RPC if rolling back code.
--   3. Preserves all existing student_profiles, student_admin_audit rows, and ksol_mail.policy_audit rows
--      (never deletes audit history).
--   4. Review whether any student_admin_audit rows have actor_type='system' before restoring NOT NULL
--      on actor_id.

BEGIN;

-- Safe emergency disable (non-destructive; recommended first step).
UPDATE ksol_mail.settings
SET email_otp_auto_approval = false,
    auto_approval_updated_at = now()
WHERE id = true;

-- Drop new RPCs (only if previous Edge Function version has already been restored).
DROP FUNCTION IF EXISTS public.ksol_cleanup_failed_email_signup(uuid);
DROP FUNCTION IF EXISTS public.ksol_finalize_verified_email_student_v2(uuid, text, text, boolean, bigint);
DROP FUNCTION IF EXISTS public.ksol_email_auto_approval_control(boolean, text);
DROP FUNCTION IF EXISTS private.ksol_is_registration_category_open(text);

-- Restore previous 4-arg ksol_finalize_verified_email_student (non-policy-gated legacy version).
-- NOTE: Only restore if you intentionally want legacy always-approve behavior.
CREATE OR REPLACE FUNCTION public.ksol_finalize_verified_email_student(
  p_student_id uuid,
  p_email text,
  p_mobile text,
  p_guardian_authorized boolean
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE v_profile public.student_profiles%rowtype;
BEGIN
  IF p_student_id IS NULL OR p_email IS NULL OR p_mobile IS NULL
     OR p_mobile !~ '^[+]91[6-9][0-9]{9}$' OR p_guardian_authorized IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Verified email and authorized guardian contact required' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM auth.users u WHERE u.id = p_student_id
      AND lower(u.email) = lower(btrim(p_email)) AND u.email_confirmed_at IS NOT NULL
      AND u.raw_app_meta_data->>'ksol_signup_source' = 'email_otp_v1'
      AND u.raw_user_meta_data->>'mobile_number' = p_mobile
      AND u.raw_user_meta_data->>'guardian_authorized' = 'true'
      AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until < now())
      AND NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = u.id AND lower(r.role) <> 'student')
  ) THEN
    RAISE EXCEPTION 'Verified student account required' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_profile FROM public.student_profiles s WHERE s.user_id = p_student_id FOR UPDATE;
  IF NOT FOUND OR v_profile.learner_type <> 'school' OR v_profile.account_status <> 'active'
     OR v_profile.deleted_at IS NOT NULL OR v_profile.approval_status <> 'pending'
     OR v_profile.state IS NULL OR v_profile.district IS NULL THEN
    RAISE EXCEPTION 'Eligible school profile required' USING ERRCODE = '42501';
  END IF;
  INSERT INTO private.ksol_registration_contacts(student_id, mobile, contact_kind)
  VALUES (p_student_id, p_mobile, 'guardian') ON CONFLICT (student_id) DO NOTHING;
  IF NOT EXISTS (
    SELECT 1 FROM private.ksol_registration_contacts c
    WHERE c.student_id = p_student_id AND c.mobile = p_mobile AND c.contact_kind = 'guardian'
  ) THEN
    RAISE EXCEPTION 'Contact does not match registration' USING ERRCODE = '22023';
  END IF;
  -- Fail closed on rollback: keep student pending rather than bypassing policy.
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.ksol_finalize_verified_email_student(uuid, text, text, boolean) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ksol_finalize_verified_email_student(uuid, text, text, boolean) TO service_role;

COMMIT;

-- Audit columns and tables (ksol_mail.policy_audit, ksol_mail.events.{verified_at,consumed_by,consumed_at},
-- student_admin_audit.{actor_type,approval_method}) are intentionally retained to preserve immutable audit history.
