# Exam autosave production release — 24 November 2026

## Current decision: NO_GO for database activation
Frontend PR #185 is merged into main (7abc7a2b3c30bd5c78f877d19bd8fe7f2a9ae54c). All five PR checks passed, including synthetic browser save/finalization. The production flag defaults off. Preview has private draft storage, authenticated RPCs and a successful minute-based scheduler. This does not establish live activation or full recovery.

Production read-only preflight found 2 published tests, both with aligned questions/keys and matching configured marks, 13 submitted attempts, and no currently running attempts at the check time. Existing attempt limits are deliberately unchanged. Recheck before release. Production legacy submission uses equal weighting and lacks the explicit eligibility check; the guard candidate preserves its scoring formula and hardens eligibility/deadline boundaries. Preview rollback-only tests passed for draft bypass rejection and both new and legacy submission. No production rows were modified.

## 1 December 2026 — refreshed hosted preflight (read only)

Both hosted projects reported ACTIVE_HEALTHY. Production had no `ksol_exam_private` schema, draft table, or three public draft RPCs; pg_cron was available. Preview had the schema/table and all three RPCs, with EXECUTE allowed for authenticated and denied to anon. This is catalog evidence, not a runtime authorization test.

Production had 13 submitted attempts and nine rows still marked in_progress; all nine had already passed their deadlines. Zero had a future deadline, and zero had missing deadlines. These rows must not be deleted, silently graded, or treated as live attempts. Preserve historical records and reconcile them using the reviewed legacy/expiry flow only after recovery and release approval. Recheck immediately before migration; this snapshot is not an authorization to write.

