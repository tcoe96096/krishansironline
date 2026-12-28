# Unified student authentication — owner-approved functional contract
Date: 2026-12-14
Status: REVIEW ONLY / NO PRODUCTION AUTH RELEASE. This document supersedes earlier conflicting student UX proposals, not deployed security controls.

## Required behavior
- Preserve the existing Universal Registration Form and learner categories controlled by admin. Google verified identity OR genuine, server-verified email OTP is sufficient account verification, with distinct method labels.
- All new and existing eligible students must have a website password. Existing valid password is retained; never force an unnecessary reset. Unknown password status is not proof that a password exists. Password setup must be authenticated, owner-bound and protected against account takeover.
- Existing approved students lacking reliable verification complete one-time verification on the same account at next login. A historical email-confirmed flag alone is not evidence of KSOL OTP completion. Verified accounts do not repeat routine verification.
- Check missing required profile information at the same onboarding step; retain account IDs, results, attempts, scorecards and existing category preferences. No duplicate accounts or automatic merges based solely on matching email.
- Normal subsequent login supports email + password or Google. Routine login NEVER sends or requires an OTP. Email/mobile + password signs in directly; Google login uses the existing Google authentication and direct verified identity. Registration and one-time existing-account verification use OTP only when Google verification is not used. Forgot Password uses a separate recovery OTP. No routine login, test access or dashboard navigation may trigger OTP. Email changes, if separately supported, require their own reviewed authorization and are not part of this rollout.
- Auto approval only after actual server-verified identity and validated required profile; disabled, deleted, banned and staff accounts must not be promoted or reactivated by registration. Respect guardian-contact requirements without representing self-attestation as proven guardianship; WhatsApp opt-in remains optional and revocable.
- Keep teacher/admin authentication unchanged. Free plan, Brevo and Google only; no new paid service, credential exposure, destructive SQL or unverified release.

## Confirmed integration gaps
- src/App.tsx and src/components/AuthModal.tsx have legacy Google-only presentation gates.
- public.start_test_attempt and private profile/target-exam/WhatsApp functions currently contain Google-specific authorization. Genuine Google-only registration guards must remain Google-specific; other features require separate authorization review. No blanket replacement or removal of security checks.
- GoogleStudentRegistration.tsx has existing owner-bound password-status and password-setup flow. Existing accounts may have an optional continuation; required onboarding must be reviewed across routes and mobile clients, not only this screen.
- Existing review candidates are not applied to production and are not a completed implementation. No new backend release until independent security verification, safe OTP transition, and release approval.
- Last observed aggregate: 24 active approved nonstaff students, 12 with verified Google identity; 12 without. All 24 had an email confirmation timestamp, not proof of the new verification method.

## Release acceptance cases
1. Existing verified student with existing password: normal sign-in, no repeated prompt.
2. Existing verified Google account without password: owner-bound password setup, then password sign-in.
3. Existing unverified student: successful verification of original account plus missing details; existing results preserved.
4. New Google and new email users: required details, password, correct approval state, own dashboard/test/result access.
5. Invalid, expired, reused or wrong-purpose OTP; wrong identity; banned/deleted/staff accounts: reject safely; no privilege escalation.
6. Password recovery and sensitive account changes: separate authorization, appropriate reauthentication, no credential leaks or account enumeration.
7. Verify RLS, server-side access, database and Edge compatibility, web/Android/iOS, and rollback preserving all accounts.
8. Remove obsolete student-only UX paths only after production verification of their replacement; retain existing backend security controls until independently approved equivalents exist.

## Explicit OTP matrix (owner clarification, 2026-12-28)
| Flow | Method | OTP behavior |
|---|---|---|
| New email registration | Email + password | One-time signup verification |
| New Google registration | Existing Google flow | No email OTP if Google verification succeeds |
| Existing unverified student | Existing account + email OTP or Google | One-time verification, same UID |
| Routine password login | Mobile/email + password | Never send or require OTP |
| Routine Google login | Existing Google sign-in | No separate email OTP |
| Forgot password | Separate recovery flow | Recovery OTP required |
| Normal dashboard/test navigation | Existing authenticated session | No OTP |

Do not conflate registration verification with routine authentication. A verified Google identity must be confirmed server-side under existing ownership rules. Never remove the current Google flow or its backend guards without an independently reviewed equivalent. Do not merge accounts based on email. A valid existing password is retained.

No production activation or execution instructions are contained here.

## Preview implementation checkpoint (2026-12-28)
- AuthModal routine password sign-in calls existing signInWithMobile and closes successfully without triggering legacy verification. Existing explicit Google linking remains available through the existing linking component.
- Existing email candidate short-circuits only on trusted, durable KSOL email verification, never on Auth confirmation alone. Repeated begin/complete returns alreadyVerified without delivery or mutation.
- Preview commits: afc9b3e (routine login), cf0561c (one-time email candidate), d253fd9 (regression tests).
- Universal email signup and existing email verification candidates remain review-only, not wired or deployed. Existing production Google and password/recovery services are unchanged.
- Runtime test and release verification remain required; do not remove legacy backend until replacements pass preview and production approval.
