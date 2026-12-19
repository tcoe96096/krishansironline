\\set ON_ERROR_STOP on
-- Disposable PostgreSQL regression test for the two student authorization fixes.
-- Synthetic identities only. Never run this file against Production.

CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;

CREATE SCHEMA auth;
CREATE FUNCTION auth.uid()
RETURNS uuid
LANGUAGE sql STABLE
AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

CREATE FUNCTION auth.jwt()
RETURNS jsonb
LANGUAGE sql STABLE
AS $$
  SELECT COALESCE(
    NULLIF(current_setting('request.jwt.claims', true), ''),
    '{}'
  )::jsonb;
$$;

GRANT USAGE ON SCHEMA auth, public TO anon, authenticated;

CREATE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql STABLE
AS $$
  SELECT COALESCE(
    auth.uid() = '00000000-0000-0000-0000-000000000003'::uuid,
    false
  );
$$;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

CREATE TABLE public.student_profiles (
  user_id uuid PRIMARY KEY,
  approval_status text NOT NULL,
  account_status text NOT NULL,
  deleted_at timestamptz
);
ALTER TABLE public.student_profiles ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.student_profiles TO authenticated;
CREATE POLICY "student reads own profile"
  ON public.student_profiles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

CREATE FUNCTION public.student_account_is_eligible(p_student_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.student_profiles AS sp
    WHERE sp.user_id = p_student_id
      AND sp.approval_status = 'approved'
      AND sp.account_status = 'active'
      AND sp.deleted_at IS NULL
  );
$$;
GRANT EXECUTE ON FUNCTION public.student_account_is_eligible(uuid) TO authenticated;

CREATE TABLE public.test_attempts (
  id uuid PRIMARY KEY,
  student_id uuid NOT NULL,
  status text NOT NULL
);
ALTER TABLE public.test_attempts ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.test_attempts TO authenticated;

-- Existing correct policy.
CREATE POLICY "Students read own attempts"
  ON public.test_attempts FOR SELECT TO authenticated
  USING (
    student_id = auth.uid()
    AND public.student_account_is_eligible(auth.uid())
  );

-- Legacy policy deliberately installed to prove the migration removes it.
CREATE POLICY "students read own attempts"
  ON public.test_attempts FOR SELECT TO authenticated
  USING (student_id = auth.uid() OR public.is_admin());

CREATE POLICY "admins manage attempts"
  ON public.test_attempts FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE TABLE public.support_tickets (
  id uuid PRIMARY KEY,
  requester_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'open'
);
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.support_tickets TO authenticated;
CREATE POLICY support_read
  ON public.support_tickets FOR SELECT TO authenticated
  USING (
    NOT COALESCE((auth.jwt()->>'is_anonymous')::boolean, false)
    AND (requester_id = auth.uid() OR public.is_admin())
  );

CREATE TABLE public.support_ticket_messages (
  id uuid PRIMARY KEY,
  ticket_id uuid NOT NULL REFERENCES public.support_tickets(id),
  sender_id uuid NOT NULL
);
ALTER TABLE public.support_ticket_messages ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.support_ticket_messages TO authenticated;
CREATE POLICY support_message_read
  ON public.support_ticket_messages FOR SELECT TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND NOT COALESCE((auth.jwt()->>'is_anonymous')::boolean, false)
    AND EXISTS (
      SELECT 1
      FROM public.support_tickets AS t
      WHERE t.id = ticket_id
        AND (t.requester_id = auth.uid() OR public.is_admin())
    )
  );

CREATE TABLE public.support_ticket_message_reads (
  message_id uuid NOT NULL REFERENCES public.support_ticket_messages(id),
  reader_id uuid NOT NULL DEFAULT auth.uid(),
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, reader_id)
);
ALTER TABLE public.support_ticket_message_reads ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON public.support_ticket_message_reads TO authenticated;
CREATE POLICY support_receipt_read
  ON public.support_ticket_message_reads FOR SELECT TO authenticated
  USING (
    reader_id = auth.uid()
    AND NOT COALESCE((auth.jwt()->>'is_anonymous')::boolean, false)
  );

