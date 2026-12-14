# KSOL Universal Storage & Resource Management System V1
Owner-approved consolidated plan • 2026-12-14

## Objective
Keep krishansir.online, Android and iOS on the same existing database and admin panel, reduce Supabase uncached egress and keep incremental expenditure at INR 0 as far as provider limits permit. No unlimited-free guarantee.

## Non-negotiable constraints
- Main/live only; preserve existing deployment safeguards. No duplicate database, admin panel or preview project.
- GitHub Pages remains website hosting; Cloudflare remains DNS, with R2 only as a separately authorized additional service.
- No paid service activation, credentials in source/browser, unapproved destructive SQL or deletion of originals.
- Preserve login, registration, exam timing/submission, scorecards, student records, RLS, material publication and original-download permissions. Private records never go to public hosting or YouTube.
- Use direct signed URLs for approved private bucket delivery; never proxy heavy bytes through Supabase. Validate server-side authorization, MIME, size, checksum, quota and upload completion. No silent fallback of heavy files to Supabase.
- External connections and actual usage must be verified, not simulated. R2 usage/operations can incur charges; internal guards are not provider hard spending caps.

## Target routes
| Content | Target |
|---|---|
| Auth, exams, metadata, private results and records | Existing Supabase |
| Educational PPT/PDF/Word, rendered slides and covers | Private R2 bucket with authorized delivery |
| Public educational videos | YouTube embed; initially manual link, then OAuth upload if authorized |
| Approved public posters, news and static assets | GitHub Pages or R2 within capacity |
| Encrypted database and file backup | Existing Google Drive encrypted workflow |

## Execution checklist (15 steps)
1. Preserve existing optimizations; inventory public/private files and baseline usage.
2. Build universal routing policy; require verified capabilities before external routing.
3. Design additive media registry: provider, object ID, bytes, SHA-256, version, visibility, original-download permission and migration state.
4. Implement server-side budget guard with atomic capacity reservation, per-operation estimates, stale/unknown usage fail-closed, and advisory alerts. Never disable critical exams/auth due to media limits.
5. Authorize R2 separately; private bucket, narrowly scoped credentials, CORS, signed PUT/GET, server-side verification and restricted issuance.
6. Connect YouTube channel with explicit OAuth; use public/unlisted educational videos only with owner's knowledge of link sharing, ads and API limits.
7. Adapt existing isolated conversion worker to external storage; efficient PPT/PDF/Word rendering and covers; no loss of originals.
8. Extend existing admin panel: upload, metadata, preview, publish, original-download controls, provider health, migration and quota monitoring.
9. Copy legacy materials with checksum and metadata verification. Keep old objects until owner authorizes removal; no forced migration.
10. Connect website via common resolver; preserve secure permission enforcement and fail safely.
11. Connect Android/iOS native clients; no separate data model or forced reinstallation without need.
12. Controlled per-object cutover only after verified read and rollback path; no deletion.
13. Extend encrypted backup to external objects; independent archive verification and actual cloud restore rehearsal; no claim of full recovery without proof.
14. Measure actual available provider usage and alert on thresholds; manual dashboard input remains clearly labelled until reliable official API exists.
15. Verify live website/app, security, direct delivery and usage reduction. Record evidence, blockers and next action.

## Planning targets (verify against provider dashboards before activation)
Supabase DB 400 MB; uncached/cached egress 4 GB each; R2 8 GB stored, 800,000 Class A and 8,000,000 Class B operations per month; GitHub Pages 80 GB bandwidth planning threshold. R2 free tier 10 GB-month and operations limits; alerts do not guarantee zero charges. No external activation if cost risk is not accepted by owner.

## Baseline / handover (2026-12-14)
- Live: public version cache, browser cache, realtime/polling reduction, admin Resource & Usage advisory UI, study catalogue smart refresh, release smoke optimization.
- Evidence: deployment 49231284423 succeeded; 14/14 release public page checks passed, 11 reused config reads (49229032270). Legacy preview backfill run 49233469734 succeeded; worker reported created=5, skipped=0, failed=0.
- Earlier inventory: 453.07 MB of Supabase storage, PPT originals 184.10 MB, rendered slides 171.03 MB. Values are historical, not current billing data.
- Incremental source-transfer backup code + synthetic safety check 49231036986 succeeded. Real incremental archive and restore remain unverified.
- New V1 foundation: `src/lib/universalStoragePolicy.ts` (routing policy only, commit ea074b9a5cc9b44d598e64bb897c3ec1200c2c6e); no actual external provider connected by that change.
- Next: additive registry design and secure server-side budget/connection interfaces; owner R2 setup / YouTube OAuth when needed. Check latest main and deployments first; do not reimplement already verified features.

## Foundation progress — 2026-12-14, follow-up
- Production migration `ksol_universal_storage_private_foundation` applied successfully; SQL source: `docs/storage-v1/media-registry-foundation.sql` (cb88353e3407397a2c6954171972002309be297d).
- Verified all three new tables (media_registry, provider_budget, upload_reservation) have RLS enabled. Direct schema/table access denied to anon/authenticated/service_role. No client-facing RPC or grants added. R2, YouTube and static publishing route flags default disabled; provider usage unknown.
- Pure quota evaluator `src/lib/universalStorageBudget.ts` (4af8719f8f42c74d54e9fa862578dbdb2d0911c6) rejects stale/missing usage, disabled providers, invalid counters and projected usage beyond internal targets. This is not yet an enforced server cap; atomic reservation, reconciliation, signed URL issuance, tests and authorized connector setup remain.
- No original file deleted or migrated; no external provider activated. Existing services unchanged. Next: atomic backend reservation + narrowly scoped server interface, then verified R2 setup and admin integration.

## Resume instruction
Continue KSOL Universal Storage & Resource Management System V1 from this file in tcoe96096/krishansironline main. Inspect current HEAD and evidence first. Work on remaining steps only; keep live safety, INR 0 priority, no paid activation or destructive SQL, and no private exposure. Update this plan with actual commit/run evidence, blockers and next action after each meaningful milestone.
