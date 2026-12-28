# Universal email signup v2: database finalizer contract

Status: design candidate only. Not a migration, not applied, not deployed. This contract intentionally does not guess production table/column names or replace existing RPCs. Inspect the live schema, triggers, grants and legacy finalizer before implementing a migration.

## Required invariant

A single-use, purpose-bound server proof authorizes one newly created student identity and its profile. No browser may call the privileged finalizer or select an existing UID. Email matching must never merge identities. A confirmed auth email alone is not a v2 proof. Existing student verification is a separate flow.

## Proof lifecycle

1. Issue an opaque random proof identifier after a successful universal_signup_v2 OTP check. Store only a hash if the identifier is a bearer secret. The client must not receive privileged database access.
2. Bind proof to normalized email, exact purpose, expiry, and one eventual auth UID. Limit attempts and sends. Do not log codes, passwords or raw tokens.
3. OTP verification and durable proof issuance must be atomic. Concurrent checks for the same OTP must not produce multiple usable proofs.
4. Account creation is server-side. Existing email conflicts return a generic result; do not link or update the existing account. Keep recovery and legacy signup purposes separate.
5. If account creation succeeds but finalization fails, do not approve, expose a usable student session, or delete an existing identity. A server-owned reconciliation path must recover the same newly created UID and proof without accepting a fresh client-chosen UID.
6. Do not consume the only proof irreversibly before a durable retry record exists. The current isolated orchestrator is not sufficient for retry until this requirement is implemented.

## Finalization transaction (logical pseudocode, not executable SQL)

BEGIN;
- Lock the server-owned proof row FOR UPDATE.
- Reject missing, expired, revoked, wrong-purpose or mismatched-email proof.
- Verify auth.users contains the exact newly created UID, normalized verified email and trusted signup source. Reject staff, disabled, deleted, pre-existing or differently bound identities.
- If proof is already finalized for the same UID, return the recorded result without repeating writes. If bound to another UID, reject.
- Lock the target profile/identity rows. Reject any pre-existing ownership conflict; never update an unrelated student.
- Re-read trusted category configuration and validate category, required profile fields and consent. Do not use raw_user_meta_data as authorization.
- Insert the new student profile and category details using existing reviewed schema. Keep UID stable. Record consent, source and verification method only in appropriate trusted storage.
- Mark proof finalized for this exact UID and record the result in the same transaction.
COMMIT;

On any failure: ROLLBACK. Do not expose raw database errors. Use fixed search_path and explicit object qualification if a privileged RPC is necessary. Revoke public, anon and authenticated execution; grant only the exact server role after independent review. Prefer private schema and least privilege. Confirm existing auth trigger behavior and RLS; do not create a second profile or silently change approval status.

## Deployment gates

- Confirm actual production schema, auth triggers, finalizer behavior, unique indexes and profile approval rules read-only.
- Isolated preview project or local Supabase: test concurrent OTP checks, concurrent finalization, expired/replayed proof, wrong purpose/email/UID, existing account collision, staff and blocked account rejection, rollback after injected failure and retry.
- Test Google and legacy login, student test/result ownership, mobile clients, RLS and security advisors.
- Keep universal_signup disabled until the database proof lifecycle and finalizer pass independently. Never change production or remove legacy forms in this design step.
- Obtain release approval before production deployment. Keep rollback and reconciliation instructions with the migration.

## Known blocker

The current review-only JavaScript consumes a proof before account creation and has no durable retry adapter. Its comment promising retry is a requirement, not implemented behavior. Do not wire or deploy it until a transaction-backed proof ledger and reconciliation design exist.
