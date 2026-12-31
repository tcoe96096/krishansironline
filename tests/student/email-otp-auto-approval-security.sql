\set ON_ERROR_STOP on
-- Disposable PostgreSQL integration & security test suite for KSOL Email OTP Instant Auto Approval.
-- Synthetic identities ONLY. Never run against Production.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Minimal Supabase-compatible harness (auth, roles, core tables, triggers)
-- ---------------------------------------------------------------------------
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;

CREATE SCHEMA auth;
CREATE SCHEMA private;
CREATE SCHEMA ksol_mail;

CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT COALESCE(NULLIF(current_setting('request.jwt.claims', true), ''), '{}')::jsonb;
$$;

GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
GRANT USAGE ON SCHEMA private, ksol_mail TO service_role;

CREATE TABLE auth.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE,
  email_confirmed_at timestamptz,
  deleted_at timestamptz,
  banned_until timestamptz,
  raw_app_meta_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  raw_user_meta_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.user_roles (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('admin', 'super_admin', 'student')),
  PRIMARY KEY (user_id, role)
);

CREATE FUNCTION public.is_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND lower(role) IN ('admin', 'super_admin')
  );
$$;
REVOKE ALL ON FUNCTION public.is_admin() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

CREATE TABLE public.student_profiles (
  user_id uuid PRIMARY KEY,
  student_name text NOT NULL,
  learner_type text NOT NULL DEFAULT 'school',
  class_level text NOT NULL CHECK (class_level IN ('6','7','8','9','10','11','12')),
  roll_no text NOT NULL,
  school_name text NOT NULL,
  country text DEFAULT 'India',
  state text,
  district text,
  area_type text,
  locality_name text,
  pin_code text,
  approval_status text NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending','approved','rejected')),
  account_status text NOT NULL DEFAULT 'active' CHECK (account_status IN ('active','suspended','deleted')),
  approved_at timestamptz,
  approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approval_note text,
  suspended_at timestamptz,
  suspended_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  suspension_reason text,
  deleted_at timestamptz,
  deleted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  deletion_reason text,
  purge_after timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (class_level, roll_no, school_name)
);

ALTER TABLE public.student_profiles ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_profiles TO authenticated;
GRANT ALL ON public.student_profiles TO service_role;

CREATE POLICY "student reads own profile"
  ON public.student_profiles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY "admins manage profiles"
  ON public.student_profiles FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE TABLE public.test_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'submitted'
);

CREATE TABLE public.student_admin_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  student_name text,
  actor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  action text NOT NULL CHECK (action IN (
    'approve','reject','suspend','activate','soft_delete','restore',
    'profile_update','diagnostic_repair'
  )),
  reason text,
  before_state jsonb NOT NULL DEFAULT '{}'::jsonb,
  after_state jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.student_admin_audit ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON public.student_admin_audit TO authenticated;
GRANT ALL ON public.student_admin_audit TO service_role;
CREATE POLICY "Admins read student admin audit"
  ON public.student_admin_audit FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY "Admins insert student admin audit"
  ON public.student_admin_audit FOR INSERT TO authenticated WITH CHECK (public.is_admin() AND actor_id = auth.uid());

CREATE TABLE private.ksol_registration_contacts (
  student_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  mobile text NOT NULL,
  contact_kind text NOT NULL
);

CREATE TABLE private.test_category_config (
  category text PRIMARY KEY,
  enabled boolean NOT NULL
);
INSERT INTO private.test_category_config(category, enabled) VALUES
  ('school', true), ('competitive', true), ('higher', false), ('general', false);

