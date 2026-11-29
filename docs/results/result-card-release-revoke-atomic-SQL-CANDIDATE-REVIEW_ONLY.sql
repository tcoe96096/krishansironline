-- KSOL Result Card — atomic release/revoke contract (REVIEW ONLY).
-- ALL LINES ARE COMMENTS. NOT A MIGRATION. NO EXECUTABLE DDL OR DML.
-- Names, types, keys and privileges must be reconciled against the CURRENT
-- Production and Preview catalogs before a separate executable proposal.
--
-- Proposed logical state (NOT confirmed to exist):
-- private.result_release_state:
--   attempt_id UUID PK, referencing verified public.test_attempts(id)
--   current_version positive INTEGER
--   state ENUM-like CHECK in ('approved','released','revoked')
--   released_at, revoked_at, updated_at TIMESTAMPTZ
--   immutable recipient identity and private PDF object version/digest binding
--
-- Proposed idempotency ledger (NOT confirmed to exist):
-- private.result_release_requests:
--   actor_id UUID NOT NULL (from auth.uid(), never request body)
--   operation TEXT CHECK in ('release','revoke')
--   request_key UUID NOT NULL
--   attempt_id UUID NOT NULL
--   expected_version INTEGER CHECK > 0
--   payload_digest CHAR(64) NOT NULL with exact lowercase hex validation
--   outcome JSONB NOT NULL (canonical persisted response; redact secrets)
--   UNIQUE (actor_id, operation, request_key)
--   For same actor/action/key: identical canonical payload, attempt, version
--   and digest -> return stored outcome; any mismatch -> conflict, no mutation.
--   Digest must bind operation, target, version and all meaningful payload fields.
--
-- Proposed append-only private audit (NOT confirmed to exist):
-- private.result_release_audit:
--   event_id immutable unique key
--   actor_id, attempt_id, recipient binding, result_version
--   operation, previous_state, next_state, request_key_hash, happened_at
--   Audit writes only inside trusted transition transaction.
--   Deny browser INSERT/UPDATE/DELETE/TRUNCATE; protect against privileged
--   mutation by ownership and separately audited operational procedures.
--   No cascade deletion of immutable release/revocation history.
--
-- Transaction contract (PSEUDOCODE ONLY, no SQL to execute):
--  1. Bind actor from authenticated server session; reject NULL/expired.
--  2. Resolve separately delegated server-owned publisher permission and
--     permitted result scope. Super-admin status alone must not imply
--     unrestricted private document access or delivery.
--  3. Reject malformed request UUID, target, expected version, action,
--     canonical digest and recipient mismatch BEFORE mutation.
--  4. BEGIN transaction and lock the canonical target result FOR UPDATE.
--  5. Read the idempotency ledger under UNIQUE(actor,operation,key), with
--     conflict serialization and rechecking the existing committed row.
--     Never interpret unique violation as successful replay by itself.
--  6. For existing key: compare ALL canonical fields and return stored
--     outcome only on exact match; otherwise fail with conflict.
--  7. For new key: reject missing target, stale version, inactive recipient,
--     invalid assignment or state transition. Allowed: approved -> released;
--     released -> revoked. No automatic resend or rollback of audit.
--  8. Update state/version binding; insert immutable audit event and
--     idempotency outcome in SAME database transaction; COMMIT atomically.
--  9. If any step fails, ROLLBACK; do not dispatch notification or PDF.
-- 10. Storage object bytes are outside the PostgreSQL transaction. Confirm
--     immutable private PDF object exists, content SHA-256 matches manifest,
--     and release cannot reference a missing/modified object.
--
-- Proposed grants/RLS (NOT executable):
--   Private state, idempotency and audit: no PUBLIC/anon/authenticated
--   direct SELECT/INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER.
--   Apply RLS and FORCE RLS only after verified owner/definer compatibility.
--   SECURITY DEFINER, if required: restricted non-login owner, fixed
--   search_path, schema-qualified objects, explicit EXECUTE grants, internal
--   auth.uid()/role/scope checks; verify inherited grants and role memberships.
--   Student read: authenticated exact active recipient, released, current
--   version, not revoked/withdrawn, private object only; recheck per request.
--   Revoke must block new view/print/download; no public or long-lived signed
--   URLs. Reauthorize after fetching bytes and before response; note the
--   residual time-of-check/time-of-use race requires architectural review.
--
-- MANDATORY PRECONDITIONS: verify live catalog, backup provenance, successful
-- Supabase-compatible isolated restore (auth, RLS, grants, FKs, storage bytes),
-- real distinct-JWT negative/concurrent tests, source-specific rollback plan,
-- approved migration ordering, reviewed CI at exact SHA, explicit owner signoff.
-- Additional spend strictly INR 0; never activate unverified billable quota.
-- No SQL execution, DB writes, merge, deployment, publish, or delivery.


