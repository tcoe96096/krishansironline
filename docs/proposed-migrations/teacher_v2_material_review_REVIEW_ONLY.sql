-- REVIEW ONLY. Do not execute automatically. Requires existing teacher core and draft table.
-- Review approval is editorial only: this file creates no student publication path.
BEGIN;
CREATE TABLE public.teacher_v2_material_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 draft_id uuid NOT NULL,
 author_id uuid NOT NULL REFERENCES public.teacher_profiles(user_id) ON DELETE CASCADE,
 class_level text NOT NULL CHECK (class_level IN ('6','7','8','9','10','11','12')),
 subject text NOT NULL,
 chapter text NOT NULL CHECK (char_length(btrim(chapter)) BETWEEN 1 AND 160),
 title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
 notes text NOT NULL CHECK (char_length(notes) <= 20000),
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
 submitted_at timestamptz NOT NULL DEFAULT now(),
 reviewed_by uuid,
 reviewed_at timestamptz,
 review_note text,
 CHECK ((status='pending' AND reviewed_by IS NULL AND reviewed_at IS NULL AND review_note IS NULL)
 OR (status IN ('approved','rejected') AND reviewed_by IS NOT NULL AND reviewed_by<>author_id
 AND reviewed_at IS NOT NULL AND reviewed_at>=submitted_at AND review_note IS NOT NULL
 AND char_length(btrim(review_note)) BETWEEN 12 AND 1000))
);
CREATE UNIQUE INDEX teacher_material_one_pending ON public.teacher_v2_material_reviews(draft_id) WHERE status='pending';
CREATE INDEX teacher_material_review_queue ON public.teacher_v2_material_reviews(status,submitted_at DESC);
CREATE INDEX teacher_material_review_author ON public.teacher_v2_material_reviews(author_id,submitted_at DESC);
ALTER TABLE public.teacher_v2_material_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.teacher_v2_material_reviews FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON TABLE public.teacher_v2_material_reviews TO authenticated;
GRANT INSERT(draft_id,author_id,class_level,subject,chapter,title,notes) ON TABLE public.teacher_v2_material_reviews TO authenticated;
GRANT UPDATE(status,reviewed_by,reviewed_at,review_note) ON TABLE public.teacher_v2_material_reviews TO authenticated;

CREATE POLICY teacher_material_review_read ON public.teacher_v2_material_reviews FOR SELECT TO authenticated
USING (auth.uid() IS NOT NULL
 AND (public.teacher_v2_beta_capabilities()->>'registration')='true'
 AND (public.teacher_v2_beta_capabilities()->>'materials')='true'
 AND (coalesce(public.is_super_admin(),false) OR (author_id=auth.uid() AND public.teacher_v2_has_active_assignment(class_level,subject,'materials.draft'))));
CREATE POLICY teacher_material_review_submit ON public.teacher_v2_material_reviews FOR INSERT TO authenticated
WITH CHECK (auth.uid() IS NOT NULL AND author_id=auth.uid() AND status='pending'
 AND (public.teacher_v2_beta_capabilities()->>'registration')='true'
 AND (public.teacher_v2_beta_capabilities()->>'materials')='true'
 AND public.teacher_v2_has_active_assignment(class_level,subject,'materials.draft')
 AND EXISTS (SELECT 1 FROM public.teacher_v2_material_drafts d
 WHERE d.id=teacher_v2_material_reviews.draft_id AND d.author_id=auth.uid()
 AND d.class_level=teacher_v2_material_reviews.class_level AND d.subject=teacher_v2_material_reviews.subject
 AND d.chapter=teacher_v2_material_reviews.chapter AND d.title=teacher_v2_material_reviews.title AND d.notes=teacher_v2_material_reviews.notes));
CREATE POLICY teacher_material_review_decide ON public.teacher_v2_material_reviews FOR UPDATE TO authenticated
USING (auth.uid() IS NOT NULL AND coalesce(public.is_super_admin(),false) AND author_id<>auth.uid() AND status='pending'
 AND (public.teacher_v2_beta_capabilities()->>'registration')='true'
 AND (public.teacher_v2_beta_capabilities()->>'materials')='true')
WITH CHECK (auth.uid() IS NOT NULL AND coalesce(public.is_super_admin(),false) AND author_id<>auth.uid()
 AND status IN ('approved','rejected') AND reviewed_by=auth.uid() AND reviewed_at<=now()
 AND (public.teacher_v2_beta_capabilities()->>'registration')='true'
 AND (public.teacher_v2_beta_capabilities()->>'materials')='true');

-- SECURITY INVOKER: all table RLS and column grants remain effective.
CREATE FUNCTION public.teacher_v2_submit_material_review(p_draft_id uuid,p_chapter text,p_title text,p_notes text)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_id uuid;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
 INSERT INTO public.teacher_v2_material_reviews(draft_id,author_id,class_level,subject,chapter,title,notes)
 SELECT d.id,d.author_id,d.class_level,d.subject,d.chapter,d.title,d.notes
 FROM public.teacher_v2_material_drafts d WHERE d.id=p_draft_id AND d.author_id=auth.uid()
 AND d.chapter=p_chapter AND d.title=p_title AND d.notes=p_notes
 RETURNING id INTO v_id;
 IF v_id IS NULL THEN RAISE EXCEPTION 'Draft missing or changed; reload' USING ERRCODE='40001'; END IF;
 RETURN v_id;
END $$;
CREATE FUNCTION public.teacher_v2_decide_material_review(p_review_id uuid,p_decision text,p_note text)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_id uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.is_super_admin(),false) THEN RAISE EXCEPTION 'Super Admin required' USING ERRCODE='42501'; END IF;
 IF p_decision IS NULL OR p_decision NOT IN ('approved','rejected') OR p_note IS NULL OR char_length(btrim(p_note)) NOT BETWEEN 12 AND 1000
 THEN RAISE EXCEPTION 'Invalid decision or review note' USING ERRCODE='22023'; END IF;
 UPDATE public.teacher_v2_material_reviews SET status=p_decision,reviewed_by=auth.uid(),reviewed_at=now(),review_note=btrim(p_note)
 WHERE id=p_review_id AND status='pending' AND author_id<>auth.uid() RETURNING id INTO v_id;
 IF v_id IS NULL THEN RAISE EXCEPTION 'Review missing or already decided' USING ERRCODE='40001'; END IF;
 RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.teacher_v2_submit_material_review(uuid,text,text,text),public.teacher_v2_decide_material_review(uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.teacher_v2_submit_material_review(uuid,text,text,text),public.teacher_v2_decide_material_review(uuid,text,text) TO authenticated;
COMMIT;
