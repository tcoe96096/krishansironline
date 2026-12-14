# KSOL Universal Storage & Resource Management System V1
Owner-approved consolidated plan • 2026-12-14

## Objective
Keep krishansir.online, Android and iOS on the same existing database and admin panel, preserve existing security boundaries, and keep incremental spend at ₹0. Do not activate a provider when zero charges cannot be enforced; do not claim unlimited free service.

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
5. Keep R2 locked off under strict ₹0 mode. Consider private-bucket credentials and signed I/O only if a provider-enforced hard no-charge ceiling is verified; no such cap is currently established.
6. Use the existing public YouTube embed player for approved links. Keep API uploads and OAuth off until cost-free operation and owner consent are verified.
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
- New V1 foundation: `src/lib/universalStoragePolicy.ts` (routing policy only, commit ea074b9a5cc9b44d598e64bb897c3ec1200c2c6e); no actual external provider connected by that change. Next: continue provider-free work under strict ₹0; keep R2 disabled and use only existing services within included free limits. Check latest main and deployments first; do not reimplement already verified features.
- Next: additive registry design and secure server-side budget/connection interfaces; owner R2 setup / YouTube OAuth when needed. Check latest main and deployments first; do not reimplement already verified features.

## Foundation progress — 2026-12-14, follow-up
- Production migration `ksol_universal_storage_private_foundation` applied successfully; SQL source: `docs/storage-v1/media-registry-foundation.sql` (cb88353e3407397a2c6954171972002309be297d).
- Verified all three new tables (media_registry, provider_budget, upload_reservation) have RLS enabled. Direct schema/table access denied to anon/authenticated/service_role. No client-facing RPC or grants added. R2, YouTube and static publishing route flags default disabled; provider usage unknown.
- Pure quota evaluator `src/lib/universalStorageBudget.ts` rejects stale/missing usage, disabled providers, invalid counters and projected usage beyond internal targets. Production now also has a server-side atomic R2 reservation backend; external routing remains disabled until provider usage and credentials are verified.
- No original file deleted or migrated; no external provider activated. Existing services unchanged. Next: complete zero-cost usage tracking and populate approved YouTube links through the existing embed path; external storage migration remains blocked while R2 is off.


## Atomic reservation backend — 2026-12-14
- Source added to `main` in commit `48e089034a2e2c7e87099263a78130b35bf102f8` (the branch has since advanced with an unrelated news-source workflow commit).
- Production additive migration `ksol_universal_storage_atomic_r2_reservations` applied to the existing Supabase production project; it adds two private-operation RPCs and changes no existing student, exam, result or media rows.
- `public.ksol_media_reserve_r2_upload` serializes on the R2 budget row, requires an enabled provider and a fresh (15-minute) in-window snapshot, accounts for active reservations, reserves requested bytes plus one Class A operation, enforces idempotency and expires reservations after 15 minutes. `public.ksol_media_release_upload_reservation` supports safe release.
- Edge Function `ksol-storage-control` is active at version 2 with JWT verification enabled. It validates a user session and the existing admin predicate, then provides server-only reservation, release and status actions. It does not issue upload URLs.
- Production verification: `anon` and `authenticated` cannot execute the reservation RPC; `service_role` can. R2 remains disabled with unknown usage; a reservation probe was rejected with SQLSTATE `55000`. The media registry and upload-reservation tables both remain at zero rows.
- No R2 credentials, bucket, YouTube OAuth, upload, migration or original-file deletion has been activated. No signed URL is issued. This backend is a guard, not a provider hard spending cap.
- Next: use only cost-free paths with verified included limits. R2 stays locked off; YouTube Data API uploads remain disabled. The existing privacy-enhanced YouTube embed player is wired into study materials, but the current catalogue has no video URLs.