-- REVIEW_ONLY: isolated proposed schema, NOT a migration.
-- Deliberate execution guard. Remove only in separately approved migration.
DO $$ BEGIN RAISE EXCEPTION 'REVIEW_ONLY: execution prohibited'; END $$;
BEGIN;
CREATE SCHEMA result_review_private;
REVOKE ALL ON SCHEMA result_review_private FROM PUBLIC, anon, authenticated;
CREATE TABLE result_review_private.release_state (
 attempt_id uuid PRIMARY KEY,
 recipient_id uuid NOT NULL,
 version integer NOT NULL CHECK (version > 0),
 state text NOT NULL CHECK (state IN ('approved','released','revoked')),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE result_review_private.publisher_scope (
 actor_id uuid NOT NULL,
 attempt_id uuid NOT NULL REFERENCES result_review_private.release_state(attempt_id),
 PRIMARY KEY(actor_id,attempt_id)
);
CREATE TABLE result_review_private.transition_audit (
 event_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 attempt_id uuid NOT NULL,
 actor_id uuid NOT NULL,
 version integer NOT NULL,
 previous_state text NOT NULL,
 next_state text NOT NULL,
 happened_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE result_review_private.release_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE result_review_private.publisher_scope ENABLE ROW LEVEL SECURITY;
ALTER TABLE result_review_private.transition_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA result_review_private FROM PUBLIC, anon, authenticated;
-- No client policies: default deny. No public RPC or EXECUTE grant yet.
-- Proposed internal transaction primitive; invoker must have trusted privileges.
CREATE FUNCTION result_review_private.transition(p_attempt uuid,p_version integer,p_action text)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $fn$
DECLARE
 actor uuid := auth.uid();
 old_state text;
 next_state text;
BEGIN
 IF actor IS NULL OR p_attempt IS NULL OR p_version IS NULL OR p_version <= 0
 OR p_action IS NULL OR p_action NOT IN ('release','revoke') THEN
 RAISE EXCEPTION 'denied' USING ERRCODE='42501';
 END IF;
 PERFORM 1 FROM result_review_private.publisher_scope
 WHERE actor_id=actor AND attempt_id=p_attempt FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'denied' USING ERRCODE='42501'; END IF;
 SELECT state INTO old_state FROM result_review_private.release_state
 WHERE attempt_id=p_attempt AND version=p_version FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'denied' USING ERRCODE='42501'; END IF;
 next_state := CASE WHEN p_action='release' AND old_state='approved' THEN 'released'
 WHEN p_action='revoke' AND old_state='released' THEN 'revoked' ELSE NULL END;
 IF next_state IS NULL THEN RAISE EXCEPTION 'denied' USING ERRCODE='42501'; END IF;
 UPDATE result_review_private.release_state SET state=next_state,updated_at=now()
 WHERE attempt_id=p_attempt;
 INSERT INTO result_review_private.transition_audit(attempt_id,actor_id,version,previous_state,next_state)
 VALUES(p_attempt,actor,p_version,old_state,next_state);
END;
$fn$;
REVOKE ALL ON FUNCTION result_review_private.transition(uuid,integer,text) FROM PUBLIC, anon, authenticated;
-- Deliberately no grants or external entry point.
-- Pending: canonical FK and eligibility, immutable object manifest, idempotency,
-- restricted owner, authenticated gateway, actual catalog reconciliation and tests.
ROLLBACK;