CREATE FUNCTION private.ksol_registration_categories()
RETURNS TABLE(category text, enabled boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT c.category, c.enabled FROM private.test_category_config c;
$$;
REVOKE ALL ON FUNCTION private.ksol_registration_categories() FROM public, anon, authenticated;

CREATE FUNCTION public.student_account_is_eligible(p_student_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.student_profiles sp
    WHERE sp.user_id = p_student_id
      AND sp.approval_status = 'approved'
      AND sp.account_status = 'active'
      AND sp.deleted_at IS NULL
  );
$$;
GRANT EXECUTE ON FUNCTION public.student_account_is_eligible(uuid) TO authenticated, service_role;

-- Install base ksol_mail tables matching 20261213165500 + 20261213134305.
CREATE TABLE ksol_mail.settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  signup boolean NOT NULL DEFAULT true,
  recovery boolean NOT NULL DEFAULT true,
  max_sends int NOT NULL DEFAULT 5 CHECK (max_sends BETWEEN 1 AND 5),
  minutes int NOT NULL DEFAULT 10 CHECK (minutes BETWEEN 1 AND 10),
  cooldown int NOT NULL DEFAULT 60 CHECK (cooldown BETWEEN 60 AND 300),
  cap int NOT NULL DEFAULT 280 CHECK (cap BETWEEN 1 AND 300)
);
INSERT INTO ksol_mail.settings DEFAULT VALUES;

CREATE TABLE ksol_mail.events (
  seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  address text NOT NULL,
  purpose text NOT NULL,
  subject uuid,
  sent timestamptz NOT NULL DEFAULT now(),
  expires timestamptz NOT NULL,
  proof text,
  tries int NOT NULL DEFAULT 0,
  state text NOT NULL DEFAULT 'reserved'
);
ALTER TABLE ksol_mail.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE ksol_mail.events ENABLE ROW LEVEL SECURITY;

-- Install base handle_new_student_profile trigger matching 20261213131302.
CREATE FUNCTION public.handle_new_student_profile()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_class text; v_name text; v_roll text; v_school text;
BEGIN
  IF COALESCE(NEW.raw_user_meta_data ->> 'account_type', '') <> 'student' THEN
    RETURN NEW;
  END IF;
  v_class := btrim(COALESCE(NEW.raw_user_meta_data ->> 'student_class', ''));
  v_name := btrim(COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''));
  v_roll := btrim(COALESCE(NEW.raw_user_meta_data ->> 'roll_no', ''));
  v_school := btrim(COALESCE(NEW.raw_user_meta_data ->> 'school_name', ''));
  IF v_class NOT IN ('6','7','8','9','10','11','12') OR v_name = '' OR v_roll = '' OR v_school = '' THEN
    RAISE EXCEPTION 'Student registration details are incomplete or invalid';
  END IF;
  INSERT INTO public.student_profiles
    (user_id, student_name, class_level, roll_no, school_name, country, state, district, area_type, locality_name, pin_code)
  VALUES (
    NEW.id, left(v_name, 200), v_class, left(v_roll, 200), left(v_school, 200),
    COALESCE(NULLIF(left(btrim(NEW.raw_user_meta_data->>'country'), 80), ''), 'India'),
    NULLIF(left(btrim(NEW.raw_user_meta_data->>'state'), 80), ''),
    NULLIF(left(btrim(NEW.raw_user_meta_data->>'district'), 80), ''),
    NULLIF(btrim(NEW.raw_user_meta_data->>'area_type'), ''),
    NULLIF(left(btrim(NEW.raw_user_meta_data->>'locality_name'), 160), ''),
    NULLIF(btrim(NEW.raw_user_meta_data->>'pin_code'), '')
  );
  RETURN NEW;
END;
$$;
CREATE TRIGGER on_auth_user_created_student_profile
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_student_profile();

-- Install base trigger placeholder before migration replaces it.
CREATE FUNCTION public.audit_student_profile_admin_change()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN RETURN NEW; END; $$;
CREATE TRIGGER student_profile_admin_audit
  AFTER UPDATE ON public.student_profiles
  FOR EACH ROW EXECUTE FUNCTION public.audit_student_profile_admin_change();

-- ---------------------------------------------------------------------------
-- 2. Apply our migration under test
-- ---------------------------------------------------------------------------
\i supabase/migrations/20261231180000_ksol_email_otp_instant_auto_approval.sql