## Storage Connection Manager — 2026-12-14
- Source committed to `main` in `90acc076285db63b4acf722f21d99e58bc5e4b1c`: additive migration `ksol_storage_connection_status`, Edge Function status action, and a status panel in the existing Admin → Website Health → Resource & Usage screen.
- The migration records only connection state, verification timestamp and usage-source type; it stores no credentials. A database constraint prevents enabling a provider route unless its connection is verified and its usage source is the provider API. Manual readings remain labelled and cannot activate routing.
- `ksol_media_get_connection_status()` returns provider states, observed counters, registry counts and active reservations to the server role only. Production query confirms all three providers are `not_configured`, routes are off, usage is unknown, and registry/reservation counts are zero. `anon` and `authenticated` lack RPC execute permission; `service_role` has it.
- Admin UI adds a safe status refresh and labels for connection, route state, usage source, last observation and reservations. No credentials, upload controls or automatic route switch appear in the browser.
- Production Edge Function version 2 is active with `verify_jwt=true`; the DB migration applied successfully. GitHub Pages run `49239552837` attempt 2 for `90acc076285db63b4acf722f21d99e58bc5e4b1c` passed the Vite build, built-artifact browser gate, deployment and guest/no-write live-page verification. The Admin status UI is live; authenticated-admin rendering has not been manually exercised.
- No Cloudflare or YouTube account has been connected, no external credential was entered, and no storage object was uploaded or removed.

## Strict ₹0 cost mode — 2026-12-14
- Owner confirmed the total cost must remain ₹0. This supersedes any option to accept R2 overage charges.
- R2 remains disabled. Its internal 8 GB / 800,000 Class A / 8,000,000 Class B guard is not a provider-enforced billing cap, so no R2 credentials, signed URLs, object writes or migration are allowed under this mode.
- Production migration `ksol_r2_zero_cost_lock` applied to the existing project. Constraint `provider_budget_r2_zero_cost_guard` rejects enabling R2; a read-only query confirmed all provider routes remain off with unknown usage.
- GitHub Pages run `49243477320` passed the Vite build, artifact browser gate, deployment and guest/no-write live-page verification for the strict-zero UI copy.
- Continue with existing services only inside included free limits and evaluate free public YouTube links/embeds separately. Do not enable paid API services or account upgrades.
## Free video catalogue — 2026-12-14
- Atomic reservations and connection manager already existed on main at 58563a65; not reimplemented. Strict zero-cost R2 lock remains intact.
- Production migration `ksol_study_video_links` applied, SQL source `docs/storage-v1/study-video-links.sql` (a118e1f3cee0b27a80c4ef9d8ec0c4a7712f8cf9). Stores only approved YouTube IDs and class/subject/chapter/title metadata. No video bytes, paid API or OAuth.
- Verified RLS enabled; public reads limited to published rows; admin predicate required for draft inserts, edits and publication; anon has no insert/update, authenticated has no delete privilege.
- Existing Admin Study Material workspace now includes Video Library with draft, preview, edit, explicit publish/unpublish; existing student Study Materials adds class/subject filtered on-demand catalogue and existing privacy-enhanced player. Source commits b9ffa12912cb76a6b1167f03018ed5d5a6e1d7bd, b62820cf72e767c1eb3d7805f31bc80abd515239, 11fb236d6b346f92dac84f41fa62dbd1942e9701.
- Build/deploy run 49248209483 was pending when recorded. No real videos added; owner supplies approved links, authenticated admin acceptance and mobile native integration remain unverified. No new paid services or original-file removal.
- Next: verify latest deployment, extend existing mobile feed/clients for approved YouTube IDs without paid API; evaluate cost-free public document path without exposing original restricted material. R2 stays off.

