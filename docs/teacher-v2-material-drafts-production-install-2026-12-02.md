# Production Teacher Material Draft installation — 2026-12-02

Production migration `teacher_v2_material_drafts_disabled_install` succeeded. Preview untouched. Material authoring remains OFF.

Post-install catalog verified: RLS enabled; four policies; anonymous SELECT denied; authenticated SELECT granted subject to RLS; author_id and class_level UPDATE denied; exact own-assignment RPC executable by authenticated. No real-account or positive/negative actor runtime validation yet. Do not turn on authoring until runtime verification and dashboard integration. No existing presentation policies changed.

## Executed SQL (historical record, do not rerun)

```sql
-- Historical record of applied disabled installation. Production uses ksol_presentations, not study_material_items.
-- Teacher-authored metadata drafts are isolated from the live presentation catalogue.
-- No upload, publication, student access or change to existing presentation policies.
BEGIN;
DO $check$ BEGIN
 IF (SELECT enabled FROM private.teacher_beta_features WHERE feature='material_authoring') IS DISTINCT FROM false THEN
   RAISE EXCEPTION 'Material authoring must remain disabled during installation';
 END IF;
 IF has_function_privilege('anon','public.teacher_v2_has_active_assignment(text,text,text)','EXECUTE') THEN
   RAISE EXCEPTION 'Anonymous assignment function access unexpected';
 END IF;
END $check$;
-- Existing function is owner-scoped, checks auth.uid(), approved status, and exact active assignment.
GRANT EXECUTE ON FUNCTION public.teacher_v2_has_active_assignment(text,text,text) TO authenticated;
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
REVOKE ALL ON public.teacher_v2_material_drafts FROM PUBLIC,anon,authenticated,service_role;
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

```
