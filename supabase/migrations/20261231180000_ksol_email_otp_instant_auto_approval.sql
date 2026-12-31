-- KSOL — Email OTP Instant Auto Approval (Policy-Gated, Audited, Default OFF)
--
-- Adds:
--   1. Toggleable singleton policy ksol_mail.settings.email_otp_auto_approval (DEFAULT false)
--   2. Append-only policy change audit table ksol_mail.policy_audit
--   3. Single-use OTP verification/consumption tracking on ksol_mail.events
--   4. System actor support on public.student_admin_audit ('auto_approve', actor_type, approval_method)
--      while strictly preserving actor_id accountability for all admin actions
--   5. Admin-only RPC public.ksol_email_auto_approval_control(boolean, text)
--   6. Updated public.ksol_mail_control(jsonb) & public.ksol_mail_gate(...)
--   7. Policy-gated, OTP-proof-verified, category-checked, audited
--      public.ksol_finalize_verified_email_student_v2(...) (service_role only)
--      and compatible 4-arg public.ksol_finalize_verified_email_student(...)
--   8. Safe failed-signup orphan cleanup RPC public.ksol_cleanup_failed_email_signup(uuid) (service_role only)
--
-- Safe default: email_otp_auto_approval defaults to FALSE (OFF).
-- Existing Google OAuth, mobile registration, password recovery, and
-- existing pending/rejected/suspended/deleted accounts are unaffected.

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Policy columns on ksol_mail.settings (default OFF)
-- ---------------------------------------------------------------------------
ALTER TABLE ksol_mail.settings
  ADD COLUMN IF NOT EXISTS email_otp_auto_approval boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS auto_approval_updated_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS auto_approval_updated_at timestamptz;

ALTER TABLE ksol_mail.settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE ksol_mail.settings FROM public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Single-use OTP verification/consumption tracking on ksol_mail.events
-- ---------------------------------------------------------------------------
ALTER TABLE ksol_mail.events
  ADD COLUMN IF NOT EXISTS verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS consumed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS consumed_at timestamptz;

ALTER TABLE ksol_mail.events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE ksol_mail.events FROM public, anon, authenticated;

CREATE INDEX IF NOT EXISTS ksol_mail_events_verified_signup_idx
  ON ksol_mail.events (address, seq DESC)
  WHERE purpose = 'signup'
    AND state = 'accepted'
    AND proof IS NULL
    AND verified_at IS NOT NULL
    AND consumed_by IS NULL;

-- ---------------------------------------------------------------------------
-- 3. Immutable policy-change audit log
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ksol_mail.policy_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_key text NOT NULL CHECK (policy_key IN ('email_otp_auto_approval')),
  previous_value boolean NOT NULL,
  new_value boolean NOT NULL,
  actor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ksol_mail_policy_audit_created_idx
  ON ksol_mail.policy_audit (created_at DESC);

ALTER TABLE ksol_mail.policy_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE ksol_mail.policy_audit FROM public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Extend public.student_admin_audit for explicit system auto-approvals
--    Admin actions still strictly require actor_id NOT NULL.
--    System auto-approval rows strictly require actor_type='system' AND actor_id IS NULL.
-- ---------------------------------------------------------------------------
ALTER TABLE public.student_admin_audit
  ALTER COLUMN actor_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS actor_type text NOT NULL DEFAULT 'admin',
  ADD COLUMN IF NOT EXISTS approval_method text;

ALTER TABLE public.student_admin_audit
  DROP CONSTRAINT IF EXISTS student_admin_audit_actor_type_check;
ALTER TABLE public.student_admin_audit
  ADD CONSTRAINT student_admin_audit_actor_type_check
  CHECK (actor_type IN ('admin', 'system'));

ALTER TABLE public.student_admin_audit
  DROP CONSTRAINT IF EXISTS student_admin_audit_actor_check;
ALTER TABLE public.student_admin_audit
  ADD CONSTRAINT student_admin_audit_actor_check
  CHECK (
    (actor_type = 'admin' AND actor_id IS NOT NULL)
    OR (actor_type = 'system' AND actor_id IS NULL)
  );

ALTER TABLE public.student_admin_audit
  DROP CONSTRAINT IF EXISTS student_admin_audit_approval_method_check;