## Strict-zero video and inventory progress — 2026-12-14
- Web Video Library deployed successfully in run 49248299045 (main 1a821155f901efa3a84bdb8816868f13d2f47546). No actual educational video link has been supplied or published by this work.
- Shared YouTube URL validation and first-party MP4-only fallback added in `src/lib/studyVideoPolicy.ts`; arbitrary external/raw Supabase video streams blocked and legacy preload disabled. Commits 4da3d92bd43efdade3a2eddd9b265753d8140266, 62681032920bf868a2df27e612447a58b3876c4e, 76fe197b9246d33b0087beffd01e59408bbf094a.
- Native mobile source audit: `NativeVideoLibrary.kt` exists on feature/ksol-global-mobile-design but not main; branch compare reported 242 ahead and 807 behind. Do not merge the whole branch or change signing/releases as part of storage work. Existing native feed currently accepts only first-party MP4. YouTube native integration remains pending safe mobile release path.
- Production migration `ksol_media_storage_inventory` applied; source `docs/storage-v1/storage-inventory.sql` (b0f2eecd39568379ba48163acbf4f2f7393b3105). Read-only SECURITY INVOKER aggregate RPC, execute granted only to service_role, no file paths or contents exposed. Verified under service_role at 09:00 UTC: 148 objects, 455249318 stored bytes, 48666291 database bytes, zero missing sizes, seven private buckets including one empty. This is project inventory, not monthly billing data.
- Edge `ksol-storage-control` version 3 deployed active, JWT verification true, existing user/admin checks retained. New inventory action returns aggregate results only (c5a43a84aedfa75cf876cc4a88cec80f9406028a). Admin Resource & Usage manual inventory display committed 4d28fe68353b95ed98b89955eb40c1877777abf2; authenticated admin UI acceptance and latest deployment pending verification.
- No external provider activation, paid service, data deletion or new database. Next: verify deployment, improve safe existing document delivery and evaluate public-only static material route; keep private originals and R2 lock unchanged. Native app integration remains a separate release blocker.

## Lossless study slide compression — 2026-12-14
- Existing isolated conversion worker now attempts bounded, optional lossless PNG compression for newly converted PPT/PDF/DOCX pages at unchanged 1600px rendering settings; no format, RLS, original file or object path changes. Only smaller PNGs with identical decoded pixels, mode, dimensions and supported DPI metadata are selected. Unknown metadata, failures and timeout fall back to original render.
- Main commits 6816837ab3ef9329562bb19ba0401abf5ba6060b, 3987034d4f712c131f0619e2373540ec96d9b26f, 313cf64906958abd082ec69b3a58578b9a6d9b07. Existing conversion workflow installs Pillow; no external provider or additional paid service.
- Local synthetic test of the optimizer passed (4322409 -> 6408 bytes for deliberately uncompressed flat-color example; identical pixels/dimensions/DPI; already optimized sample unchanged). Not representative of actual study files. Real production conversion and savings remain unverified; worker logs emit LOSSLESS_SLIDE_BYTES_BEFORE / AFTER / SAVED.
- No legacy slide rewrite or data migration performed. R2 remains disabled by strict zero-cost policy. Prior inventory UI deployment 49249767323 was waiting at initial check; do not bypass deployment protections. Next: verify latest production release and first real conversion; consider separately approved public-only static publishing with no private originals in GitHub history.

## Independent public PDF path — 2026-12-14
- Routing policy explicitly blocks R2 under strict zero-cost mode, even when capability flags are supplied. Static PDF/image routing requires explicit public release (352e717e98c1c907c327b7a0edd4b1f02ddb8538).
- Empty static catalogue `public/public-study/index.json` established. A release validator `scripts/validate_public_study.py` is wired before the existing Pages build. It checks an exact manifest schema, owner-approval marker, content-addressed filename, SHA-256, file size, PDF signature, no symlink/unlisted file, 10 MB per PDF, 100 MB and 100 entries total. These are planning limits, not an external bandwidth guarantee. Validation is not a privacy/content audit; review and explicit owner approval must happen BEFORE committing any public copy to the public repository.
- Student Study Materials now includes an on-demand Public PDF Library with class/subject/search filters. It reads the static same-origin manifest and opens the approved PDF directly from Pages, not Supabase. Admin Resource & Usage displays the permanent-public boundary. Source commits f3abc645aafadadc4ecdd985c146f3cfe7f6a69f, f0d00f4d934eec362e303352a7f9b6f49b8cc1a8, 0f70a8861f0c68afc15644a00ea946539ccb30e6, 76693fa0bec2c4586df0f60c0cb175a86acb0a4e, 0141bf1d08fc4d1fbf9a626542324baa2b789c57, f2ac5e0859fd8f32f419ceea4b7b6fbd7263b7ed.
- Publication procedure: obtain explicit approval for a specific independent PDF to be permanently public; review copyright, personal information and download policy; prepare a separate reviewed copy outside GitHub; compute checksum and size; commit only that approved copy named <sha256>.pdf and manifest row (id,classLevel,subject,title,chapter,file,bytes,sha256,releaseApproval=OWNER_APPROVED_PERMANENT_PUBLIC_COPY); verify Pages build and public link. No private original, restricted material, signed URL or automatic export from Supabase. Removing a link cannot revoke copies or public Git history.
- Catalogue is intentionally empty; no files were transferred. Admin direct upload/publication is not enabled. Build/deploy validation pending. Next: verify deployment and retain protected originals; only publish actual files with explicit owner approval. Continue optimizing protected media and backup within existing included limits.

