-- Isolated QR storage foundation. No public access or automatic consent.
-- No changes to existing records; no endpoints or service-role grants.
BEGIN;
CREATE TABLE private.ksol_result_public_verification (
  attempt_id uuid NOT NULL REFERENCES private.ksol_result_release(attempt_id) ON DELETE CASCADE,
  result_version integer NOT NULL CHECK (result_version > 0),
  artifact_sha256 text NOT NULL CHECK (artifact_sha256 ~ '^[0-9a-f]{64}$'),
  token_sha256 text PRIMARY KEY CHECK (token_sha256 ~ '^[0-9a-f]{64}$'),
  student_name text NOT NULL CHECK (length(btrim(student_name)) BETWEEN 1 AND 300),
  examinations jsonb NOT NULL CHECK (jsonb_typeof(examinations)='array' AND jsonb_array_length(examinations) BETWEEN 1 AND 5),
  report_reference text NOT NULL CHECK (report_reference ~ '^[0-9]{20}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(attempt_id,result_version)
);
ALTER TABLE private.ksol_result_public_verification ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.ksol_result_public_verification FROM PUBLIC,anon,authenticated,service_role;
-- No direct service-role table access; reviewed narrow RPCs are required.

CREATE TABLE private.ksol_result_public_authorization (
  token_sha256 text PRIMARY KEY REFERENCES private.ksol_result_public_verification(token_sha256) ON DELETE CASCADE,
  authorized_by uuid NOT NULL,
  authorization_kind text NOT NULL CHECK (authorization_kind IN ('verified_adult','verified_guardian')),
  -- Opaque reference to independently verified consent evidence; no identity documents here.
  evidence_reference text NOT NULL CHECK (length(btrim(evidence_reference)) BETWEEN 1 AND 200),
  authorized_at timestamptz NOT NULL DEFAULT now(),
  withdrawn_at timestamptz CHECK (withdrawn_at IS NULL OR withdrawn_at >= authorized_at)
);
ALTER TABLE private.ksol_result_public_authorization ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.ksol_result_public_authorization FROM PUBLIC,anon,authenticated,service_role;

COMMIT;