Earlier isolated database restore and encrypted Storage backup succeeded independently (runs [46037580653](https://github.com/tcoe96096/krishansironline/actions/runs/46037580653) and [46271687236](https://github.com/tcoe96096/krishansironline/actions/runs/46271687236)). The combined archive recovery and full isolated Auth/Storage service recovery still need evidence; release remains NO_GO. No production data, SQL definitions, cron or build flags were changed during this check.

## 4 December 2026 — activation checkpoint (read only)

Production recheck: 14 submitted, 5 expired, 6 overdue in-progress, and zero currently active attempts. None of the 11 overdue/expired attempts has a nonempty saved answer object in the attempt record. Do not invent marks or label these records submitted. All 8 published tests passed question/key count and total-mark consistency checks; pg_cron and the student eligibility function are present, with no missing active deadlines. The private draft table and draft RPCs are not installed. Recheck active attempts immediately before any approved activation, not just at this checkpoint.

The Admin Results refresh/status clarification and immediate answer-change draft flush are merged; latest Pages deployment [47340624724](https://github.com/tcoe96096/krishansironline/actions/runs/47340624724) succeeded. Server autosave remains disabled. The recovery readiness job [47329278284](https://github.com/tcoe96096/krishansironline/actions/runs/47329278284) explicitly reports full isolated restore NOT VERIFIED and release NO-GO despite green static checks. Recovery PR [#238](https://github.com/tcoe96096/krishansironline/pull/238) remains draft. Resume at Mandatory sequence step 1; no additional UI work is required for activation. No production writes, scheduler changes, flag changes, or synthetic student records were made during this checkpoint.

### Repeatable non-sensitive production preflight

Run these read-only statements on the confirmed production target, then compare with Preview. Do not query or export student identities or answer payloads.

```sql
select to_regnamespace('ksol_exam_private') is not null as private_schema,
       to_regclass('ksol_exam_private.attempt_drafts') is not null as draft_table,
       exists(select 1 from pg_extension where extname = 'pg_cron') as pg_cron;
select p.proname, has_function_privilege('anon', p.oid, 'EXECUTE') as anon_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_execute
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname in
 ('read_test_attempt_draft', 'save_test_attempt_draft', 'finish_test_attempt_draft');
select count(*) filter (where status='in_progress' and expires_at > clock_timestamp()) as live_attempts,
       count(*) filter (where status='in_progress' and expires_at <= clock_timestamp()) as overdue_attempts,
       count(*) filter (where status='in_progress' and expires_at is null) as missing_deadline,
       count(*) filter (where status='submitted') as submitted_attempts
from public.test_attempts;
```

Require zero live attempts and zero missing deadlines; separately assess overdue rows and preserve them. Verify exact function signatures, grants, RLS, trigger and scheduler before activation. The aggregate checks alone cannot authorize release.

## Mandatory sequence
1. Obtain fresh verified recovery evidence for the authorized isolated restore, including application-level checks; require the recovery gate to be GO. Do not substitute archive readability or synthetic restore.
2. Confirm production project identity, fresh backup and no active attempts. Capture non-sensitive aggregate inventory; securely retain exact current RPC definitions and column defaults for rollback outside public logs.
3. Confirm the release SQL and permissions. Apply the following in a single controlled transaction, excluding the schedule until verification:
   - supabase/preview/exam_server_autosave_candidate.sql
   - supabase/preview/exam_server_autosave_finish_candidate.sql
   - supabase/preview/exam_server_autosave_legacy_guard_candidate.sql
   - supabase/preview/exam_server_autosave_start_candidate.sql
4. Verify private schema is inaccessible to anon/authenticated directly, draft table RLS enabled, anonymous RPC execution denied, authenticated RPC ownership/eligibility checks present, and old result count unchanged. Run approved isolated functional tests; no fabricated production student records.
5. Install the schedule using supabase/preview/exam_server_autosave_schedule_candidate.sql and verify one active successful job.
6. Set repository variable VITE_EXAM_SERVER_AUTOSAVE_ENABLED=true and redeploy main via GitHub Pages. Confirm the deployed build has the flag, test with an authorized synthetic account, confirm answer sync, resume, finalization and result. Existing attempts already in progress must not be interrupted.
7. Monitor the scheduler, RPC errors, result accuracy and unacknowledged draft counts. Only claim production activation after verification.

## Rollback (non-destructive)
Keep the draft table, private snapshots and cron until all draft-enabled attempts are finalized. First disable new exam starts through an authorized maintenance window if needed; keep the current client and finalizer usable for active drafts. After active draft count is zero, set the flag false and redeploy. Unschedule the named cron job only after pending drafts are resolved and verified. Restore the exact saved legacy RPC definition and privileges, if needed, and verify result counts. Do not drop draft tables, overwrite submitted rows, or relax access control to force release. Database changes and flag activation require the release gate above.

## References
- PR #185: https://github.com/tcoe96096/krishansironline/pull/185
- Recovery gate: docs/recovery/real-backup-restore-preflight-2026-11-23.md

## 4 December 2026 — hosted recovery progress, 23:42 IST

Actual hosted recovery evidence now exists for the earlier verified database snapshot: [application tables](https://github.com/tcoe96096/krishansironline/actions/runs/47363587885), [disabled Auth identities](https://github.com/tcoe96096/krishansironline/actions/runs/47369507578), [Storage bytes](https://github.com/tcoe96096/krishansironline/actions/runs/47383315046), [function definitions](https://github.com/tcoe96096/krishansironline/actions/runs/47390825650), and [application policies/disabled triggers](https://github.com/tcoe96096/krishansironline/actions/runs/47394837064). Recovery catalog checks: 53 application tables, 51 validated foreign keys, 34 additional indexes, 16 disabled accounts, 6 private buckets, 82 objects (318623041 bytes), 110 functions with execution grants revoked, 64 application policies and 12 disabled application triggers. Separate synthetic service rehearsal [47390098245](https://github.com/tcoe96096/krishansironline/actions/runs/47390098245) verified synthetic login/refresh/logout and private Storage denial, not restored-account runtime.

On the recovery project only, 17 Storage policy definitions were installed from the current production catalog after comparing the seven relevant application function definition hashes and three referenced table column signatures; all 17 read back identically to the current production definitions. Both restrictive quarantine policies remain; there are no public buckets or Auth sessions. Managed Auth trigger migration failed on the table ownership restriction and rolled back; neither trigger is present. Do not bypass managed ownership. Storage byte integrity is verified, but original MIME metadata, ownership and custom metadata are not restored (source currently has 6 owned objects and one nonempty custom-metadata record; destination uploads have generic MIME). The original metadata remains in encrypted DB backup. Do not directly update managed Storage rows to force parity.

The production schema has advanced since the recovered snapshot. A full latest-schema restore, supported Auth trigger procedure, account runtime and authorization verification, metadata/ownership recovery and independent release decision remain unresolved. Read-only production check still shows zero draft RPCs and zero active attempts, six overdue attempts; NO_GO remains. No production SQL, grants, jobs, or flags were modified. No new backup, secret or paid resource was required for this checkpoint.

## 5 December 2026 — 00:22 IST Storage MIME checkpoint

Hosted MIME restore [47396685028](https://github.com/tcoe96096/krishansironline/actions/runs/47396685028) completed successfully: 82 objects individually checked against the paired archive, 82 MIME values updated, 6 synthetic boundary checks passed. Independent recovery catalog confirms 82 files, zero generic MIME entries, zero public buckets and zero sessions. All 17 restored Storage policies have no direct owner_id reference; this does not prove indirect function behavior or application runtime. Six original object owners and one custom metadata entry remain unresolved. Supabase service-key uploads do not preserve owner_id (https://supabase.com/docs/guides/storage/security/ownership); keep accounts disabled and do not fabricate user sessions or modify managed Storage metadata directly. Auth trigger count remains zero. No production writes. Full recovery NOT_VERIFIED, release NO_GO.

## 5 December 2026 — Recovery-only exam backend rehearsal

The existing ksol-cloud-recovery target was ACTIVE_HEALTHY; no new project was created. Direct catalog guard confirmed 16 disabled accounts, zero Auth sessions, zero application schemas exposed to API roles, two restrictive Storage quarantine policies, and no installed exam draft table. On that target only, the three reviewed exam SQL candidates (draft, finish and legacy guard) were applied inside a rollback-only subtransaction. Synthetic fixtures used random IDs and no real student account, no actual JWT or login session, and no cron job. Assertions verified save/revision conflict, resume, cross-student rejection, early automatic-finish rejection, pre-deadline save and late-save rejection, worker timeout grading (3/5, 60%, one correct, two attempted), idempotent finalization, manual grading (5/5), unchanged legacy no-draft attempt, and denied anonymous RPC/private table access. Result: VERIFIED_ROLLED_BACK; zero sessions and absent draft schema confirmed afterward. This is actual hosted SQL rehearsal evidence, not a deployed frontend or scheduler test, and not a full recovery approval. Production remains unchanged; RELEASE_GATE=NO_GO until recovery reconciliation, runtime authorization and independent release checks are satisfied.

## 5 December 2026 — Atomic initial draft and partial/empty timeout result

The fourth candidate `supabase/preview/exam_server_autosave_start_candidate.sql` must be installed after the three previous draft/finish/legacy-guard candidates and before client rollout. The flagged frontend uses `start_test_attempt_with_draft`, which calls the reviewed existing start RPC and creates a revision-1 empty server draft within the same transaction if none exists. Existing draft answers are not overwritten; legacy clients still use the existing start RPC until the flag is enabled. No fallback silently starts a legacy exam when the new RPC fails. A genuinely empty initialized attempt scores 0; a partial attempt scores the saved answers; historic expired records without reliable saved answers must not be fabricated or backfilled.

Actual recovery-only rollback rehearsal: synthetic Google identity and approved profile created within the rollback scope (no real login/session), empty draft created at start, worker finalized empty exam as submitted 0/5 (0%), partial exam as submitted 3/5 (60%), resume retained revision 2 and answer, anonymous start denied. Result VERIFIED_ROLLED_BACK; zero sessions and no test artifacts remain. Scheduler and actual authenticated browser runtime are not yet verified. Production flag stays OFF and release gate NO_GO pending full recovery evidence.

## 5 December 2026 — 23:09 IST: final cloud recovery evidence and exam release decision

Fresh encrypted Production database and Storage backup workflows succeeded: [database](https://github.com/tcoe96096/krishansironline/actions/runs/47541078327) and [Storage](https://github.com/tcoe96096/krishansironline/actions/runs/47541113721). Actual hosted recovery catalog shows 55/55 application tables with identical full-row content digests and row counts, 95/95 Storage objects with matching sizes, MIME types and normalized custom metadata, 17 disabled accounts, 18 identities, two private result PDFs, zero public buckets, zero sessions and zero refresh tokens. Seven original object owners are not restored. Two owner-dependent application functions were identified; do not bypass Storage ownership or disable authorization. Both Auth triggers and profile creation were verified in a rollback-only hosted rehearsal; neither trigger persists. [Hosted synthetic Auth runtime](https://github.com/tcoe96096/krishansironline/actions/runs/47548407645) verified actual login, refresh, logout, application API denial and synthetic-account cleanup; real restored-account login is not verified. No old restore workflows should be repeated solely to establish these already verified facts.

Production preflight: 0 live attempts, 0 missing deadlines, 6 overdue in-progress, 5 expired, 17 submitted; server draft table absent; pg_cron available. Do not fabricate historical answers or results. The full-recovery prerequisite remains NO_GO, not equivalent to an archive or synthetic-runtime pass. The existing release rule requires independent full recovery approval before production activation. If a separately authorized scoped exam-only release is proposed, record explicit risk acceptance and a revised release plan rather than reporting full recovery as verified; preserve the existing gates for official result release, other features, and recovery cutover. Recheck live attempts and verified backup scope immediately before any approved change. No production SQL, scheduler, Auth, secrets, or build flags modified in this checkpoint.

## 5 December 2026 — scoped exam-only production authorization

The owner explicitly approved only controlled Exam Auto Submission production activation and directed that remaining recovery continue separately. This supersedes the full-recovery prerequisite **only for this four-candidate exam rollout**. It is not a full recovery GO, official result-card release, recovery cutover, or authorization to modify historical attempts. Fresh backups 47541078327 and 47541113721, full application-table content parity and hosted synthetic Auth verification are the accepted scoped baseline; seven original Storage owners and real restored-account login remain unresolved. Before any transaction, require zero live/unknown-deadline attempts, audited legacy RPC definition, no existing draft schema or cron job, and valid published test configurations. Retain exact legacy RPC definition, ACL and previous attempt-limit default in a restricted server-side rollback snapshot. Install the four candidates transactionally, verify unchanged historical rows and denied direct access, then enable only the named minute scheduler and client flag. Keep official result release and download gates unchanged. Old attempts without verifiable answers are not retroactively scored. Production activation is not complete until the deployed client and scheduler are verified.

## 5 December 2026 — scoped production deployment checkpoint

Owner-approved exam-only activation completed: four reviewed RPCs and private draft storage installed atomically in production, existing 28 attempt rows unchanged at migration readback, private schema denied to student and anonymous roles, rollback definition/ACL retained privately. The named pg_cron worker is active every minute, with six successful scheduled runs and zero failed runs at the checkpoint. [Manual Pages deployment](https://github.com/tcoe96096/krishansironline/actions/runs/47549811314) succeeded with VITE_EXAM_SERVER_AUTOSAVE_ENABLED=true; latest [Pages deployment](https://github.com/tcoe96096/krishansironline/actions/runs/47549870243) also succeeded. Official result backend and automatic generation remain separately gated. At this checkpoint there are no new server drafts or draft-finalized submissions; a real authorized browser attempt through the deployed site remains necessary for end-to-end validation. No production test records were fabricated. Preserve six overdue and five expired legacy attempts without reliable saved answers; do not generate unsupported scores. Full recovery remains NO_GO, independently of scoped exam activation.