## Incremental backup admin integration — 2026-12-14
- Static PDF deployment confirmed successful in GitHub Pages run 49251391483 for 2ee7a1afc57d18f2de7c247c82a1bd2ebf52acb0. The public catalogue remains intentionally empty; no private material moved.
- Extended the existing super-admin-only `ksol-admin-backup` Edge Function, not a new backup system. Optional exact prior archive ID is validated server-side and allowed only for a manual storage backup dispatch with the existing acknowledgment, workflow opt-in and concurrency checks. Commit a1e8630a956f3ddb945f1354eafe443cac7021a3; Production function version 7 ACTIVE, verify_jwt=true.
- Admin manual backup UI adds the optional prior verified archive field, format validation and explanation of full-copy archive size vs source-transfer savings. Commit 2cbd93184ff5ce22c26c46aac5de6d5b8084e65a. Website deployment and authenticated super-admin acceptance not yet confirmed.
- No backup dispatched, no schedule or quota cap changed, no archive automatically selected, no credential or file exposed. Real incremental archive and restore remain unverified. Existing independent readback and hash checks retained. The scheduled full backup bound is still 128 MiB, which is below current ~455 MB storage; do not raise it or schedule larger backups without reviewing current free quota.
- Next: verify deployment; prepare a consolidated media-management view and safe usage monitoring. For actual incremental backup choose an exact previously verified encrypted archive and check remaining free quotas first.

## Unified Media Manager and usage warnings — 2026-12-14
- Incremental backup admin UI deployment confirmed successful in run 49252592356 (3a4f6436c8e752e88a1db5c984b06b68ff1b9f0d). No actual backup/restore run dispatched or verified.
- Existing Admin Study Material module now includes three functional workspaces (protected PPT/PDF/Word, YouTube links, read-only independently approved Public PDFs) and clear provider/permission boundaries; no new admin panel. Document polling pauses in video/public-PDF workspaces. Main commit 174b8000ec025aa0e14b1d957aa40c3fcb39619a.
- Existing Resource & Usage screen adds explicit browser-local manual Egress snapshot with cycle dates, save/clear, stale (>24h at render) or expired-cycle warning, and advisory warning at 4 GB; no automatic billing retrieval, server writes, notifications, or service disabling. Actual project inventory display adds planning targets 400 MB database and 800 MB stored objects, clearly distinct from provider billing, and warns if size metadata incomplete. Main commit 737ff3cbad93c7da9dbae3cf4c751ef29a140343.
- Deployment and authenticated admin acceptance for the latest UI changes remain unverified. R2 lock intact, no paid service activation, no private migration, no actual videos/public PDFs added. Next: verify latest deploy, safely optimize read traffic, and finish real backup verification only after free quota review. Native app integration, live billing API, and restricted-file migration remain blocked/pending as documented.

## Bounded slide delivery optimization — 2026-12-14
- Main commit e018ec91a8d01d8a1ec37667082ecb38cf60a065: within the existing PresentationViewer, reuse only successfully fetched published-ready rendered slides in a viewer-local memory cache, maximum 4 items / 8 MiB, absolute 15-second reuse TTL. No browser persistence, original-file caching, prefetch or admin/private preview caching. Version, identity and viewer lifecycle changes clear the cache; request errors clear it. Existing RLS and original-download recheck remain unchanged.
- Public PresentationLibrary now closes an active viewer if catalogue authorization refresh fails, rather than keeping the last view open. This is a fail-closed availability tradeoff; students may reopen after a successful refresh.
- Previous unified media/usage UI release 49259995392 was still in progress at check time; latest combined website deployment and real slide savings are not yet verified. No real production media downloaded for testing, no paid service activated, no deletion or migration.
- Next: verify latest combined production release and actual usage trend; pending actual backup/restore, mobile release coordination, and provider billing API. R2 remains locked.

