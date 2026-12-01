# Result Management deployment gate (review only, 2026-11-28)

Combined PR #199; no production changes. Evidence at commit 52b21d37e4591ece2696894f04a9b9187c184a8f:
- Disposable PostgreSQL run 46097492827: RESULT_ATOMIC_PACKAGE_SYNTHETIC_ASSERTIONS_PASSED, snapshot, template and publication assertions all passed.
- Portable Deno PDF, logical Hindi text, private adapter, and disabled package CI passed.
- Browser flags remain disabled by default. Production and Preview currently have no dedicated result PDF Edge endpoint (read-only inventory 2026-11-28).

Ordered activation prerequisites:
1. Reconcile existing Preview template objects; do not execute the fresh-install atomic SQL there unchanged. It deliberately rejects preexisting objects. Use a disposable cloud database or a reviewed non-destructive reconciliation, not destructive reset.
2. Verify the exact package with independently pinned font hashes, applicable licenses, locked dependency versions, and actual Supabase Edge bundler/resource limits. No real data in public CI.
3. Before enabling approval, independently verify JWTs and storage byte readback, rate limits, request reconciliation, and current template/snapshot binding. Keep manual upload disabled. A generated PDF is not released until separate admin authorization.
4. Production: confirm a complete independently verified recovery (database, auth, storage service, private object bytes) and deployment authorization. Run preflight against actual schema; apply the atomic SQL only to a compatible target. Confirm a published template exists.
5. Deploy reviewed server functions disabled, verify actual runtime and access gates, then enable server flags and finally frontend flags. GitHub Pages only for website hosting; Cloudflare DNS only. Do not introduce paid services.
6. Stop on mismatch. Do not drop data, reset existing Preview objects, or silently bypass gates. Rollback by disabling flags first, preserving approved artifacts and audit logs.

Current blocker: no complete recovery proof and no live Edge package verification yet. The CI evidence is synthetic, not a claim of production readiness.

## GitHub Pages release wiring (29 Nov)

The Pages workflow now forwards explicit false-by-default result feature switches. The repository variable `KSOL_RESULT_RELEASE_APPROVAL` must remain unset until the recovery, database and hosted runtime gates above are verified. After that, an authorized operator can set it to `VERIFIED_RESULT_RELEASE_V1`, enable `VITE_RESULT_TEMPLATE_ENABLED` first, then `VITE_RESULT_CARD_BACKEND_ENABLED` and finally `VITE_RESULT_AUTOMATIC_GENERATION_ENABLED` after their respective server checks. The build enforces the dependency order. Manual upload stays hard disabled. These are UI switches, not authorization. Server-side controls are still mandatory. Roll back by disabling server features first and clearing the release approval variable, then rebuilding Pages; never remove result records to roll back. No repository variables, SQL or hosted functions are changed by this patch.

## Hosted recovery target SQL rehearsal — 1 December 2026

A rollback-only synthetic rehearsal on the isolated hosted recovery project passed `HOSTED_RESULT_FUNCTIONAL_ROLLBACK_PASSED` after main commit `6820249236b4f966e5b2fd496192800d1a4a082c` narrowed the default service_role template grants. The fixture used the actual managed auth/storage catalog with synthetic identities and object metadata; verified approval, replay rejection, release, recipient binding, revocation, audit count, snapshot and storage policy isolation. No real PDF bytes, end-to-end JWT login or Edge execution were tested. Post-rollback inventory: zero auth users, storage buckets, storage objects, public tables; no private fixture schema. This does not change the production release gate or authorize applying the candidate.

## Cloud Edge runtime evidence — 1 December 2026

GitHub Actions run [46690261442](https://github.com/tcoe96096/krishansironline/actions/runs/46690261442), job 142795382209, commit `879e96929b53705e08e61dcb72d134e052effc80`, completed successfully. `SYNTHETIC_EDGE_PDF_GENERATION_AND_MOCK_APPROVAL_VERIFIED` establishes actual PDF generation within a disposable Supabase Edge worker using synthetic data and an in-memory approval adapter. `SYNTHETIC_SUPABASE_EDGE_DISABLED_RUNTIME_VERIFIED` establishes that the staged disabled entrypoint rejects generation. The same run verified synthetic encrypted Storage restore, Auth login/refresh/logout and private Storage denial. These are cloud CI fixtures, not hosted production runtime, actual result publication or real backup restoration. Do not enable production switches on this evidence alone. Production read-only preflight on 1 December found the required private schema, admin and eligibility functions, all five required Storage columns and service_role BYPASSRLS; no conflicting template/release tables, result bucket or snapshot RPC. Thirteen submitted attempts and zero active attempts at check time. Recheck immediately before any authorized migration. Full recovery and hosted end-to-end PDF authorization remain outstanding.
