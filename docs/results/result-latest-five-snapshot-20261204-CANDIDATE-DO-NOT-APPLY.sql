-- REVIEW ONLY. Additive candidate; not an automatic migration.
-- Install only after current schema and recovery are verified.
-- Preserve the existing per-attempt release/approval contract.
BEGIN;
CREATE FUNCTION public.ksol_result_latest_five_snapshot(p_actor_id uuid,p_attempt_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE
  v_anchor jsonb;
  v_student uuid;
  v_rows jsonb;
  v_count integer;
  v_score numeric;
  v_max numeric;
BEGIN
  -- Existing trusted snapshot checks current super-admin, eligible recipient,
  -- submitted anchor and published template; do not accept browser score data.
  v_anchor := public.ksol_result_generation_snapshot(p_actor_id,p_attempt_id);
  v_student := (v_anchor->>'studentId')::uuid;
  IF v_student IS NULL THEN
    RAISE EXCEPTION 'Result unavailable' USING ERRCODE='22023';
  END IF;
  WITH latest AS (
    SELECT a.id,a.test_id,t.title,a.score,a.total_marks,a.submitted_at
    FROM public.test_attempts a
    JOIN public.tests t ON t.id=a.test_id
    WHERE a.student_id=v_student AND a.status='submitted'
      AND a.submitted_at IS NOT NULL AND a.total_marks>0
      AND a.score>=0 AND a.score<=a.total_marks
    ORDER BY a.submitted_at DESC,a.id ASC
    LIMIT 5
  )
  SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'attemptId',id,'testId',test_id,'testTitle',title,
      'score',score,'totalMarks',total_marks,
      'percentage',pg_catalog.round(100*score::numeric/total_marks::numeric,1),
      'submittedAt',submitted_at
    ) ORDER BY submitted_at DESC,id ASC),
    count(*)::integer,sum(score),sum(total_marks)
    INTO v_rows,v_count,v_score,v_max FROM latest;
  IF v_count<1 OR v_max<=0 THEN
    RAISE EXCEPTION 'Result unavailable' USING ERRCODE='22023';
  END IF;
  RETURN v_anchor || pg_catalog.jsonb_build_object(
    'examinations',v_rows,'examCount',v_count,
    'aggregateScore',v_score,'aggregateTotalMarks',v_max,
    'aggregatePercentage',pg_catalog.round(100*v_score/v_max,1)
  );
END;
$$;
REVOKE ALL ON FUNCTION public.ksol_result_latest_five_snapshot(uuid,uuid)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ksol_result_latest_five_snapshot(uuid,uuid) TO service_role;
COMMIT;
-- Not wired to existing approval. Before use, renderer and approval RPC must
-- bind and recheck this entire snapshot, including all five rows and branding.
-- Old per-attempt issued artifacts must remain immutable. Test recipient
-- isolation, 0/1/5/6 results, tied dates, null scores and changed rows first.