## Backup preflight and measured request activity — 2026-12-14
- Read-only production edge logs for 09:03–10:03 UTC: 14 full published config GETs, 7 version-only GETs, 14 presentation catalogue GETs, 5 slide GETs, no original GETs in this filtered result, 154 other GETs. Request counts are not billing bytes; the latest viewer cache was not verified live in that interval, and unequal traffic prevents attributing a monthly saving.
- Existing storage backup worker adds manual Drive capacity preflight (1 GiB free reserve plus estimated archive size and 16 MiB overhead), and optional manual-only preflight mode that lists inventory, reads the exact optional base manifest, estimates reuse and source bytes, then exits before any archive write or source object-byte download. Main commit 91527fa765a0fc4c1899e7d5549e9ed11ef0d513. Existing scheduled limits and independent verification retained.
- Existing protected workflow adds preflight_only input and distinct summary, commit 4b1d066c9f2b84cb9a20ec05bde62424f46f1413. Targeted synthetic test added b8472f5c7afd1624f163c4e2b56d3b8e24815dcc; results pending. Preflight is not a billing cap, source transfer estimates omit protocol/metadata overhead and possible retries.
- At prior inventory of 455249318 stored bytes, full export plus source recheck is approximately 910498636 payload bytes; incremental estimates require an exact prior verified archive. No preflight or actual backup dispatched in this turn; current billing headroom and real restore remain unverified.
- Unified media release build and deployment completed successfully; final guest verification was still running at check time (49259995392). Latest combined release and tests pending. R2 remains locked. Next: check workflow results, run only approved preflight within included limits, and use official billing reading before real backup.

## Admin read-only backup preflight — 2026-12-14
- Synthetic backup safety run 49261077420 completed successfully. Combined media manager/usage release 49259995392 passed build, deployment and live guest browser verification.
- Existing Super Admin backup function now has a distinct storage-only preflight action with exact PREFLIGHT_PRODUCTION_STORAGE_READ_ONLY acknowledgment and the existing JWT/session, super-admin, opt-in, workflow and concurrency checks. It dispatches only the existing preflight_only workflow mode. Source commit e112fb6dbae5ef3e05e32ce1c526d33cc93c9d83; production Edge Function version 8 ACTIVE with verify_jwt=true.
- Admin Storage Backup defaults to read-only preflight; an explicit mode change and separate acknowledgment are required for actual encrypted backup. Commit 2c6ed0fe887889b87d5d7b2afec7634464490840. Latest website deployment and authenticated super-admin interaction remain unverified.
- No actual preflight or backup dispatched, no quota increase, no schedule change, no new paid service or data deletion. Billing headroom must still be reviewed in the official dashboard. R2 remains locked. Next: verify latest deployment, owner may request read-only preflight through existing Admin Website Health / Backup panel; actual backup, restore, mobile integration and restricted-file migration remain pending.

## Preflight reporting and remaining release gates — 2026-12-14
- Admin preflight UI release 49261554326 completed successfully (build/deploy/live guest gate). Authenticated super-admin interaction remains unverified.
- Backup worker now writes aggregate-only preflight report to existing GitHub Actions run summary (inventory size/count, provisional reusable count, estimated source payload, full export comparison, Drive capacity check, no archive created, billing/restore not verified). No object paths, archive identifiers or credentials included. Commit cb3834d9c703cb8dde91cb3d23567fc9be8cc584; targeted synthetic test commit 69f76df02b6194de9ad7d77fa3625bef96a0d82f, result pending.
- Actual preflight not dispatched: available GitHub connector has no workflow dispatch action; existing authenticated Super Admin UI or GitHub Actions manual workflow can request it. Use preflight_only=true, existing acknowledgment BACKUP_PRODUCTION_STORAGE_READ_ONLY in Actions, or separate PREFLIGHT_PRODUCTION_STORAGE_READ_ONLY acknowledgment in Admin. Leave incremental_base empty unless an exact verified archive is known. No new permissions, token acquisition, or schedule changes attempted.
- Do not claim completion of R2 (locked by owner strict ₹0 policy), native app integration (branch divergence), private migration (no cost-safe destination), actual backup/restore (requires current quota and verified archive), or automatic billing monitoring (no authoritative usage API). Existing public PDF and video catalogues require approved content. Continue only with these specific remaining gates; do not recreate completed modules or run needless production downloads.

