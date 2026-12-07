-- REVIEW ONLY: private assessment drafts; no access to live tests or answer keys.
BEGIN;
CREATE TABLE public.teacher_v2_assessment_drafts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 author_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.teacher_profiles(user_id) ON DELETE CASCADE,
 class_level text NOT NULL CHECK (class_level IN ('6','7','8','9','10','11','12')),
 subject text NOT NULL,
 payload jsonb NOT NULL CHECK (jsonb_typeof(payload)='object' AND octet_length(payload::text)<=1000000),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX teacher_assessment_drafts_author ON public.teacher_v2_assessment_drafts(author_id,created_at DESC);
ALTER TABLE public.teacher_v2_assessment_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.teacher_v2_assessment_drafts FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,DELETE ON public.teacher_v2_assessment_drafts TO authenticated;
GRANT INSERT(class_level,subject,payload),UPDATE(payload) ON public.teacher_v2_assessment_drafts TO authenticated;
CREATE POLICY assessment_draft_read ON public.teacher_v2_assessment_drafts FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL AND author_id=auth.uid() AND (public.teacher_v2_beta_capabilities()->>'registration')='true' AND (public.teacher_v2_beta_capabilities()->>'advanced')='true' AND public.teacher_v2_has_active_assignment(class_level,subject,'assessment.draft'));
CREATE POLICY assessment_draft_insert ON public.teacher_v2_assessment_drafts FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL AND author_id=auth.uid() AND (public.teacher_v2_beta_capabilities()->>'registration')='true' AND (public.teacher_v2_beta_capabilities()->>'advanced')='true' AND public.teacher_v2_has_active_assignment(class_level,subject,'assessment.draft'));
CREATE POLICY assessment_draft_edit ON public.teacher_v2_assessment_drafts FOR UPDATE TO authenticated USING (auth.uid() IS NOT NULL AND author_id=auth.uid() AND (public.teacher_v2_beta_capabilities()->>'registration')='true' AND (public.teacher_v2_beta_capabilities()->>'advanced')='true' AND public.teacher_v2_has_active_assignment(class_level,subject,'assessment.draft')) WITH CHECK (auth.uid() IS NOT NULL AND author_id=auth.uid() AND (public.teacher_v2_beta_capabilities()->>'registration')='true' AND (public.teacher_v2_beta_capabilities()->>'advanced')='true' AND public.teacher_v2_has_active_assignment(class_level,subject,'assessment.draft'));
CREATE POLICY assessment_draft_delete ON public.teacher_v2_assessment_drafts FOR DELETE TO authenticated USING (auth.uid() IS NOT NULL AND author_id=auth.uid() AND (public.teacher_v2_beta_capabilities()->>'registration')='true' AND (public.teacher_v2_beta_capabilities()->>'advanced')='true' AND public.teacher_v2_has_active_assignment(class_level,subject,'assessment.draft'));
COMMIT;
