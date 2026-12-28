# Existing student email verification — integration review
Status: candidate only. No deployment or production migration.

## Boundary
The browser supplies a valid session token, UUID request ID and six-digit code. It never supplies the owner or destination as authority. A trusted Edge adapter validates the JWT using current server-side auth, resolves the owner and confirmed destination from trusted storage, checks recent authentication, and rechecks eligibility at mutation time. Do not trust client metadata or browser-provided role.

## Required database transaction
1. Lock the verification record and student eligibility row in a consistent order.
2. Check purpose existing_student_email_v1, exact owner UID, current destination, request ID, expiry, attempt budget and keyed OTP MAC.
3. If already completed for the same owner and request, return idempotent success without applying another mutation.
4. On invalid OTP, atomically increment attempts and revoke at limit. Return generic failure.
5. On valid OTP, atomically mark proof consumed and record a method-specific verification event for the original UID.
6. Never insert or merge auth.users or student_profiles. Never change password, role, account status, test attempts or results.
7. Recheck destination version under lock. If changed after issuance, revoke and require a fresh proof.
8. Commit before returning success. A retry after a network failure reads the durable completed state.
9. Record timestamps and purpose, not raw codes, passwords, tokens or unmasked email in application logs.

## Issuance and delivery
- Generate code with a cryptographically secure random generator; use a server-side keyed MAC with rotation version.
- Apply per-owner, destination and network rate limits plus resend cooldown.
- Persist issuance before delivery. Use an outbox or equivalent idempotent delivery record. A provider retry must not mint a new proof for the same request.
- Delivery failure returns a generic response; do not reveal whether an email is registered to an unauthenticated caller.
- Separate recovery, signup and existing-account verification purposes and keys/derivation domains.

## Release gates
- Inspect existing verification storage and RPC signatures before any migration.
- Add isolated private schema or verified equivalent; revoke public, anon and authenticated access.
- Local transaction tests: simultaneous valid attempts, simultaneous wrong attempts, expiry boundary, destination change, rollback and lost response.
- Test an existing student with prior test results; compare UID and counts before and after.
- Test mobile UI and recent-auth expiration.
- Deploy preview only after integration tests and security review. Production activation remains separately gated.