## Website Health backup visibility fix — 2026-12-14
- Owner screenshot showed the Backup & Recovery tab rendering only Cloud Workflow Monitor, with no manual control. Source inspection confirmed AdminManualBackup was mounted in the separate backup module but not the health backup tab. Fixed existing tab to mount both AdminManualBackup and AdminCloudWorkflowStatus (d3812fbb5cfd519cdc61459292b76ee13f0e4321). Existing demo-mode exclusion and backend Super Admin checks remain unchanged.
- Deployment pending at time of fix; do not claim authenticated rendering or an actual preflight/backup until verified. The historical Hosted storage recovery failure shown in the screenshot is not resolved by this UI fix. No restore, backup, or destructive action run.
 
## Recovery monitor clarification — 2026-12-14
- Backup tab visibility fix deployed successfully in run 49265149021; authenticated rendering is still to be confirmed by the owner.
- Historical recovery evidence in docs/exam-server-autosave-production-release-2026-11-24.md: successful byte recovery run 47383315046 and MIME recovery run 47396685028 (job outcomes independently checked today). The later 5 December documented checkpoint records 95 objects with matching sizes, MIME and normalized custom metadata; seven original owners and real restored-account login remain unresolved. This is historical evidence, not current full recovery.
- The failed latest byte recovery run visible in owner's screenshot has not been identified by run ID; connector does not list runs by workflow and public API retrieval failed. Do not infer failure cause or rerun restore to clear indicator.
- Existing Cloud Workflow Monitor now distinguishes byte, MIME and custom metadata recovery, adds direct latest-run links and consistent IST timestamps, and explicitly retains independent stage outcomes (d8d4e87d987f01dc9dd60fde8cec7ada151d2b6d). Latest deployment pending. No backup or restore triggered, no data changed. Next: inspect exact failed run ID and job log; obtain current free quota and owner-side preflight before any real backup; preserve recovery quarantine and NO_GO gate.

## Recovery availability checkpoint — 2026-12-14
- Recovery monitor release run 49267916129: build, deployment and live guest browser verification all SUCCESS. Actual authenticated admin render not independently checked.
- Current Supabase project status checked through management connector: Production krishan-sir-lms ACTIVE_HEALTHY; existing ksol-cloud-recovery INACTIVE. Read-only recovery catalog SQL rejected with "Database is possibly not accessible at the moment". Current recovery inventory, quarantine and ownership cannot be independently checked while inactive. This is a current blocker, not proof of the cause of the historical failed 5 December run.
- Exact failed run ID still unavailable: workflow-list API inaccessible, browser connector has no originating context, and commit-scoped lookup did not identify it. Existing admin monitor now offers direct Latest run link. Obtain the exact run ID or sanitized failure phase before changing restore code. Do not rerun historical restore, create projects, or activate a paid tier to clear indicators.
- Existing recovery project may be resumed by the owner via its Supabase dashboard only if the free plan can be retained. Once active, start with read-only inventory and quarantine checks, not restore. Existing Production and Preview remain untouched. Full recovery remains NOT_VERIFIED / NO_GO. No backup/preflight dispatch, source payload transfer, data deletion or project activation performed.
 
## Existing recovery target resumed — 2026-12-14
- Owner resumed the existing ksol-cloud-recovery project; management status ACTIVE_HEALTHY confirmed at 10:56 UTC. No new project or restore initiated by this work.
- Read-only live recovery catalog: database 16,725,683 bytes, six private buckets, zero public buckets, 95 objects totaling 368,958,372 bytes, zero objects with missing/generic MIME metadata. Inventory count and size match the documented 5 December snapshot; current object checksums and latest Production parity have not been tested.
- Both restrictive Storage quarantine policies on buckets and objects verified with USING false and WITH CHECK false for anon/authenticated. A third restrictive result-card policy also exists. 17/17 Auth accounts currently banned, zero sessions and refresh tokens; 43 public-schema base/partitioned tables, zero with direct anon/authenticated SELECT/INSERT/UPDATE/DELETE grants. No security policy changed.
- Zero Storage objects have owner_id set; historical original owner restoration remains unresolved. Full recovery NOT_VERIFIED/NO_GO; no new payload transfer, restore, or paid activation. Native Supabase dashboard backup indication does not attest external encrypted Drive archives.
- Next: obtain exact historical failed workflow run ID and current official free egress headroom; perform existing read-only backup preflight before actual backup. Keep recovery quarantined; no need to repeat successful historical restore solely for monitor status.

