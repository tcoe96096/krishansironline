# KSO universal registration and legacy verification — implementation plan

Status: design/review only. No production activation or legacy removal.
Owner direction: universal learner registration; retire legacy forms only after replacement works. Preserve existing accounts and academic data.

## 1. Verified baseline
- Universal Google registration form already supports category-specific fields.
- Email form can send a schema_version:2 profile, but legacy email Edge validates school-only fields and guardian authorization.
- Existing email finalizer approves only eligible school accounts; do not relax it in place.
- Existing legacy Google linking preserves the authenticated user ID and confirms server verification.
- Historical email confirmation alone is not evidence of KSO purpose-bound OTP.
- Existing release contract requires a website password, preserves valid existing passwords, and prohibits automatic merging.

## 2. Target contract
New registration: Google or server-verified signup email OTP; same universal profile, category configuration, consent, password policy and approval rules.
Existing accounts: owner-authenticated verification with Google identity linking or purpose-bound email OTP. Retain original auth UID and all linked academic records. Never create a replacement account for migration.
School minors: require configured guardian contact; do not treat self-attestation as verified guardianship. Non-school adult learners: validate category-specific contact policy, not unconditional guardian flag.
Verification status must be server-derived, durable and distinct from email_confirmed_at. Keep staff/admin, deleted, suspended and rejected account protections.

## 3. Proposed implementation sequence (not implemented)
A. Define admin-controlled learner categories and category-specific required fields. Validate the same schema server-side for both methods.
B. Design a separate versioned universal email signup Edge/RPC path. Do not modify the legacy school finalizer until rollback and migration are reviewed. Preserve source and consent metadata; create/finalize with compensating cleanup and safe logging.
C. Design an owner-bound existing-account email verification purpose. Require authenticated session and recent reauthentication; send OTP only to a server-selected, permitted address; verify purpose, expiry, one-time consumption, rate limits and owner binding. Never link or merge an account by matching email alone. Conflicting identities go to recovery/support.
D. Extend existing Google verification status to a server-side unified verification decision. Google linking must remain owner-bound. Keep valid passwords; require secure password setup only when missing.
E. Update App/AuthModal/dashboard and protected server/RLS routes only after enumerating Google-only guards. Keep genuine Google-specific checks. Preserve teacher/admin auth.
F. Add web and Android/iOS compatibility, explicit account recovery, and tests for invalid, expired, reused, wrong-purpose OTP and wrong owner. Test results and test attempts remain on same UID.
G. Feature-flag preview, test on isolated environment, then owner approval. Disable legacy registration entry points only after universal path passes acceptance and rollback is documented. Do not delete existing students or historical records.

## 4. Acceptance matrix
- School learner + Google/email: equivalent required fields and configured approval.
- Competitive/college/other learner + Google/email: equivalent category validation; no school class/roll requirement unless configured.
- Existing verified student with valid password: no repeat verification.
- Existing unverified account: verify original account, retain UID and results.
- Existing verified Google without password: secure owner-bound password setup.
- Existing email confirmation without KSO OTP proof: not silently accepted as KSO OTP.
- Duplicate Google/email identity, wrong account, disabled/deleted/staff: reject safely; no merge or reactivation.
- OTP expiry, replay, wrong purpose, wrong session owner, concurrent requests: reject safely.
- Legacy forms: hidden/removed only after replacement passes preview and production cutover approval.

## 5. Blockers and release controls
Preview Supabase was observed inactive; no live OTP or migration testing possible in that environment until authorized availability is restored.
No new paid service or production changes without explicit approval. No destructive SQL. No blanket removal of RLS/authorization.
Source tests are supplemental; actual integration, browser, database, edge, RLS and mobile tests are required.