-- Helper to assert SQL exceptions cleanly.
CREATE FUNCTION public._assert(p_ok boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF NOT COALESCE(p_ok, false) THEN
    RAISE EXCEPTION 'ASSERTION FAILED: %', p_msg;
  END IF;
END;
$$;

-- Seed synthetic admin account.
INSERT INTO auth.users(id, email, email_confirmed_at)
VALUES ('00000000-0000-0000-0000-0000000000aa', 'admin@example.test', now());
INSERT INTO public.user_roles(user_id, role)
VALUES ('00000000-0000-0000-0000-0000000000aa', 'admin');

-- ---------------------------------------------------------------------------
-- 3. Test 1: Policy defaults to OFF
-- ---------------------------------------------------------------------------
SELECT public._assert(
  (SELECT NOT email_otp_auto_approval FROM ksol_mail.settings WHERE id = true),
  'Default policy must be OFF'
);
SELECT public._assert(
  (public.ksol_mail_gate('status', '', '', '')->>'email_otp_auto_approval')::boolean = false,
  'ksol_mail_gate status must report email_otp_auto_approval=false by default'
);

-- ---------------------------------------------------------------------------
-- 4. Test 2: Valid OTP with auto-approval OFF stays PENDING
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_ticket bigint;
  v_check jsonb;
  v_res jsonb;
  v_uid uuid := '00000000-0000-0000-0000-000000000001';
BEGIN
  v_ticket := (public.ksol_mail_gate('send', 'off.student@example.test', 'signup', 'digest_off_1')->>'ticket')::bigint;
  PERFORM public._assert(v_ticket IS NOT NULL, 'send should return ticket');
  PERFORM public.ksol_mail_gate('accepted', 'off.student@example.test', 'signup', 'digest_off_1', v_ticket);
  v_check := public.ksol_mail_gate('check', 'off.student@example.test', 'signup', 'digest_off_1');
  PERFORM public._assert((v_check->>'ok')::boolean = true, 'valid OTP check must succeed');

  INSERT INTO auth.users(id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
  VALUES (
    v_uid, 'off.student@example.test', now(),
    '{"ksol_signup_source":"email_otp_v1"}'::jsonb,
    '{"account_type":"student","full_name":"Student Off","student_class":"10","roll_no":"101","school_name":"GHS Test","mobile_number":"+919876543210","guardian_authorized":"true","state":"Haryana","district":"Hisar","area_type":"city","locality_name":"Hisar"}'::jsonb
  );

  v_res := public.ksol_finalize_verified_email_student_v2(v_uid, 'off.student@example.test', '+919876543210', true, (v_check->>'event_seq')::bigint);
  PERFORM public._assert((v_res->>'ok')::boolean = true, 'finalize OFF should succeed');
  PERFORM public._assert((v_res->>'approved')::boolean = false, 'finalize OFF must NOT approve');
  PERFORM public._assert(v_res->>'approval_status' = 'pending', 'finalize OFF status must be pending');
  PERFORM public._assert(NOT public.student_account_is_eligible(v_uid), 'pending student must NOT be eligible for dashboard');
  PERFORM public._assert(
    NOT EXISTS (SELECT 1 FROM public.student_admin_audit WHERE student_id = v_uid),
    'pending signup must NOT create auto_approve audit row'
  );
  -- Replay check on same consumed event must fail!
  BEGIN
    PERFORM public.ksol_finalize_verified_email_student_v2(v_uid, 'off.student@example.test', '+919876543210', true, (v_check->>'event_seq')::bigint);
    RAISE EXCEPTION 'Replayed finalize should have failed';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL;
  END;
END $$;

-- ---------------------------------------------------------------------------
-- 5. Test 3: Unauthorized policy modification & direct self-approval attempts
-- ---------------------------------------------------------------------------
BEGIN;
SET LOCAL ROLE anon;
DO $$
BEGIN
  BEGIN
    PERFORM public.ksol_email_auto_approval_control(true, 'evil');
    RAISE EXCEPTION 'anon must not execute policy RPC';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.ksol_finalize_verified_email_student_v2('00000000-0000-0000-0000-000000000001', 'off.student@example.test', '+919876543210', true, NULL);
    RAISE EXCEPTION 'anon must not execute finalize RPC';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.ksol_mail_gate('check', 'x@example.test', 'signup', 'd');
    RAISE EXCEPTION 'anon must not execute mail gate';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
COMMIT;

BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
DO $$
DECLARE v_rows int;
BEGIN
  BEGIN
    PERFORM public.ksol_email_auto_approval_control(true, 'student tries');
    RAISE EXCEPTION 'student must not toggle policy';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL;
  END;
  BEGIN
    PERFORM public.ksol_mail_control(NULL);
    RAISE EXCEPTION 'student must not read mail control';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL;
  END;
  BEGIN
    UPDATE ksol_mail.settings SET email_otp_auto_approval = true;
    RAISE EXCEPTION 'student must not update settings table';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.ksol_finalize_verified_email_student_v2('00000000-0000-0000-0000-000000000001', 'off.student@example.test', '+919876543210', true, NULL);
    RAISE EXCEPTION 'student must not call finalize RPC';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.ksol_cleanup_failed_email_signup('00000000-0000-0000-0000-000000000001');
    RAISE EXCEPTION 'student must not call cleanup RPC';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  -- Direct API self-approval via UPDATE student_profiles must touch 0 rows under RLS.
  UPDATE public.student_profiles SET approval_status = 'approved', approved_at = now()
  WHERE user_id = '00000000-0000-0000-0000-000000000001';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  PERFORM public._assert(v_rows = 0, 'student self-approval UPDATE must affect 0 rows');
END $$;
COMMIT;

-- ---------------------------------------------------------------------------
-- 6. Test 4: Admin enables auto-approval -> audited in ksol_mail.policy_audit
-- ---------------------------------------------------------------------------
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000aa', true);
DO $$
DECLARE v_ctrl jsonb;
BEGIN
  v_ctrl := public.ksol_email_auto_approval_control(true, 'Verified QA rollout');
  PERFORM public._assert((v_ctrl->>'enabled')::boolean = true, 'admin should enable policy');
  PERFORM public._assert(jsonb_array_length(v_ctrl->'recent_changes') = 1, 'policy change audit must record 1 entry');
  PERFORM public._assert((v_ctrl->'recent_changes'->0->>'previous_value')::boolean = false, 'previous_value should be false');
  PERFORM public._assert((v_ctrl->'recent_changes'->0->>'new_value')::boolean = true, 'new_value should be true');
  PERFORM public._assert(v_ctrl->'recent_changes'->0->>'reason' = 'Verified QA rollout', 'reason should persist');

  -- Admin must NOT be able to forge a system auto_approve audit row directly.
  BEGIN
    INSERT INTO public.student_admin_audit(student_id, student_name, actor_id, actor_type, action, reason)
    VALUES ('00000000-0000-0000-0000-000000000001', 'Student Off', NULL, 'system', 'auto_approve', 'forged');
    RAISE EXCEPTION 'admin must not forge system audit entry';
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN NULL;
  END;

  -- ksol_mail_control must NOT mutate email_otp_auto_approval.
  PERFORM public.ksol_mail_control('{"signup":true,"recovery":true,"max_sends":5,"minutes":10,"cooldown":60,"cap":280,"email_otp_auto_approval":false}'::jsonb);
  PERFORM public._assert(
    (public.ksol_email_auto_approval_control(NULL, NULL)->>'enabled')::boolean = true,
    'ksol_mail_control must not bypass audited auto-approval toggle'
  );
END $$;
COMMIT;

-- ---------------------------------------------------------------------------
-- 7. Test 5: Valid OTP with auto-approval ON approves + creates system audit
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_ticket bigint;
  v_check jsonb;
  v_res jsonb;
  v_uid uuid := '00000000-0000-0000-0000-000000000002';
  v_audit public.student_admin_audit%rowtype;
BEGIN
  v_ticket := (public.ksol_mail_gate('send', 'on.student@example.test', 'signup', 'digest_on_1')->>'ticket')::bigint;
  PERFORM public.ksol_mail_gate('accepted', 'on.student@example.test', 'signup', 'digest_on_1', v_ticket);
  v_check := public.ksol_mail_gate('check', 'on.student@example.test', 'signup', 'digest_on_1');
  PERFORM public._assert((v_check->>'ok')::boolean = true, 'valid OTP check ON must succeed');

  -- Replay OTP immediately at ksol_mail_gate must fail.
  PERFORM public._assert(
    (public.ksol_mail_gate('check', 'on.student@example.test', 'signup', 'digest_on_1')->>'ok') IS NULL,
    'reused OTP must fail at mail gate'
  );

  INSERT INTO auth.users(id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
  VALUES (
    v_uid, 'on.student@example.test', now(),
    '{"ksol_signup_source":"email_otp_v1"}'::jsonb,
    '{"account_type":"student","full_name":"Student On","student_class":"10","roll_no":"102","school_name":"GHS Test","mobile_number":"+919876543211","guardian_authorized":"true","state":"Haryana","district":"Hisar","area_type":"city","locality_name":"Hisar"}'::jsonb
  );

  v_res := public.ksol_finalize_verified_email_student_v2(v_uid, 'on.student@example.test', '+919876543211', true, (v_check->>'event_seq')::bigint);
  PERFORM public._assert((v_res->>'approved')::boolean = true, 'finalize ON must approve');
  PERFORM public._assert(v_res->>'approval_status' = 'approved', 'status must be approved');
  PERFORM public._assert((v_res->>'audit_recorded')::boolean = true, 'audit_recorded must be true');
  PERFORM public._assert(public.student_account_is_eligible(v_uid), 'auto-approved student must be eligible for dashboard');

  SELECT * INTO v_audit FROM public.student_admin_audit WHERE student_id = v_uid;
  PERFORM public._assert(FOUND, 'auto_approve audit row must exist');
  PERFORM public._assert(v_audit.actor_type = 'system', 'actor_type must be system');
  PERFORM public._assert(v_audit.actor_id IS NULL, 'system actor_id must be NULL');
  PERFORM public._assert(v_audit.action = 'auto_approve', 'action must be auto_approve');
  PERFORM public._assert(v_audit.approval_method = 'email_otp', 'approval_method must be email_otp');
  PERFORM public._assert(v_audit.before_state->>'approval_status' = 'pending', 'before_state must be pending');
  PERFORM public._assert(v_audit.after_state->>'approval_status' = 'approved', 'after_state must be approved');
  PERFORM public._assert(NOT (v_audit.after_state ? 'locality_name'), 'audit snapshot must exclude geographic fields');

  -- Duplicate email registration must be blocked at mail gate.
  PERFORM public._assert(
    (public.ksol_mail_gate('send', 'on.student@example.test', 'signup', 'dup_digest')->>'ticket') IS NULL,
    'duplicate email send must not issue ticket'
  );
END $$;

-- ---------------------------------------------------------------------------
-- 8. Test 6: Invalid OTP lockout (3 tries) & Expired OTP rejection
-- ---------------------------------------------------------------------------
DO $$
DECLARE v_ticket bigint;
BEGIN
  v_ticket := (public.ksol_mail_gate('send', 'lockout@example.test', 'signup', 'real_digest')->>'ticket')::bigint;
  PERFORM public.ksol_mail_gate('accepted', 'lockout@example.test', 'signup', 'real_digest', v_ticket);
  PERFORM public.ksol_mail_gate('check', 'lockout@example.test', 'signup', 'wrong_1');
  PERFORM public.ksol_mail_gate('check', 'lockout@example.test', 'signup', 'wrong_2');
  PERFORM public.ksol_mail_gate('check', 'lockout@example.test', 'signup', 'wrong_3');
  PERFORM public._assert(
    (public.ksol_mail_gate('check', 'lockout@example.test', 'signup', 'real_digest')->>'ok') IS NULL,
    'OTP must be locked out after 3 failed attempts'
  );

  -- Expired OTP
  v_ticket := (public.ksol_mail_gate('send', 'expired@example.test', 'signup', 'exp_digest')->>'ticket')::bigint;
  PERFORM public.ksol_mail_gate('accepted', 'expired@example.test', 'signup', 'exp_digest', v_ticket);
  UPDATE ksol_mail.events SET expires = now() - interval '1 second' WHERE seq = v_ticket;
  PERFORM public._assert(
    (public.ksol_mail_gate('check', 'expired@example.test', 'signup', 'exp_digest')->>'ok') IS NULL,
    'expired OTP must be rejected'
  );
END $$;

-- ---------------------------------------------------------------------------
-- 9. Test 7: Closed learner category & orphan cleanup
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_ticket bigint;
  v_check jsonb;
  v_uid uuid := '00000000-0000-0000-0000-000000000003';
BEGIN
  v_ticket := (public.ksol_mail_gate('send', 'closed@example.test', 'signup', 'closed_digest')->>'ticket')::bigint;
  PERFORM public.ksol_mail_gate('accepted', 'closed@example.test', 'signup', 'closed_digest', v_ticket);
  v_check := public.ksol_mail_gate('check', 'closed@example.test', 'signup', 'closed_digest');

  INSERT INTO auth.users(id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
  VALUES (
    v_uid, 'closed@example.test', now(),
    '{"ksol_signup_source":"email_otp_v1"}'::jsonb,
    '{"account_type":"student","full_name":"Closed Cat","student_class":"10","roll_no":"103","school_name":"GHS Test","mobile_number":"+919876543212","guardian_authorized":"true","state":"Haryana","district":"Hisar","area_type":"city","locality_name":"Hisar"}'::jsonb
  );

  UPDATE private.test_category_config SET enabled = false WHERE category = 'school';
  BEGIN
    PERFORM public.ksol_finalize_verified_email_student_v2(v_uid, 'closed@example.test', '+919876543212', true, (v_check->>'event_seq')::bigint);
    RAISE EXCEPTION 'closed category must fail';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL;
  END;
  UPDATE private.test_category_config SET enabled = true WHERE category = 'school';

  -- Cleanup removes only the untouched unapproved orphan profile.
  PERFORM public._assert(public.ksol_cleanup_failed_email_signup(v_uid) = true, 'cleanup must remove orphan pending email_otp_v1 profile');
  PERFORM public._assert(NOT EXISTS (SELECT 1 FROM public.student_profiles WHERE user_id = v_uid), 'orphan profile must be deleted');
  -- Cleanup MUST refuse approved student!
  PERFORM public._assert(public.ksol_cleanup_failed_email_signup('00000000-0000-0000-0000-000000000002') = false, 'cleanup must refuse approved student');
END $$;

-- ---------------------------------------------------------------------------
-- 10. Test 8: Rejected, suspended, deleted, forged metadata & recovery regression
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_uid_rej uuid := '00000000-0000-0000-0000-000000000010';
  v_uid_sus uuid := '00000000-0000-0000-0000-000000000011';
  v_uid_del uuid := '00000000-0000-0000-0000-000000000012';
  v_uid_spoof uuid := '00000000-0000-0000-0000-000000000013';
  v_ticket bigint;
  v_check jsonb;
BEGIN
  -- Client-supplied approval_status in user_metadata must NOT approve.
  INSERT INTO auth.users(id, email, email_confirmed_at, raw_user_meta_data)
  VALUES (
    v_uid_spoof, 'spoof@example.test', now(),
    '{"account_type":"student","approval_status":"approved","ksol_signup_source":"email_otp_v1","full_name":"Spoof","student_class":"9","roll_no":"901","school_name":"GHS Spoof","mobile_number":"+919876543299","guardian_authorized":"true","state":"Haryana","district":"Hisar"}'::jsonb
  );
  PERFORM public._assert(
    (SELECT approval_status FROM public.student_profiles WHERE user_id = v_uid_spoof) = 'pending',
    'client-supplied metadata must never auto-approve'
  );

  -- Rejected/suspended/deleted must never be auto-approved.
  INSERT INTO auth.users(id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) VALUES
    (v_uid_rej, 'rej@example.test', now(), '{"ksol_signup_source":"email_otp_v1"}', '{"account_type":"student","full_name":"Rej","student_class":"8","roll_no":"801","school_name":"GHS R","mobile_number":"+919876543221","guardian_authorized":"true","state":"Haryana","district":"Hisar"}'),
    (v_uid_sus, 'sus@example.test', now(), '{"ksol_signup_source":"email_otp_v1"}', '{"account_type":"student","full_name":"Sus","student_class":"8","roll_no":"802","school_name":"GHS R","mobile_number":"+919876543222","guardian_authorized":"true","state":"Haryana","district":"Hisar"}'),
    (v_uid_del, 'del@example.test', now(), '{"ksol_signup_source":"email_otp_v1"}', '{"account_type":"student","full_name":"Del","student_class":"8","roll_no":"803","school_name":"GHS R","mobile_number":"+919876543223","guardian_authorized":"true","state":"Haryana","district":"Hisar"}');
  UPDATE public.student_profiles SET approval_status = 'rejected' WHERE user_id = v_uid_rej;
  UPDATE public.student_profiles SET account_status = 'suspended' WHERE user_id = v_uid_sus;
  UPDATE public.student_profiles SET account_status = 'deleted', deleted_at = now() WHERE user_id = v_uid_del;

  BEGIN PERFORM public.ksol_finalize_verified_email_student_v2(v_uid_rej, 'rej@example.test', '+919876543221', true, NULL); RAISE EXCEPTION 'rej allowed'; EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
  BEGIN PERFORM public.ksol_finalize_verified_email_student_v2(v_uid_sus, 'sus@example.test', '+919876543222', true, NULL); RAISE EXCEPTION 'sus allowed'; EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
  BEGIN PERFORM public.ksol_finalize_verified_email_student_v2(v_uid_del, 'del@example.test', '+919876543223', true, NULL); RAISE EXCEPTION 'del allowed'; EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;

  -- Immediate resend to same email is blocked by the 60s cooldown.
  PERFORM public._assert((public.ksol_mail_gate('send', 'on.student@example.test', 'recovery', 'rec_digest_cool')->>'ticket') IS NULL, 'cooldown must block immediate resend');
  UPDATE ksol_mail.events SET sent = now() - interval '61 seconds'
  WHERE address = encode(sha256(convert_to('on.student@example.test', 'UTF8')), 'hex');

  -- Recovery works ONLY for active approved student after cooldown.
  v_ticket := (public.ksol_mail_gate('send', 'on.student@example.test', 'recovery', 'rec_digest_1')->>'ticket')::bigint;
  PERFORM public._assert(v_ticket IS NOT NULL, 'recovery send must work for active approved student');
  PERFORM public.ksol_mail_gate('accepted', 'on.student@example.test', 'recovery', 'rec_digest_1', v_ticket);
  v_check := public.ksol_mail_gate('check', 'on.student@example.test', 'recovery', 'rec_digest_1');
  PERFORM public._assert((v_check->>'ok')::boolean = true AND (v_check->>'uid')::uuid = '00000000-0000-0000-0000-000000000002', 'recovery check must return uid');

  -- Recovery blocked for pending, rejected, suspended, deleted, and admin accounts.
  PERFORM public._assert((public.ksol_mail_gate('send', 'off.student@example.test', 'recovery', 'r1')->>'ticket') IS NULL, 'recovery blocked for pending');
  PERFORM public._assert((public.ksol_mail_gate('send', 'rej@example.test', 'recovery', 'r2')->>'ticket') IS NULL, 'recovery blocked for rejected');
  PERFORM public._assert((public.ksol_mail_gate('send', 'sus@example.test', 'recovery', 'r3')->>'ticket') IS NULL, 'recovery blocked for suspended');
  PERFORM public._assert((public.ksol_mail_gate('send', 'del@example.test', 'recovery', 'r4')->>'ticket') IS NULL, 'recovery blocked for deleted');
  PERFORM public._assert((public.ksol_mail_gate('send', 'admin@example.test', 'recovery', 'r5')->>'ticket') IS NULL, 'recovery blocked for admin');
END $$;

-- ---------------------------------------------------------------------------
-- 11. Test 9: Manual admin approval still records actor_type='admin' & manual_admin
-- ---------------------------------------------------------------------------
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000aa', true);
UPDATE public.student_profiles
SET approval_status = 'approved', approved_at = now(), approved_by = auth.uid(), approval_note = 'Verified manually'
WHERE user_id = '00000000-0000-0000-0000-000000000001';
COMMIT;

SELECT public._assert(
  EXISTS (
    SELECT 1 FROM public.student_admin_audit
    WHERE student_id = '00000000-0000-0000-0000-000000000001'
      AND actor_type = 'admin'
      AND actor_id = '00000000-0000-0000-0000-0000000000aa'
      AND action = 'approve'
      AND approval_method = 'manual_admin'
  ),
  'manual admin approval audit must still be recorded'
);

-- Leave concurrent-test fixture ready in DB (executed from shell with two parallel psql sessions).
\echo 'ALL_SINGLE_SESSION_SQL_TESTS_PASSED'
