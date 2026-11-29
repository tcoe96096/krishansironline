-- Additive activation candidate. Existing uploads remain drafts by default.
-- Apply only with explicit authorization for the target database.
BEGIN;
SET LOCAL lock_timeout='5s';
ALTER TABLE public.ksol_presentations
  ADD COLUMN auto_publish boolean NOT NULL DEFAULT false;
COMMIT;
