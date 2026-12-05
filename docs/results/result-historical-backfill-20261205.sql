-- Scoped owner-authorized historical PDF preparation only.
-- Run once against the existing production result queue. No score, release,
-- account, template, or private storage data changes.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $backfill$
DECLARE cutoff timestamptz; inserted integer;
BEGIN
 SELECT activated_at INTO cutoff FROM private.ksol_result_auto_config WHERE id=1 AND enabled;
 IF cutoff IS NULL OR NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='result-cards-private' AND NOT public) THEN
  RAISE EXCEPTION 'Automatic preparation is not enabled or storage is not private';
 END IF;
 WITH latest AS (
  SELECT DISTINCT ON (a.student_id) a.id,a.student_id,a.submitted_at
  FROM public.test_attempts a
  JOIN public.tests t ON t.id=a.test_id
  JOIN public.student_profiles s ON s.user_id=a.student_id
  WHERE a.status='submitted' AND a.submitted_at IS NOT NULL
   AND a.total_marks>0 AND a.score>=0 AND a.score<=a.total_marks
   AND nullif(btrim(s.student_name),'') IS NOT NULL
   AND public.student_account_is_eligible(a.student_id) IS TRUE
   AND EXISTS(SELECT 1 FROM public.result_card_templates d WHERE d.template_key='default' AND d.is_published)
  ORDER BY a.student_id,a.submitted_at DESC,a.id ASC
 )
 INSERT INTO private.ksol_result_auto_queue(attempt_id)
 SELECT a.id FROM latest a
 WHERE a.submitted_at<cutoff
 AND NOT EXISTS(SELECT 1 FROM private.ksol_result_release r WHERE r.attempt_id=a.id)
 AND NOT EXISTS(SELECT 1 FROM private.ksol_result_auto_queue q WHERE q.attempt_id=a.id)
 ORDER BY a.submitted_at,a.id
 LIMIT 10
 ON CONFLICT(attempt_id) DO NOTHING;
 GET DIAGNOSTICS inserted=ROW_COUNT;
 RAISE NOTICE 'Historical jobs queued: %',inserted;
END
$backfill$;
COMMIT;
-- Worker rechecks latest eligible anchor, active exams and existing releases.
-- Old expired or unfinished examinations are never scored or fabricated here.
