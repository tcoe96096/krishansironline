-- Additive review candidate; no automatic database application.
-- Preserve existing PPT originals, slides, publication status and policies.
BEGIN;
SET LOCAL lock_timeout='5s';
ALTER TABLE public.ksol_presentations
  ADD COLUMN source_format text NOT NULL DEFAULT 'pptx'
    CHECK (source_format IN ('pptx','pdf','docx'));
UPDATE storage.buckets
SET allowed_mime_types = ARRAY[
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
]::text[]
WHERE id='ksol-ppt-originals' AND public=false;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id='ksol-ppt-originals' AND public=false
 AND 'application/pdf'=ANY(allowed_mime_types)
 AND 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'=ANY(allowed_mime_types)) THEN
 RAISE EXCEPTION 'Expected private originals bucket not found';
 END IF;
END $$;
CREATE POLICY "Explicitly enabled PDF or Word original download"
ON storage.objects FOR SELECT TO anon, authenticated
USING (bucket_id='ksol-ppt-originals' AND EXISTS (
  SELECT 1 FROM public.ksol_presentations p
  WHERE p.published AND p.status='ready' AND p.allow_download
  AND p.source_format IN ('pdf','docx')
  AND storage.objects.name=p.id::text || '/source.' || p.source_format
));
COMMIT;
