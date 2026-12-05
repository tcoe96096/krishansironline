-- Review-only automatic PDF preparation queue. No release or approval capability.
-- Poll rather than trigger: queue outages never block an exam submission.
-- Explicit activation cutoff prevents importing historical attempts.
CREATE TABLE private.ksol_result_auto_config (
 id integer PRIMARY KEY CHECK(id=1),
 enabled boolean NOT NULL DEFAULT false,
 activated_at timestamptz,
 CHECK (NOT enabled OR activated_at IS NOT NULL)
);
INSERT INTO private.ksol_result_auto_config(id) VALUES(1);
ALTER TABLE private.ksol_result_auto_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.ksol_result_auto_config FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE private.ksol_result_auto_queue (
 attempt_id uuid PRIMARY KEY REFERENCES public.test_attempts(id) ON DELETE CASCADE,
 state text NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','claimed','prepared','needs_review','superseded')),
 enqueued_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 request_key uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
 claimed_at timestamptz,
 claim_token uuid,
 tries integer NOT NULL DEFAULT 0 CHECK(tries BETWEEN 0 AND 3),
 CHECK((state='claimed')=(claim_token IS NOT NULL AND claimed_at IS NOT NULL))
);
ALTER TABLE private.ksol_result_auto_queue ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.ksol_result_auto_queue FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION private.ksol_enqueue_latest_result_cards()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE cutoff timestamptz; n integer;
BEGIN
 SELECT activated_at INTO cutoff FROM private.ksol_result_auto_config WHERE id=1 AND enabled;
 IF cutoff IS NULL THEN RETURN 0; END IF;
 INSERT INTO private.ksol_result_auto_queue(attempt_id)
 SELECT a.id FROM public.test_attempts a
 JOIN public.student_profiles s ON s.user_id=a.student_id
 JOIN public.tests t ON t.id=a.test_id
 WHERE a.status='submitted' AND a.submitted_at>=cutoff
 AND a.submitted_at IS NOT NULL AND a.total_marks>0 AND a.score>=0 AND a.score<=a.total_marks
 AND nullif(btrim(s.student_name),'') IS NOT NULL
 AND public.student_account_is_eligible(a.student_id) IS TRUE
 AND EXISTS(SELECT 1 FROM public.result_card_templates d WHERE d.template_key='default' AND d.is_published)
 AND NOT EXISTS(SELECT 1 FROM private.ksol_result_release r WHERE r.attempt_id=a.id)
 AND NOT EXISTS(SELECT 1 FROM private.ksol_result_auto_queue q WHERE q.attempt_id=a.id)
 AND a.id=(SELECT newer.id FROM public.test_attempts newer JOIN public.tests nt ON nt.id=newer.test_id
  WHERE newer.student_id=a.student_id AND newer.status='submitted' AND newer.submitted_at IS NOT NULL
  AND newer.total_marks>0 AND newer.score>=0 AND newer.score<=newer.total_marks
  ORDER BY newer.submitted_at DESC,newer.id ASC LIMIT 1)
 ORDER BY a.submitted_at,a.id LIMIT 10
 ON CONFLICT(attempt_id) DO NOTHING;
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN n;
END;
$fn$;
REVOKE ALL ON FUNCTION private.ksol_enqueue_latest_result_cards() FROM PUBLIC,anon,authenticated,service_role;

-- No scheduled job or browser access. No synthetic admin actor, no publication.
-- Worker claim/lease and distinct audited machine principal must be reviewed separately.