ALTER TABLE public.student_admin_audit
  ADD CONSTRAINT student_admin_audit_approval_method_check
  CHECK (
    approval_method IS NULL
    OR approval_method IN ('email_otp', 'manual_admin')
  );

-- Drop any legacy unnamed or named action check constraint and recreate with 'auto_approve'.
DO $$
DECLARE
  v_con record;
BEGIN
  FOR v_con IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'student_admin_audit'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%diagnostic_repair%'
  LOOP
    EXECUTE format('ALTER TABLE public.student_admin_audit DROP CONSTRAINT %I', v_con.conname);
  END LOOP;
END $$;

ALTER TABLE public.student_admin_audit
  ADD CONSTRAINT student_admin_audit_action_check
  CHECK (action IN (
    'approve','auto_approve','reject','suspend','activate','soft_delete','restore',
    'profile_update','diagnostic_repair'
  ));

-- Prevent authenticated users (even admins) from forging system audit entries.
DROP POLICY IF EXISTS "Admins insert student admin audit" ON public.student_admin_audit;
CREATE POLICY "Admins insert student admin audit"
  ON public.student_admin_audit
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin()
    AND actor_type = 'admin'
    AND actor_id = auth.uid()
    AND action <> 'auto_approve'
  );

-- Ensure student_admin_audit stays append-only for browser roles.
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.student_admin_audit FROM public, anon, authenticated;

-- Update admin lifecycle audit trigger (keeps sanitized snapshots — no location/PII fields).
CREATE OR REPLACE FUNCTION public.audit_student_profile_admin_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $function$
DECLARE
  v_action text := 'profile_update';
  v_approval_method text := NULL;
  v_reason text;
  v_before jsonb;
  v_after jsonb;
BEGIN
  -- System auto-approvals are explicitly audited inside ksol_finalize_verified_email_student_v2.
  IF NOT COALESCE(public.is_admin(), false) THEN
    RETURN NEW;
  END IF;

  IF OLD.approval_status IS DISTINCT FROM NEW.approval_status THEN
    v_action := CASE WHEN NEW.approval_status = 'approved' THEN 'approve' ELSE 'reject' END;
    v_approval_method := CASE WHEN NEW.approval_status = 'approved' THEN 'manual_admin' ELSE NULL END;
    v_reason := NEW.approval_note;
  ELSIF OLD.account_status IS DISTINCT FROM NEW.account_status THEN
    IF NEW.account_status = 'suspended' THEN
      v_action := 'suspend';
      v_reason := NEW.suspension_reason;
    ELSIF NEW.account_status = 'deleted' THEN
      v_action := 'soft_delete';
      v_reason := NEW.deletion_reason;
    ELSIF OLD.account_status = 'deleted' AND NEW.account_status = 'active' THEN
      v_action := 'restore';
    ELSE
      v_action := 'activate';
    END IF;
  END IF;

  v_before := jsonb_build_object(
    'student_name', OLD.student_name,
    'class_level', OLD.class_level,
    'roll_no', OLD.roll_no,
    'school_name', OLD.school_name,
    'approval_status', OLD.approval_status,
    'account_status', OLD.account_status,
    'created_at', OLD.created_at,
    'approved_at', OLD.approved_at,
    'suspended_at', OLD.suspended_at,
    'deleted_at', OLD.deleted_at,
    'purge_after', OLD.purge_after
  );
  v_after := jsonb_build_object(
    'student_name', NEW.student_name,
    'class_level', NEW.class_level,
    'roll_no', NEW.roll_no,
    'school_name', NEW.school_name,
    'approval_status', NEW.approval_status,
    'approval_method', v_approval_method,
    'account_status', NEW.account_status,
    'created_at', NEW.created_at,
    'approved_at', NEW.approved_at,
    'suspended_at', NEW.suspended_at,
    'deleted_at', NEW.deleted_at,
    'purge_after', NEW.purge_after
  );

  INSERT INTO public.student_admin_audit(
    student_id, student_name, actor_id, actor_type, action, approval_method, reason, before_state, after_state
  ) VALUES (
    NEW.user_id, NEW.student_name, auth.uid(), 'admin', v_action, v_approval_method, v_reason, v_before, v_after
  );
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.audit_student_profile_admin_change() FROM public, anon, authenticated;

