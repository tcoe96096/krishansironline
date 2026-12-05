-- REVIEW ONLY. Not applied. Production uses ksol_presentations, not study_material_items.
-- Teacher-authored metadata drafts are isolated from the live presentation catalogue.
-- No upload, publication, student access or change to existing presentation policies.
BEGIN;
CREATE TABLE public.teacher_v2_material_drafts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 author_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.teacher_profiles(user_id),
 class_level text NOT NULL,
 subject text NOT NULL,
 chapter text NOT NULL CHECK (char_length(btrim(chapter)) BETWEEN 1 AND 160),
 title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
 notes text NOT NULL DEFAULT '' CHECK (char_length(notes)<=20000),
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.teacher_v2_material_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.teacher_v2_material_drafts FROM PUBLIC,anon,authenticated;
GRANT SELECT, DELETE ON public.teacher_v2_material_drafts TO authenticated;
GRANT INSERT (class_level,subject,chapter,title,notes), UPDATE(chapter,title,notes) ON public.teacher_v2_material_drafts TO authenticated;
CREATE POLICY teacher_material_own_select ON public.teacher_v2_material_drafts FOR SELECT TO authenticated
 USING (author_id=auth.uid()
 AND (public.teacher_v2_beta_capabilities()->>'registration')='true'
 AND (public.teacher_v2_beta_capabilities()->>'materials')='true'
 AND public.teacher_v2_has_active_assignment(class_level,subject,'materials.draft'));
CREATE POLICY teacher_material_own_insert ON public.teacher_v2_material_drafts FOR INSERT TO authenticated
 WITH CHECK (author_id=auth.uid()
 AND (public.teacher_v2_beta_capabilities()->>'registration')='true'
 AND (public.teacher_v2_beta_capabilities()->>'materials')='true'
 AND public.teacher_v2_has_active_assignment(class_level,subject,'materials.draft'));
CREATE POLICY teacher_material_own_update ON public.teacher_v2_material_drafts FOR UPDATE TO authenticated
 USING (author_id=auth.uid()
 AND (public.teacher_v2_beta_capabilities()->>'registration')='true'
 AND (public.teacher_v2_beta_capabilities()->>'materials')='true'
 AND public.teacher_v2_has_active_assignment(class_level,subject,'materials.draft'))
 WITH CHECK (author_id=auth.uid()
 AND (public.teacher_v2_beta_capabilities()->>'registration')='true'
 AND (public.teacher_v2_beta_capabilities()->>'materials')='true'
 AND public.teacher_v2_has_active_assignment(class_level,subject,'materials.draft'));
CREATE POLICY teacher_material_own_delete ON public.teacher_v2_material_drafts FOR DELETE TO authenticated
 USING (author_id=auth.uid()
 AND (public.teacher_v2_beta_capabilities()->>'registration')='true'
 AND (public.teacher_v2_beta_capabilities()->>'materials')='true'
 AND public.teacher_v2_has_active_assignment(class_level,subject,'materials.draft'));
COMMIT;
-- Before activation: verify function EXECUTE privileges, schema compatibility and
-- owner/other teacher/unassigned/suspended/feature-off/anon runtime denial.
-- Separate reviewed workflow required for submissions, files and Admin publication.
