-- REVIEW ONLY: immutable assessment copies; no publishing rights.
BEGIN;
CREATE FUNCTION public.teacher_v2_valid_assessment_payload(p jsonb, p_subject text)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $validator$
DECLARE
 slot text := CASE WHEN lower(btrim(p_subject))='english' THEN 'en' WHEN lower(btrim(p_subject)) IN ('hindi','punjabi','urdu','sanskrit','bengali','gujarati','marathi','tamil','telugu','kannada','malayalam','odia','assamese','french','german','spanish','arabic','persian') THEN 'hi' ELSE 'both' END;
 q jsonb; v jsonb; l text; k text; req boolean; s text; marks numeric; total numeric:=0;
BEGIN
 IF p IS NULL OR p_subject IS NULL OR jsonb_typeof(p) IS DISTINCT FROM 'object' OR octet_length(p::text)>1000000 THEN RETURN false; END IF;
 IF jsonb_typeof(p->'chapter') IS DISTINCT FROM 'string' OR char_length(p->>'chapter')>150 OR btrim(p->>'chapter')='' THEN RETURN false; END IF;
 IF jsonb_typeof(p->'duration_minutes') IS DISTINCT FROM 'number' OR (p->>'duration_minutes')::numeric NOT BETWEEN 1 AND 180 OR trunc((p->>'duration_minutes')::numeric)<>(p->>'duration_minutes')::numeric THEN RETURN false; END IF;
 IF jsonb_typeof(p->'attempt_limit') IS DISTINCT FROM 'number' OR (p->>'attempt_limit')::numeric<>1 THEN RETURN false; END IF;
 IF jsonb_typeof(p->'questions') IS DISTINCT FROM 'array' OR jsonb_typeof(p->'answer_key') IS DISTINCT FROM 'array' THEN RETURN false; END IF;
 IF jsonb_array_length(p->'questions') < 1 OR jsonb_array_length(p->'questions')<>jsonb_array_length(p->'answer_key') THEN RETURN false; END IF;
 FOREACH l IN ARRAY ARRAY['en','hi'] LOOP
  req:=slot='both' OR slot=l;
  IF jsonb_typeof(p->'title'->l) IS DISTINCT FROM 'string' THEN RETURN false; END IF;
  s:=p->'title'->>l;
  IF char_length(s)>200 OR req<>(btrim(s)<>'') THEN RETURN false; END IF;
 END LOOP;
 FOR q IN SELECT value FROM jsonb_array_elements(p->'questions') LOOP
  IF jsonb_typeof(q) IS DISTINCT FROM 'object' OR jsonb_typeof(q->'marks') IS DISTINCT FROM 'number' OR coalesce(q->>'category','') NOT IN ('factual','conceptual') THEN RETURN false; END IF;
  marks:=(q->>'marks')::numeric;
  IF marks NOT BETWEEN 1 AND 100 OR trunc(marks)<>marks THEN RETURN false; END IF;
  total:=total+marks;
  FOREACH l IN ARRAY ARRAY['en','hi'] LOOP
   req:=slot='both' OR slot=l;
   FOREACH k IN ARRAY ARRAY['question','explanation'] LOOP
    IF jsonb_typeof(q->k->l) IS DISTINCT FROM 'string' THEN RETURN false; END IF;
    s:=q->k->>l;
    IF char_length(s)>4000 OR (NOT req AND btrim(s)<>'') OR (req AND k='question' AND btrim(s)='') THEN RETURN false; END IF;
   END LOOP;
   IF jsonb_typeof(q->'options'->l) IS DISTINCT FROM 'array' THEN RETURN false; END IF;
   IF jsonb_array_length(q->'options'->l)<>4 THEN RETURN false; END IF;
   FOR v IN SELECT value FROM jsonb_array_elements(q->'options'->l) LOOP
    IF jsonb_typeof(v) IS DISTINCT FROM 'string' THEN RETURN false; END IF;
    s:=v #>> '{}';
    IF char_length(s)>1000 OR req<>(btrim(s)<>'') THEN RETURN false; END IF;
   END LOOP;
  END LOOP;
  IF slot='both' AND (btrim(q->'explanation'->>'en')<>'')<>(btrim(q->'explanation'->>'hi')<>'') THEN RETURN false; END IF;
 END LOOP;
 FOR v IN SELECT value FROM jsonb_array_elements(p->'answer_key') LOOP
  IF jsonb_typeof(v) IS DISTINCT FROM 'number' THEN RETURN false; END IF;
  marks:=(v #>> '{}')::numeric;
  IF marks NOT BETWEEN 0 AND 3 OR trunc(marks)<>marks THEN RETURN false; END IF;
 END LOOP;
 RETURN jsonb_typeof(p->'total_marks')='number' AND (p->>'total_marks')::numeric=total;
EXCEPTION WHEN data_exception THEN RETURN false;
END $validator$;
REVOKE ALL ON FUNCTION public.teacher_v2_valid_assessment_payload(jsonb,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.teacher_v2_valid_assessment_payload(jsonb,text) TO authenticated;
CREATE TABLE public.teacher_v2_assessment_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), draft_id uuid NOT NULL,
 author_id uuid NOT NULL REFERENCES public.teacher_profiles(user_id) ON DELETE CASCADE,
 class_level text NOT NULL CHECK (class_level IN ('6','7','8','9','10','11','12')), subject text NOT NULL,
 payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object' AND octet_length(payload::text)<=1000000 AND public.teacher_v2_valid_assessment_payload(payload,subject) IS TRUE),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 submitted_at timestamptz NOT NULL DEFAULT now(), reviewed_by uuid, reviewed_at timestamptz, review_note text,
 CHECK ((status='pending' AND reviewed_by IS NULL AND reviewed_at IS NULL AND review_note IS NULL) OR
 (status IN ('approved','rejected') AND reviewed_by IS NOT NULL AND reviewed_by<>author_id AND reviewed_at IS NOT NULL AND reviewed_at>=submitted_at AND review_note IS NOT NULL AND char_length(btrim(review_note)) BETWEEN 12 AND 1000))
);
CREATE UNIQUE INDEX teacher_assessment_pending ON public.teacher_v2_assessment_reviews(draft_id) WHERE status='pending';
CREATE INDEX teacher_assessment_review_queue ON public.teacher_v2_assessment_reviews(status,submitted_at DESC);
CREATE INDEX teacher_assessment_review_author ON public.teacher_v2_assessment_reviews(author_id,submitted_at DESC);
ALTER TABLE public.teacher_v2_assessment_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.teacher_v2_assessment_reviews FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.teacher_v2_assessment_reviews TO authenticated;
GRANT INSERT(draft_id,author_id,class_level,subject,payload),UPDATE(status,reviewed_by,reviewed_at,review_note) ON public.teacher_v2_assessment_reviews TO authenticated;
CREATE POLICY assessment_review_read ON public.teacher_v2_assessment_reviews FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL AND (public.teacher_v2_beta_capabilities()->>'registration')='true' AND (public.teacher_v2_beta_capabilities()->>'advanced')='true' AND (coalesce(public.is_super_admin(),false) OR (author_id=auth.uid() AND public.teacher_v2_has_active_assignment(class_level,subject,'assessment.draft'))));
CREATE POLICY assessment_review_submit ON public.teacher_v2_assessment_reviews FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL AND (public.teacher_v2_beta_capabilities()->>'registration')='true' AND (public.teacher_v2_beta_capabilities()->>'advanced')='true' AND author_id=auth.uid() AND public.teacher_v2_has_active_assignment(class_level,subject,'assessment.draft') AND status='pending' AND EXISTS(SELECT 1 FROM public.teacher_v2_assessment_drafts d WHERE d.id=teacher_v2_assessment_reviews.draft_id AND d.author_id=auth.uid() AND d.class_level=teacher_v2_assessment_reviews.class_level AND d.subject=teacher_v2_assessment_reviews.subject AND d.payload=teacher_v2_assessment_reviews.payload));
CREATE POLICY assessment_review_decide ON public.teacher_v2_assessment_reviews FOR UPDATE TO authenticated USING (auth.uid() IS NOT NULL AND (public.teacher_v2_beta_capabilities()->>'registration')='true' AND (public.teacher_v2_beta_capabilities()->>'advanced')='true' AND coalesce(public.is_super_admin(),false) AND author_id<>auth.uid() AND status='pending') WITH CHECK (auth.uid() IS NOT NULL AND (public.teacher_v2_beta_capabilities()->>'registration')='true' AND (public.teacher_v2_beta_capabilities()->>'advanced')='true' AND coalesce(public.is_super_admin(),false) AND author_id<>auth.uid() AND status IN ('approved','rejected') AND reviewed_by=auth.uid() AND reviewed_at<=now());
CREATE FUNCTION public.teacher_v2_submit_assessment_review(p_draft_id uuid,p_payload jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_id uuid;
BEGIN
 INSERT INTO public.teacher_v2_assessment_reviews(draft_id,author_id,class_level,subject,payload)
 SELECT id,author_id,class_level,subject,payload FROM public.teacher_v2_assessment_drafts WHERE id=p_draft_id AND author_id=auth.uid() AND payload=p_payload RETURNING id INTO v_id;
 IF v_id IS NULL THEN RAISE EXCEPTION 'Draft missing or changed' USING ERRCODE='40001'; END IF;
 RETURN v_id;
END $$;
CREATE FUNCTION public.teacher_v2_decide_assessment_review(p_review_id uuid,p_decision text,p_note text) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_id uuid;
BEGIN
 IF NOT coalesce(public.is_super_admin(),false) THEN RAISE EXCEPTION 'Super Admin required' USING ERRCODE='42501'; END IF;
 IF p_decision IS NULL OR p_decision NOT IN ('approved','rejected') OR p_note IS NULL OR char_length(btrim(p_note)) NOT BETWEEN 12 AND 1000 THEN RAISE EXCEPTION 'Invalid decision or note' USING ERRCODE='22023'; END IF;
 UPDATE public.teacher_v2_assessment_reviews SET status=p_decision,reviewed_by=auth.uid(),reviewed_at=now(),review_note=btrim(p_note) WHERE id=p_review_id AND status='pending' AND author_id<>auth.uid() RETURNING id INTO v_id;
 IF v_id IS NULL THEN RAISE EXCEPTION 'Review missing or already decided' USING ERRCODE='40001'; END IF;
 RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.teacher_v2_submit_assessment_review(uuid,jsonb),public.teacher_v2_decide_assessment_review(uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.teacher_v2_submit_assessment_review(uuid,jsonb),public.teacher_v2_decide_assessment_review(uuid,text,text) TO authenticated;
COMMIT;
