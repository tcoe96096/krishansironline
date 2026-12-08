-- Competitive notes publication is separate from private editorial review.
CREATE TABLE public.teacher_competitive_notes (
 review_id uuid PRIMARY KEY REFERENCES public.teacher_v2_material_reviews(id),
 exam_id text NOT NULL CHECK (exam_id IN ('htet','ctet','ugc-net-political-science','ugc-net-education','upsc-hpsc','teacher-recruitment','railways','ssc','state-pcs','banking','haryana-cet')),
 subject text NOT NULL, chapter text NOT NULL, title text NOT NULL, notes text NOT NULL,
 published boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.teacher_competitive_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.teacher_competitive_notes FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.teacher_competitive_notes TO anon,authenticated;
GRANT INSERT(review_id,exam_id,subject,chapter,title,notes,published),UPDATE(published) ON public.teacher_competitive_notes TO authenticated;
CREATE POLICY competitive_notes_public_read ON public.teacher_competitive_notes FOR SELECT TO anon USING (published);
CREATE POLICY competitive_notes_auth_read ON public.teacher_competitive_notes FOR SELECT TO authenticated USING (published OR coalesce(public.is_super_admin(),false));
CREATE POLICY competitive_notes_admin_insert ON public.teacher_competitive_notes FOR INSERT TO authenticated WITH CHECK (
 auth.uid() IS NOT NULL AND coalesce(public.is_super_admin(),false) AND EXISTS (
 SELECT 1 FROM public.teacher_v2_material_reviews r WHERE r.id=review_id AND r.status='approved'
 AND r.class_level='exam:'||teacher_competitive_notes.exam_id AND r.subject=teacher_competitive_notes.subject
 AND r.chapter=teacher_competitive_notes.chapter AND r.title=teacher_competitive_notes.title AND r.notes=teacher_competitive_notes.notes
 ));
CREATE POLICY competitive_notes_admin_toggle ON public.teacher_competitive_notes FOR UPDATE TO authenticated
 USING (auth.uid() IS NOT NULL AND coalesce(public.is_super_admin(),false))
 WITH CHECK (auth.uid() IS NOT NULL AND coalesce(public.is_super_admin(),false) AND (NOT published OR EXISTS (
 SELECT 1 FROM public.teacher_v2_material_reviews r WHERE r.id=review_id AND r.status='approved'
 AND r.class_level='exam:'||teacher_competitive_notes.exam_id AND r.subject=teacher_competitive_notes.subject
 AND r.chapter=teacher_competitive_notes.chapter AND r.title=teacher_competitive_notes.title AND r.notes=teacher_competitive_notes.notes
 )));
CREATE INDEX teacher_competitive_notes_exam_public_idx ON public.teacher_competitive_notes(exam_id,created_at DESC) WHERE published;