-- Original, weaker receipt policy deliberately installed before applying fix.
CREATE POLICY support_receipt_insert
  ON public.support_ticket_message_reads FOR INSERT TO authenticated
  WITH CHECK (
    reader_id = auth.uid()
    AND NOT COALESCE((auth.jwt()->>'is_anonymous')::boolean, false)
    AND EXISTS (
      SELECT 1
      FROM public.support_ticket_messages AS m
      WHERE m.id = message_id
        AND m.sender_id <> auth.uid()
    )
  );

INSERT INTO public.student_profiles
  (user_id, approval_status, account_status, deleted_at)
VALUES
  ('00000000-0000-0000-0000-000000000001', 'approved', 'active', NULL),
  ('00000000-0000-0000-0000-000000000002', 'approved', 'suspended', NULL);

INSERT INTO public.test_attempts (id, student_id, status)
VALUES
  ('00000000-0000-0000-0000-000000000101',
   '00000000-0000-0000-0000-000000000001', 'submitted'),
  ('00000000-0000-0000-0000-000000000102',
   '00000000-0000-0000-0000-000000000002', 'submitted');

INSERT INTO public.support_tickets (id, requester_id)
VALUES
  ('00000000-0000-0000-0000-000000000201',
   '00000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000202',
   '00000000-0000-0000-0000-000000000002');

INSERT INTO public.support_ticket_messages (id, ticket_id, sender_id)
VALUES
  -- Message from student 2 in student 1's ticket.
  ('00000000-0000-0000-0000-000000000301',
   '00000000-0000-0000-0000-000000000201',
   '00000000-0000-0000-0000-000000000002'),
  -- Student 1's own message.
  ('00000000-0000-0000-0000-000000000302',
   '00000000-0000-0000-0000-000000000201',
   '00000000-0000-0000-0000-000000000001'),
  -- Message from student 1 in student 2's ticket.
  ('00000000-0000-0000-0000-000000000303',
   '00000000-0000-0000-0000-000000000202',
   '00000000-0000-0000-0000-000000000001'),
  -- Another participant's message in student 2's ticket.
  ('00000000-0000-0000-0000-000000000304',
   '00000000-0000-0000-0000-000000000202',
   '00000000-0000-0000-0000-000000000002');

-- Apply the exact candidate migration to this disposable database.
\\ir ../../supabase/migrations/20261219180000_student_rls_policy_hardening.sql

SET ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"is_anonymous":false}', false);
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);

DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM public.test_attempts;
  IF n <> 1 THEN
    RAISE EXCEPTION 'Active student should see only own attempt; got %', n;
  END IF;
  SELECT count(*) INTO n FROM public.test_attempts
    WHERE id = '00000000-0000-0000-0000-000000000102';
  IF n <> 0 THEN
    RAISE EXCEPTION 'Active student read another student attempt';
  END IF;
END;
$$;

-- Own-ticket message receipt is allowed.
INSERT INTO public.support_ticket_message_reads (message_id)
VALUES ('00000000-0000-0000-0000-000000000301');

-- A message from another participant in another student's ticket is denied.
DO $$
BEGIN
  BEGIN
    INSERT INTO public.support_ticket_message_reads (message_id)
    VALUES ('00000000-0000-0000-0000-000000000304');
    RAISE EXCEPTION 'Cross-ticket receipt was accepted';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  BEGIN
    INSERT INTO public.support_ticket_message_reads (message_id)
    VALUES ('00000000-0000-0000-0000-000000000302');
    RAISE EXCEPTION 'Own-message receipt was accepted';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END;
$$;

-- Suspended students cannot read results, but retain own-ticket support access
-- as a recovery/appeal route under the current support policy.
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM public.test_attempts;
  IF n <> 0 THEN
    RAISE EXCEPTION 'Suspended student can read own result';
  END IF;
END;
$$;
INSERT INTO public.support_ticket_message_reads (message_id)
VALUES ('00000000-0000-0000-0000-000000000303');

-- Administrators retain attempt visibility and support receipt capability.
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', false);
DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM public.test_attempts;
  IF n <> 2 THEN
    RAISE EXCEPTION 'Administrator should see all attempts; got %', n;
  END IF;
END;
$$;
INSERT INTO public.support_ticket_message_reads (message_id)
VALUES ('00000000-0000-0000-0000-000000000304');

RESET ROLE;
SELECT 'STUDENT_SECURITY_RLS_REGRESSION_PASS' AS result;
