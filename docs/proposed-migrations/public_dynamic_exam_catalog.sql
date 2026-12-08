-- Public read-only exam names and active IDs; no teacher identity or grants are exposed.
GRANT SELECT(scope_key,label,active) ON public.teacher_exam_master TO anon;
CREATE POLICY teacher_exam_master_public_active ON public.teacher_exam_master FOR SELECT TO anon USING (active);