COMMENT ON FUNCTION public.audit_student_profile_admin_change() IS
  'Append-only admin lifecycle audit; JSON snapshots contain academic identity and lifecycle metadata only. System auto-approvals are recorded explicitly by ksol_finalize_verified_email_student_v2.';

-- ---------------------------------------------------------------------------
-- 5. Helper: check whether a learner registration category is currently open
-- ---------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS private;

CREATE OR REPLACE FUNCTION private.ksol_is_registration_category_open(p_category text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_open boolean;
BEGIN
  IF p_category IS NULL OR p_category NOT IN ('school', 'competitive', 'higher', 'general') THEN
    RETURN false;
  END IF;

  IF to_regprocedure('private.ksol_registration_categories()') IS NOT NULL THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM private.ksol_registration_categories() c WHERE c.category = $1 AND c.enabled IS TRUE)'
      INTO v_open
      USING p_category;
    RETURN COALESCE(v_open, false);
  END IF;

  IF to_regprocedure('public.ksol_registration_categories()') IS NOT NULL THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.ksol_registration_categories() c WHERE c.category = $1 AND c.enabled IS TRUE)'
      INTO v_open
      USING p_category;
    RETURN COALESCE(v_open, false);
  END IF;

  -- If the optional category registry RPC is not installed in this environment,
  -- fail closed for non-school categories and allow school registrations.
  RETURN p_category = 'school';
END;
$$;