## Production vs recovery metadata reconciliation — 2026-12-14
- Read-only inventory comparison after recovery resume: Production 150 objects / 458,949,743 bytes; Recovery 95 objects / 368,958,372 bytes. Matched identities using hashes of bucket and object key in memory only; no object names, identifiers, personal records or payloads logged to repository.
- All 95 recovery objects have a corresponding production key and matching recorded byte size and MIME. 90 matching full-length hexadecimal ETags, five PPT originals lack comparable ETags; zero observed ETag mismatches, zero recovery-only keys, zero unknown sizes. ETags are metadata, not fresh byte checksums, and inventories were read sequentially.
- Production-only objects: 48 result-card PDFs (86,800,956 bytes), five slide/cover objects (2,177,536 bytes), one teacher photo (14,984 bytes), one teacher resume (997,895 bytes). Total 55 objects / 89,991,371 bytes. All are retained in existing private storage.
- Planning example only: if an independently verified encrypted Drive archive permits reuse of all 95 matching objects, two source reads of the 55 additional objects would total 179,982,742 payload bytes; a full export plus recheck would total 917,899,486 bytes, before overhead/retries. Recovery metadata is not evidence of Drive archive reuse eligibility; actual preflight requires exact base manifest, full source hashes, and free billing capacity.
- No actual backup, migration, restore, data deletion or paid activation. Next: use existing read-only Preflight with approved exact prior encrypted archive, review current official billing headroom, and inspect exact historical failed run before changing restore logic. Keep recovery quarantine and NO_GO gate.
 
## Explicit historical backup checkpoint — 2026-12-14
- Reviewed successful 5 December encrypted Storage backup run 47541113721, job 145740031027: independent archive readback VERIFIED for 95 objects, full restore NOT_VERIFIED/NO_GO. Private archive directory identity was not exposed in logs. Organization subscription confirmed Free; current billing usage unavailable through connector.
- Added explicit VERIFIED_2026_12_05 selector to existing manual incremental worker (6ea813adecbb4e003325de4380396ea8a8e6fa5c). Uses the previously approved recovery time window, requires exactly one syntactically valid candidate, validates production manifest and expected 6 buckets / 95 objects / 368,958,372 bytes, checks exact archive object listing, retains fresh byte and source MD5 checks for actual reuse. No automatic latest selection; an ambiguous, missing or mismatched archive fails closed. This selector is a named historical candidate, not a claim of newly verified archive bytes.
- Targeted synthetic tests added (7b578bfef7a65142329b01c5361d62ce73dda303); initial run 49271239753 cancelled, subsequent result pending. Workflow input description updated 26d3d2f52e123f5e04782d34a826943d8ba6214a. Existing Super Admin backup Edge Function v9 ACTIVE, verify_jwt=true, allows exact archive ID or the explicit named checkpoint (41355b61afd1af23e2777c16c71cdadab6a025c0). Admin button selects checkpoint explicitly (42ffe6484d2bf8278417335ca6412c08659b0108); deployment pending at check.
- No actual preflight or backup dispatched. Owner can use the existing storage preflight mode and the new checkpoint button once deployed; first verify readiness, then use PREFLIGHT_PRODUCTION_STORAGE_READ_ONLY. Actual backup must await official current usage and successful preflight. No paid service, database change, original deletion or restore. Historical failure log still unavailable.
 
## Resume instruction
Continue KSOL Universal Storage & Resource Management System V1 from this file in tcoe96096/krishansironline main. Inspect current HEAD and evidence first. Work on remaining steps only; keep live safety, INR 0 priority, no paid activation or destructive SQL, and no private exposure. Update this plan with actual commit/run evidence, blockers and next action after each meaningful milestone.
