-- Candidate only: not packaged into production migrations and not yet activated.
-- Service-role-only storage/lookup primitives; public Edge route and verified consent workflow are separate.
BEGIN;
CREATE TABLE private.ksol_result_public_verification (
  attempt_id uuid NOT NULL REFERENCES private.ksol_result_release(attempt_id),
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
-- Immutable snapshot: service role may insert but cannot update/delete records through its normal grants.
GRANT SELECT,INSERT ON private.ksol_result_public_verification TO service_role;

CREATE TABLE private.ksol_result_public_authorization (
  token_sha256 text PRIMARY KEY REFERENCES private.ksol_result_public_verification(token_sha256),
  authorized_by uuid NOT NULL,
  authorization_kind text NOT NULL CHECK (authorization_kind IN ('verified_adult','verified_guardian')),
  -- Opaque reference to independently verified consent evidence; no identity documents here.
  evidence_reference text NOT NULL CHECK (length(btrim(evidence_reference)) BETWEEN 1 AND 200),
  authorized_at timestamptz NOT NULL DEFAULT now(),
  withdrawn_at timestamptz CHECK (withdrawn_at IS NULL OR withdrawn_at >= authorized_at)
);
ALTER TABLE private.ksol_result_public_authorization ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.ksol_result_public_authorization FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT ON private.ksol_result_public_authorization TO service_role;
GRANT UPDATE(withdrawn_at) ON private.ksol_result_public_authorization TO service_role;

-- Only a trusted Edge handler may call this with a SHA-256 digest of a random token.
-- The handler must enforce request size, rate limits and no-store. No public grants here.
CREATE FUNCTION public.ksol_result_public_lookup_server(p_token_sha256 text,p_pdf_sha256 text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=''
AS $$
DECLARE
  v_row private.ksol_result_public_verification%ROWTYPE;
  v_rows jsonb;
BEGIN
  IF p_token_sha256 IS NULL OR p_token_sha256 !~ '^[0-9a-f]{64}$'
     OR (p_pdf_sha256 IS NOT NULL AND p_pdf_sha256 !~ '^[0-9a-f]{64}$') THEN
    RETURN NULL;
  END IF;
  SELECT v.* INTO v_row
  FROM private.ksol_result_public_verification v
  JOIN private.ksol_result_public_authorization c ON c.token_sha256=v.token_sha256
  JOIN private.ksol_result_release r ON r.attempt_id=v.attempt_id
    AND r.result_version=v.result_version AND r.artifact_sha256=v.artifact_sha256
  WHERE v.token_sha256=p_token_sha256 AND c.withdrawn_at IS NULL
    AND r.state='released' AND r.released_at IS NOT NULL
    AND public.student_account_is_eligible(r.recipient_id) IS TRUE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  -- Strict field projection; never return raw stored snapshot or internal IDs.
  IF EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(v_row.examinations) AS e(value)
      WHERE jsonb_typeof(value) IS DISTINCT FROM 'object'
      OR jsonb_typeof(value->'title') IS DISTINCT FROM 'string'
      OR jsonb_typeof(value->'submittedAt') IS DISTINCT FROM 'string'
      OR jsonb_typeof(value->'score') IS DISTINCT FROM 'number'
      OR jsonb_typeof(value->'totalMarks') IS DISTINCT FROM 'number'
      OR jsonb_typeof(value->'percentage') IS DISTINCT FROM 'number') THEN
    RETURN NULL;
  END IF;
  SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'title',value->'title','submittedAt',value->'submittedAt',
    'score',value->'score','totalMarks',value->'totalMarks','percentage',value->'percentage'
  ) ORDER BY ordinal) INTO v_rows
  FROM pg_catalog.jsonb_array_elements(v_row.examinations) WITH ORDINALITY AS e(value,ordinal);
  RETURN pg_catalog.jsonb_build_object(
    'status','verified','studentName',v_row.student_name,
    'examinations',v_rows,'reportReference',v_row.report_reference,
    'pdfMatches',CASE WHEN p_pdf_sha256 IS NULL THEN NULL ELSE p_pdf_sha256=v_row.artifact_sha256 END
  );
END;
$$;
REVOKE ALL ON FUNCTION public.ksol_result_public_lookup_server(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ksol_result_public_lookup_server(text,text) TO service_role;
COMMIT;
-- Before production: enforce immutable generation/approval binding and verified authorization,
-- confirm service-role privileges, RLS, retention/withdrawal policy, rate-limited Edge adapter,
-- and synthetic consent, revoked version, altered PDF, cross-account, malformed token tests.
-- Do not run this candidate automatically.
