-- REVIEW ONLY. Additive candidate; not an automatic migration.
-- Requires existing eligibility, published template and both branding tables.
BEGIN;
CREATE FUNCTION public.ksol_result_latest_five_snapshot(p_actor_id uuid,p_attempt_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE
  v_anchor jsonb;
  v_student uuid;
  v_rows jsonb;
  v_identity jsonb;
  v_branding jsonb;
  v_count integer;
  v_score numeric;
  v_max numeric;
BEGIN
  -- Cumulative reports also support competitive learners without school roll numbers.
  IF p_actor_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id=p_actor_id AND lower(ur.role)='super_admin'
  ) THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
  IF p_attempt_id IS NULL THEN
    RAISE EXCEPTION 'Invalid attempt' USING ERRCODE='22023';
  END IF;
  SELECT pg_catalog.jsonb_build_object(
    'attemptId',a.id,'studentId',a.student_id,'studentName',s.student_name,
    'templateVersion',d.version,'rollNo',s.roll_no,'classLevel',s.class_level
  ) INTO STRICT v_anchor
  FROM public.test_attempts a
  JOIN public.student_profiles s ON s.user_id=a.student_id
  JOIN public.result_card_templates d ON d.template_key='default' AND d.is_published
  WHERE a.id=p_attempt_id AND a.status='submitted'
    AND public.student_account_is_eligible(a.student_id) IS TRUE
    AND a.submitted_at IS NOT NULL AND a.total_marks>0
    AND a.score>=0 AND a.score<=a.total_marks
    AND nullif(btrim(s.student_name),'') IS NOT NULL;
  v_student := (v_anchor->>'studentId')::uuid;
  IF v_student IS NULL THEN
    RAISE EXCEPTION 'Result unavailable' USING ERRCODE='22023';
  END IF;
  SELECT pg_catalog.jsonb_build_object(
    'courseLabel',CASE WHEN to_jsonb(s)->>'learner_type'='competitive'
      THEN coalesce(nullif(to_jsonb(s)->>'target_exam',''),'Competitive Exams')
      WHEN to_jsonb(s)->>'learner_type' IN ('higher','general')
      THEN coalesce(nullif(to_jsonb(s)->>'course',''),nullif(s.class_level,''))
      ELSE coalesce('Class '||nullif(s.class_level,''),nullif(to_jsonb(s)->>'course','')) END,
    'schoolName',CASE WHEN coalesce(to_jsonb(s)->>'learner_type','school')='school'
      THEN s.school_name ELSE NULL END,
    'state',to_jsonb(s)->>'state','district',to_jsonb(s)->>'district',
    'email',CASE WHEN u.email ~* '^student[.][0-9]+@login[.]krishansir[.]online$' THEN NULL ELSE u.email END,
    'phone',coalesce(nullif(u.phone,''),substring(lower(u.email) from '^student[.]([0-9]+)@login[.]krishansir[.]online$'))
  ) INTO STRICT v_identity
  FROM public.student_profiles s JOIN auth.users u ON u.id=s.user_id
  WHERE s.user_id=v_student;
  SELECT pg_catalog.jsonb_build_object(
    'leftLogo',(SELECT image_data FROM public.result_card_brand_logo WHERE id=1),
    'rightLogo',(SELECT image_data FROM public.result_card_brand_assets WHERE slot='right_logo'),
    'watermark',(SELECT image_data FROM public.result_card_brand_assets WHERE slot='watermark'),
    'signature',(SELECT image_data FROM public.result_card_brand_assets WHERE slot='signature')
  ) INTO v_branding;
  WITH latest AS (
    SELECT a.id,a.test_id,t.title,a.score,a.total_marks,a.submitted_at
    FROM public.test_attempts a JOIN public.tests t ON t.id=a.test_id
    WHERE a.student_id=v_student AND a.status='submitted'
      AND a.submitted_at IS NOT NULL AND a.total_marks>0
      AND a.score>=0 AND a.score<=a.total_marks
    ORDER BY a.submitted_at DESC,a.id ASC LIMIT 5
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
  -- The newest examination anchors the cumulative PDF and its barcode.
  -- Do not return a misleading snapshot for an older attempt.
  IF v_rows->0->>'attemptId' IS DISTINCT FROM p_attempt_id::text THEN
    RAISE EXCEPTION 'Newest submitted attempt required' USING ERRCODE='22023';
  END IF;
  RETURN v_anchor || v_identity || pg_catalog.jsonb_build_object(
    'branding',v_branding,'examinations',v_rows,'examCount',v_count,
    'aggregateScore',v_score,'aggregateTotalMarks',v_max,
    'aggregatePercentage',pg_catalog.round(100*v_score/v_max,1)
  );
END;
$$;
REVOKE ALL ON FUNCTION public.ksol_result_latest_five_snapshot(uuid,uuid)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ksol_result_latest_five_snapshot(uuid,uuid) TO service_role;
COMMIT;
-- Before activation recheck exact complete snapshot at approval; never log contact or image data.
-- Verify table dependencies, role isolation, 0/1/5/6 rows, tied dates, changes and revoked recipients.
-- Preserve original immutable issued artifacts.
