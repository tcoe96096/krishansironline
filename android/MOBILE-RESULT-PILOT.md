# Mobile results pilot — review gates

The Android/iOS debug build may connect existing verified student accounts and own result history only after the owner enables both KSOL_MOBILE_STUDENT_PILOT=GO and KSOL_MOBILE_RESULT_PILOT=GO. Defaults remain off. Signed release does not pass these variables. Do not switch these variables on during general development. Use a specifically authorized test account; no synthetic production students.

The mobile client matches website src/services/resultCardBackend.ts: ksol_my_released_result_version(p_attempt_id), then ksol-result-pdf-download(attemptId,expectedVersion). No result generation, approval, publication, grade edits or storage URLs. Check exact ownership, current release version, PDF response type/size and local rendering/export. Unreleased results must not expose an official PDF. Verify revoked versions, cross-account access denial, suspended account denial, expired session, download retry, export cancellation, and actual Android/iOS devices. Existing server RLS is mandatory.

Official native exam start and resume remain disabled. Before connecting them confirm deployed RPC definitions and grants, server-enforced attempt limits, authoritative timer, autosave, expiry and grading; validate isolated test attempts and compare with website. Do not apply SQL or change existing student attempts as part of this pilot.

Public release stays HOLD. Repository variables are opt-in owner-controlled debug-build configuration, not evidence of completed verification.