REVOKE ALL ON FUNCTION private.ksol_is_registration_category_open(text) FROM public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. Admin-only policy control & audit RPC
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ksol_email_auto_approval_control(
  p_enabled boolean DEFAULT NULL,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_cfg ksol_mail.settings%rowtype;
  v_clean_reason text := NULLIF(left(btrim(COALESCE(p_reason, '')), 240), '');
  v_changes jsonb;
BEGIN
  IF v_actor IS NULL OR NOT COALESCE(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Admin permission required' USING ERRCODE = '42501';
  END IF;

  -- Serialize policy changes with OTP finalization to eliminate toggle races.
  PERFORM pg_advisory_xact_lock(71301093);

  SELECT * INTO v_cfg
  FROM ksol_mail.settings
  WHERE id = true
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Email policy settings record missing' USING ERRCODE = 'P0002';
  END IF;

  IF p_enabled IS NOT NULL AND v_cfg.email_otp_auto_approval IS DISTINCT FROM p_enabled THEN
    UPDATE ksol_mail.settings
    SET email_otp_auto_approval = p_enabled,
        auto_approval_updated_by = v_actor,
        auto_approval_updated_at = now()
    WHERE id = true
    RETURNING * INTO v_cfg;

    INSERT INTO ksol_mail.policy_audit(
      policy_key, previous_value, new_value, actor_id, reason
    ) VALUES (
      'email_otp_auto_approval',
      NOT p_enabled,
      p_enabled,
      v_actor,
      COALESCE(
        v_clean_reason,
        CASE WHEN p_enabled
          THEN 'Enabled Email OTP Instant Auto Approval'
          ELSE 'Disabled Email OTP Instant Auto Approval'
        END
      )
    );
  END IF;

  SELECT COALESCE(jsonb_agg(row_to_json(x) ORDER BY x.created_at DESC), '[]'::jsonb)
  INTO v_changes
  FROM (
    SELECT id, policy_key, previous_value, new_value, actor_id, reason, created_at
    FROM ksol_mail.policy_audit
    WHERE policy_key = 'email_otp_auto_approval'
    ORDER BY created_at DESC
    LIMIT 20
  ) x;

  RETURN jsonb_build_object(
    'enabled', v_cfg.email_otp_auto_approval,
    'updated_at', v_cfg.auto_approval_updated_at,
    'updated_by', v_cfg.auto_approval_updated_by,
    'affected_methods', jsonb_build_array('email_otp_signup'),
    'unaffected_methods', jsonb_build_array('google_oauth', 'mobile_registration', 'password_recovery'),
    'recent_changes', v_changes
  );
END;
$$;

REVOKE ALL ON FUNCTION public.ksol_email_auto_approval_control(boolean, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ksol_email_auto_approval_control(boolean, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 7. Update ksol_mail_control (expose auto_approval read-only; mutations stay audited)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ksol_mail_control(p jsonb DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT COALESCE(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Admin required' USING ERRCODE = '42501';
  END IF;

  IF p IS NOT NULL THEN
    -- Intentionally does NOT update email_otp_auto_approval; use ksol_email_auto_approval_control.
    UPDATE ksol_mail.settings
    SET signup = (p->>'signup')::boolean,
        recovery = (p->>'recovery')::boolean,
        max_sends = (p->>'max_sends')::int,
        minutes = (p->>'minutes')::int,
        cooldown = (p->>'cooldown')::int,
        cap = (p->>'cap')::int
    WHERE id = true;
  END IF;

  RETURN (SELECT to_jsonb(s) FROM ksol_mail.settings s WHERE s.id = true) ||
    (SELECT jsonb_build_object(
      'used', count(*),
      'accepted', count(*) FILTER (WHERE state = 'accepted'),
      'failed', count(*) FILTER (WHERE state = 'failed')
    ) FROM ksol_mail.events WHERE sent > now() - interval '24 hours');
END;
$$;

REVOKE ALL ON FUNCTION public.ksol_mail_control(jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ksol_mail_control(jsonb) TO authenticated;

-- ---------------------------------------------------------------------------
-- 8. Update ksol_mail_gate (status exposes auto-approval flag; check records verified_at + event_seq)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ksol_mail_gate(
  op text,
  addr text,
  kind text,
  digest_code text,
  ticket bigint DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  cfg ksol_mail.settings%rowtype;
  e ksol_mail.events%rowtype;
  uid uuid;
  k text := encode(sha256(convert_to(lower(btrim(COALESCE(addr, ''))), 'UTF8')), 'hex');
  qty integer;
  site_qty integer;
  last_send timestamptz;
BEGIN
  SELECT * INTO cfg FROM ksol_mail.settings WHERE id = true;
  IF NOT FOUND THEN
    RETURN '{}'::jsonb;
  END IF;

  IF op = 'status' THEN
    SELECT count(*) INTO site_qty FROM ksol_mail.events WHERE sent > now() - interval '24 hours';
    RETURN jsonb_build_object(
      'signup', cfg.signup,
      'recovery', cfg.recovery,
      'minutes', cfg.minutes,
      'cooldown', cfg.cooldown,
      'max_sends', cfg.max_sends,
      'site_limit_reached', site_qty >= cfg.cap,
      'email_otp_auto_approval', cfg.email_otp_auto_approval
    );
  END IF;

  IF op IN ('accepted', 'failed') THEN
    UPDATE ksol_mail.events
    SET state = op,
        proof = CASE WHEN op = 'accepted' THEN proof ELSE NULL END
    WHERE seq = ticket
      AND address = k
      AND state = 'reserved';
    RETURN '{}'::jsonb;
  END IF;

  IF NOT ((kind = 'signup' AND cfg.signup) OR (kind = 'recovery' AND cfg.recovery)) THEN
    RETURN '{}'::jsonb;
  END IF;

  PERFORM pg_advisory_xact_lock(71301093);

  IF kind = 'recovery' THEN
    SELECT u.id INTO uid
    FROM auth.users u
    JOIN public.student_profiles s ON s.user_id = u.id
    WHERE lower(u.email) = lower(btrim(addr))
      AND u.email_confirmed_at IS NOT NULL
      AND u.deleted_at IS NULL
      AND (u.banned_until IS NULL OR u.banned_until < now())
      AND s.deleted_at IS NULL
      AND s.account_status = 'active'
      AND s.approval_status = 'approved'
      AND NOT EXISTS (
        SELECT 1 FROM public.user_roles r
        WHERE r.user_id = u.id AND lower(r.role) <> 'student'
      );
    IF uid IS NULL THEN
      RETURN '{}'::jsonb;
    END IF;
  ELSIF EXISTS (SELECT 1 FROM auth.users WHERE lower(email) = lower(btrim(addr))) THEN
    RETURN '{}'::jsonb;
  END IF;

  IF op = 'send' THEN
    DELETE FROM ksol_mail.events WHERE sent < now() - interval '48 hours';
    SELECT count(*), max(sent) INTO qty, last_send
    FROM ksol_mail.events
    WHERE address = k AND sent > now() - interval '24 hours';

    SELECT count(*) INTO site_qty
    FROM ksol_mail.events
    WHERE sent > now() - interval '24 hours';

    IF site_qty >= cfg.cap THEN
      IF kind = 'recovery' THEN
        RETURN jsonb_build_object('site_limit_reached', true);
      END IF;
      RETURN '{}'::jsonb;
    END IF;

    IF qty >= cfg.max_sends OR last_send > now() - make_interval(secs => cfg.cooldown) THEN
      RETURN '{}'::jsonb;
    END IF;

    UPDATE ksol_mail.events
    SET proof = NULL
    WHERE address = k AND proof IS NOT NULL;

    INSERT INTO ksol_mail.events(address, purpose, subject, expires, proof)
    VALUES (k, kind, uid, now() + make_interval(mins => cfg.minutes), digest_code)
    RETURNING * INTO e;

    RETURN jsonb_build_object('ticket', e.seq, 'minutes', cfg.minutes);

  ELSIF op = 'check' THEN
    SELECT * INTO e
    FROM ksol_mail.events
    WHERE address = k
      AND purpose = kind
      AND subject IS NOT DISTINCT FROM uid
      AND state = 'accepted'
      AND expires > now()
      AND tries < 3
      AND proof IS NOT NULL
      AND consumed_by IS NULL
    ORDER BY seq DESC
    LIMIT 1
    FOR UPDATE;

    IF NOT FOUND THEN
      RETURN '{}'::jsonb;
    END IF;

    IF e.proof = digest_code THEN
      UPDATE ksol_mail.events
      SET tries = tries + 1,
          proof = NULL,
          verified_at = now()
      WHERE seq = e.seq;
      RETURN jsonb_build_object('ok', true, 'uid', uid, 'event_seq', e.seq);
    END IF;

    UPDATE ksol_mail.events
    SET tries = tries + 1,
        proof = CASE WHEN tries < 2 THEN proof ELSE NULL END
    WHERE seq = e.seq;
    RETURN '{}'::jsonb;
  END IF;

  RETURN '{}'::jsonb;
END;
$$;

REVOKE ALL ON FUNCTION public.ksol_mail_gate(text, text, text, text, bigint) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ksol_mail_gate(text, text, text, text, bigint) TO service_role;

-- ---------------------------------------------------------------------------
-- 9. Policy-gated, OTP-proof-verified, audited email signup finalizer
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ksol_finalize_verified_email_student_v2(
  p_student_id uuid,
  p_email text,
  p_mobile text,
  p_guardian_authorized boolean,
  p_mail_event_seq bigint DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_norm_email text := lower(btrim(COALESCE(p_email, '')));
  v_addr_hash text := encode(sha256(convert_to(v_norm_email, 'UTF8')), 'hex');
  v_cfg ksol_mail.settings%rowtype;
  v_event ksol_mail.events%rowtype;
  v_profile public.student_profiles%rowtype;
  v_updated public.student_profiles%rowtype;
  v_before jsonb;
  v_after jsonb;
  v_auto_approve boolean := false;
BEGIN
  IF p_student_id IS NULL
     OR v_norm_email = ''
     OR p_mobile IS NULL
     OR p_mobile !~ '^[+]91[6-9][0-9]{9}$'
     OR p_guardian_authorized IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Verified email and authorized guardian contact required' USING ERRCODE = '22023';
  END IF;

  -- Serialize with ksol_mail_gate and ksol_email_auto_approval_control.
  PERFORM pg_advisory_xact_lock(71301093);

  -- Require server-issued app_metadata marker (never client user_metadata) and confirmed active Auth user.
  IF NOT EXISTS (
    SELECT 1
    FROM auth.users u
    WHERE u.id = p_student_id
      AND lower(u.email) = v_norm_email
      AND u.email_confirmed_at IS NOT NULL
      AND u.raw_app_meta_data->>'ksol_signup_source' = 'email_otp_v1'
      AND u.raw_user_meta_data->>'mobile_number' = p_mobile
      AND u.raw_user_meta_data->>'guardian_authorized' = 'true'
      AND u.deleted_at IS NULL
      AND (u.banned_until IS NULL OR u.banned_until < now())
      AND NOT EXISTS (
        SELECT 1 FROM public.user_roles r
        WHERE r.user_id = u.id AND lower(r.role) <> 'student'
      )
  ) THEN
    RAISE EXCEPTION 'Verified student account required' USING ERRCODE = '42501';
  END IF;

  -- Require a genuine, Brevo-accepted, recently-verified, unconsumed signup OTP event.
  SELECT * INTO v_event
  FROM ksol_mail.events e
  WHERE e.address = v_addr_hash
    AND e.purpose = 'signup'
    AND e.state = 'accepted'
    AND e.proof IS NULL
    AND e.verified_at IS NOT NULL
    AND e.verified_at > now() - interval '5 minutes'
    AND e.consumed_by IS NULL
    AND (p_mail_event_seq IS NULL OR e.seq = p_mail_event_seq)
  ORDER BY e.seq DESC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Verified email OTP proof required' USING ERRCODE = '42501';
  END IF;

  -- Lock profile row; refuse approved, rejected, suspended, deleted, or incomplete accounts.
  SELECT * INTO v_profile
  FROM public.student_profiles s
  WHERE s.user_id = p_student_id
  FOR UPDATE;

  IF NOT FOUND
     OR COALESCE(v_profile.learner_type, 'school') <> 'school'
     OR v_profile.account_status <> 'active'
     OR v_profile.deleted_at IS NOT NULL
     OR v_profile.approval_status <> 'pending'
     OR btrim(COALESCE(v_profile.student_name, '')) = ''
     OR COALESCE(v_profile.class_level, '') NOT IN ('6','7','8','9','10','11','12')
     OR btrim(COALESCE(v_profile.roll_no, '')) = ''
     OR btrim(COALESCE(v_profile.school_name, '')) = ''
     OR btrim(COALESCE(v_profile.state, '')) = ''
     OR btrim(COALESCE(v_profile.district, '')) = '' THEN
    RAISE EXCEPTION 'Eligible school profile required' USING ERRCODE = '42501';
  END IF;

  -- Ensure the learner registration category is currently open.
  IF NOT private.ksol_is_registration_category_open(COALESCE(v_profile.learner_type, 'school')) THEN
    RAISE EXCEPTION 'Registration category is closed' USING ERRCODE = '42501';
  END IF;

  -- Atomically consume the OTP proof so it can never be replayed.
  UPDATE ksol_mail.events
  SET consumed_by = p_student_id,
      consumed_at = now()
  WHERE seq = v_event.seq
    AND consumed_by IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'OTP proof already consumed' USING ERRCODE = '42501';
  END IF;

  -- Persist guardian contact in private table and verify consistency.
  INSERT INTO private.ksol_registration_contacts(student_id, mobile, contact_kind)
  VALUES (p_student_id, p_mobile, 'guardian')
  ON CONFLICT (student_id) DO NOTHING;

  IF NOT EXISTS (
    SELECT 1
    FROM private.ksol_registration_contacts c
    WHERE c.student_id = p_student_id
      AND c.mobile = p_mobile
      AND c.contact_kind = 'guardian'
  ) THEN
    RAISE EXCEPTION 'Contact does not match registration' USING ERRCODE = '22023';
  END IF;

  -- Check authoritative server-side auto-approval policy (defaults to FALSE / OFF).
  SELECT * INTO v_cfg FROM ksol_mail.settings WHERE id = true;
  v_auto_approve := COALESCE(v_cfg.email_otp_auto_approval, false);

  IF v_auto_approve THEN
    v_before := jsonb_build_object(
      'student_name', v_profile.student_name,
      'class_level', v_profile.class_level,
      'roll_no', v_profile.roll_no,
      'school_name', v_profile.school_name,
      'approval_status', v_profile.approval_status,
      'account_status', v_profile.account_status,
      'created_at', v_profile.created_at,
      'approved_at', v_profile.approved_at,
      'suspended_at', v_profile.suspended_at,
      'deleted_at', v_profile.deleted_at,
      'purge_after', v_profile.purge_after
    );

    UPDATE public.student_profiles
    SET approval_status = 'approved',
        approved_at = now(),
        approved_by = NULL,
        approval_note = 'Auto-approved via verified email OTP registration'
    WHERE user_id = p_student_id
      AND approval_status = 'pending'
      AND account_status = 'active'
      AND deleted_at IS NULL
    RETURNING * INTO v_updated;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Eligible pending profile required for auto-approval' USING ERRCODE = '42501';
    END IF;

    v_after := jsonb_build_object(
      'student_name', v_updated.student_name,
      'class_level', v_updated.class_level,
      'roll_no', v_updated.roll_no,
      'school_name', v_updated.school_name,
      'approval_status', v_updated.approval_status,
      'approval_method', 'email_otp',
      'account_status', v_updated.account_status,
      'created_at', v_updated.created_at,
      'approved_at', v_updated.approved_at,
      'suspended_at', v_updated.suspended_at,
      'deleted_at', v_updated.deleted_at,
      'purge_after', v_updated.purge_after
    );

    INSERT INTO public.student_admin_audit(
      student_id,
      student_name,
      actor_id,
      actor_type,
      action,
      approval_method,
      reason,
      before_state,
      after_state
    ) VALUES (
      p_student_id,
      v_updated.student_name,
      NULL,
      'system',
      'auto_approve',
      'email_otp',
      'Verified email OTP registration (auto-approval policy enabled)',
      v_before,
      v_after
    );

    RETURN jsonb_build_object(
      'ok', true,
      'approved', true,
      'approval_status', 'approved',
      'approval_method', 'email_otp',
      'audit_recorded', true
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'approved', false,
    'approval_status', 'pending',
    'approval_method', 'manual_admin',
    'audit_recorded', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.ksol_finalize_verified_email_student_v2(uuid, text, text, boolean, bigint) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ksol_finalize_verified_email_student_v2(uuid, text, text, boolean, bigint) TO service_role;

-- Backwards-compatible 4-arg wrapper (delegates to v2; respects policy, OTP proof, category & audit).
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
DECLARE
  v_result jsonb;
BEGIN
  v_result := public.ksol_finalize_verified_email_student_v2(
    p_student_id, p_email, p_mobile, p_guardian_authorized, NULL
  );
  RETURN COALESCE((v_result->>'ok')::boolean, false);
END;
$$;

REVOKE ALL ON FUNCTION public.ksol_finalize_verified_email_student(uuid, text, text, boolean) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ksol_finalize_verified_email_student(uuid, text, text, boolean) TO service_role;

-- ---------------------------------------------------------------------------
-- 10. Safe orphan cleanup for failed email OTP signups (service_role only)
--     Removes ONLY an unapproved, untouched email_otp_v1 profile row when
--     finalization fails so auth.admin.deleteUser does not leave a zombie row.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ksol_cleanup_failed_email_signup(p_student_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_deleted integer := 0;
BEGIN
  IF p_student_id IS NULL THEN
    RETURN false;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM auth.users u
    WHERE u.id = p_student_id
      AND u.raw_app_meta_data->>'ksol_signup_source' = 'email_otp_v1'
  ) THEN
    RETURN false;
  END IF;

  IF EXISTS (SELECT 1 FROM public.student_admin_audit a WHERE a.student_id = p_student_id)
     OR EXISTS (SELECT 1 FROM public.test_attempts t WHERE t.student_id = p_student_id) THEN
    RETURN false;
  END IF;

  DELETE FROM private.ksol_registration_contacts
  WHERE student_id = p_student_id
    AND EXISTS (
      SELECT 1 FROM public.student_profiles s
      WHERE s.user_id = p_student_id
        AND s.approval_status = 'pending'
        AND s.approved_at IS NULL
        AND s.account_status = 'active'
        AND s.deleted_at IS NULL
    );

  DELETE FROM public.student_profiles
  WHERE user_id = p_student_id
    AND approval_status = 'pending'
    AND approved_at IS NULL
    AND account_status = 'active'
    AND deleted_at IS NULL;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted = 1;
END;
$$;

REVOKE ALL ON FUNCTION public.ksol_cleanup_failed_email_signup(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ksol_cleanup_failed_email_signup(uuid) TO service_role;

COMMIT;
