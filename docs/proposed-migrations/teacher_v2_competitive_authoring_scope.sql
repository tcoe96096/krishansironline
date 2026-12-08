-- Expand private authoring and review scope; exact RLS assignment checks retained.
ALTER TABLE public.teacher_v2_assessment_drafts ADD CONSTRAINT teacher_v2_assessment_drafts_scope_key_check CHECK (class_level IN ('6','7','8','9','10','11','12','exam:htet','exam:ctet','exam:ugc-net-political-science','exam:ugc-net-education','exam:upsc-hpsc','exam:teacher-recruitment','exam:railways','exam:ssc','exam:state-pcs','exam:banking','exam:haryana-cet'));
ALTER TABLE public.teacher_v2_assessment_drafts DROP CONSTRAINT teacher_v2_assessment_drafts_class_level_check;
ALTER TABLE public.teacher_v2_assessment_reviews ADD CONSTRAINT teacher_v2_assessment_reviews_scope_key_check CHECK (class_level IN ('6','7','8','9','10','11','12','exam:htet','exam:ctet','exam:ugc-net-political-science','exam:ugc-net-education','exam:upsc-hpsc','exam:teacher-recruitment','exam:railways','exam:ssc','exam:state-pcs','exam:banking','exam:haryana-cet'));
ALTER TABLE public.teacher_v2_assessment_reviews DROP CONSTRAINT teacher_v2_assessment_reviews_class_level_check;
ALTER TABLE public.teacher_v2_material_reviews ADD CONSTRAINT teacher_v2_material_reviews_scope_key_check CHECK (class_level IN ('6','7','8','9','10','11','12','exam:htet','exam:ctet','exam:ugc-net-political-science','exam:ugc-net-education','exam:upsc-hpsc','exam:teacher-recruitment','exam:railways','exam:ssc','exam:state-pcs','exam:banking','exam:haryana-cet'));
ALTER TABLE public.teacher_v2_material_reviews DROP CONSTRAINT teacher_v2_material_reviews_class_level_check;
ALTER TABLE public.teacher_v2_material_drafts ADD CONSTRAINT teacher_v2_material_drafts_scope_key_check CHECK (class_level IN ('6','7','8','9','10','11','12','exam:htet','exam:ctet','exam:ugc-net-political-science','exam:ugc-net-education','exam:upsc-hpsc','exam:teacher-recruitment','exam:railways','exam:ssc','exam:state-pcs','exam:banking','exam:haryana-cet'));
CREATE OR REPLACE FUNCTION public.teacher_v2_has_active_assignment(p_class_level text, p_subject text, p_work_type text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_actor uuid;
BEGIN
  v_actor := auth.uid();
  IF v_actor IS NULL THEN RETURN false; END IF;
  IF p_class_level IS NULL OR p_class_level NOT IN ('6','7','8','9','10','11','12','exam:htet','exam:ctet','exam:ugc-net-political-science','exam:ugc-net-education','exam:upsc-hpsc','exam:teacher-recruitment','exam:railways','exam:ssc','exam:state-pcs','exam:banking','exam:haryana-cet')
     OR p_subject IS NULL OR p_subject NOT IN ('Hindi','English','Sanskrit','Punjabi','Urdu','Bengali','Gujarati','Marathi','Tamil','Telugu','Kannada','Malayalam','Odia','Assamese','French','German','Spanish','Arabic','Persian','Mathematics','Science','Social Science','Physics','Chemistry','Biology','Computer Science','Political Science','History','Geography','Economics','Accountancy','Business Studies','Psychology','Physical Education','Fine Arts','Other')
     OR p_work_type IS NULL OR p_work_type NOT IN ('materials.draft','materials.review','assessment.draft','result.review')
  THEN RETURN false; END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.teacher_profiles p
    JOIN public.teacher_assignments a ON a.teacher_user_id=p.user_id
    WHERE p.user_id=v_actor AND p.status='approved'
      AND a.status='active' AND a.revoked_at IS NULL
      AND a.class_level=p_class_level AND a.subject=p_subject
      AND a.work_type=p_work_type
  );
END;
$function$;
