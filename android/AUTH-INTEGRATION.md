# Mobile authentication integration
Source contract audited against website main at cf18e3f978585f7b391608aeb20b81e43927f208:
- src/lib/supabase.ts: real email or normalized Indian mobile -> student.<91digits>@login.krishansir.online.
- src/context/AuthContext.tsx: Supabase email/password sign-in; student profile must have approval_status=approved, account_status=active, deleted_at=null. Missing profile or error denies access. Metadata and UI are not authority.
- src/components/GoogleStudentRegistration.tsx: Google OAuth currently returns to website student dashboard.
- src/components/TeacherSiteWorkspace.tsx: teacher Google OAuth; authentication does not grant teacher role.

Mobile integration is not active. No credentials are requested, stored or transmitted by the prototype.
Next: configure environment-specific public URL and publishable key; verify role and lifecycle through server/RLS, add secure OS session storage and refresh/revocation, configure platform OAuth callbacks with PKCE, ensure teacher permissions via server contracts, test account lifecycle and cross-client sign-out. Never use service-role keys in either app. No production changes authorized by this document.

## Student REST adapter (review-only)
Shared Kotlin adapter uses explicit HTTPS project configuration and publishable keys only. It obtains a password session, checks the authenticated user's exact student profile and lifecycle via RLS, rejects missing/duplicate/foreign/inactive records, and attempts local sign-out on denial. Test fixtures use Ktor MockEngine, never live accounts. No production config, network permission, UI binding, refresh persistence, Google OAuth, or teacher authorization is enabled. Before activation: verify RLS in an isolated environment, secure platform storage, token refresh/revocation and expiry, account switching, PKCE and teacher-specific authorization. A failed revocation must not unlock the app. Existing server-side authorization remains authoritative.

## Session lifecycle (review-only)
Memory-only controller serializes sign-in, account switching and sign-out, clears local authorization before revocation, rejects absent/invalid token lifetime, and checks expiry using a monotonic deadline before protected access. No persistent token storage, refresh, automatic foreground lifecycle hook, or UI binding is enabled. Synthetic tests cover failed revocation during account switching and missing expiry. No production activation.

## Student login screen binding (review-only)
Internal KsolContent accepts a controller dependency; the public Android/iOS entry point passes null. The bound screen masks passwords, never save-restores credentials, handles busy/error/signed-out states, and checks expiry while displayed. The unconfigured build still does not collect passwords or connect to live accounts. Protected dashboard navigation, app-wide background/foreground lifecycle, real endpoint configuration, persistent Keychain/Keystore storage and OAuth remain separate integration gates.

## Platform vaults (review-only)
Android: AES-256/GCM via Android Keystore, generated random IV, authenticated version-specific context, atomic ciphertext in noBackupFilesDir, key-first deletion. iOS: non-synchronizing generic-password Keychain item with WhenUnlockedThisDeviceOnly accessibility. Both limit opaque data to 32 KiB and fail closed on read errors; no password persistence. Neither is connected to the session controller. Before enabling: device tests for roundtrip, tampering, overwrite, clear, locked device, backup/reinstall and key loss; ensure uninstall/reinstall clears any retained iOS Keychain item; enforce single instance, serialize operations, bind stored state to environment/account, revalidate session with server after restore, handle refresh rotation and clear/revocation failure. No production credentials stored. CI no longer cancels a running mobile build on a subsequent push, to permit iOS verification.

## Teacher authorization (review-only)
Existing website uses Google sign-in and teacher_v2_snapshot(p_user_id). The mobile adapter verifies token identity via /auth/v1/user, calls that existing RPC with the authenticated ID, requires the matching approved snapshot and valid KSOL employee ID, and displays only valid active class/subject/work assignments. No metadata-based role inference, self-requested assignments, admin access, teacher writes or new database migrations. OAuth PKCE, verified provider policy, platform callback, expiry/session binding and server-side RLS/RPC review remain activation gates. Synthetic fixtures cover identity and assignment validation.

## Google PKCE preparation (review-only)
Native Android SecureRandom/SHA-256 and iOS SecRandomCopyBytes/CryptoKit produce independent verifier and nonce. Shared flow constructs Supabase Google authorize URL (S256), binds target role and callback nonce, uses a five-minute monotonic deadline, rejects foreign/duplicate/fragment callbacks and consumes a valid code once. Callback path is a proposed HTTPS route, not configured or published. Code exchange, provider identity verification, verified App Links/Universal Links, callback preservation and Supabase allowlist integration must be tested before activation. Do not log URL or tokens. No production redirect or database change.

## Google code exchange (review-only)
Added PKCE token exchange adapter with server user identity, verified Google identity, exact student lifecycle or approved teacher snapshot, expiry, and best-effort local revocation on denial. Synthetic mock tests; no browser launch, platform entrypoint, live token storage or production configuration. See android/MOBILE-AUTH-LINKS.md for verified links prerequisites.

## Dashboard layout (development preview)
Shared native student and teacher dashboard overviews are visible in the respective portal screens. Student cards navigate to existing public development screens for study, tests, GK and results. No mock grades, personal details, teacher assignments, protected routes or authorization are fabricated. Teacher cards remain noninteractive until server permissions and live services are integrated. Production entry points remain unconfigured.

## Public catalog adapters (review-only)
Read-only Ktor queries match existing website ksol_presentations and tests tables. Selects explicit public metadata only, requires ready/published study records and published tests, excludes questions/answer keys, bounds page size, rejects malformed responses, and defaults missing download permission to false. No original file download, test attempt, network binding or live credentials. Current Affairs source is generated TypeScript on main (dailyCurrentAffairs.ts, automaticCurrentAffairs.ts and translations); a stable public JSON feed from the same daily pipeline is still required, not a duplicate database. Before activation verify actual public grants/RLS and the response schema, including legacy formats/audience, on isolated project and bind UI with retry/pagination.

## Native study viewer (review-only)
Optional injected study library and full-window dialog with horizontal swipe pager, page counter, class/search filter, retry, image type/dimension validation and fresh published/ready checks. Uses existing converted PNG storage pages for PPT/PDF/DOCX, not original files. Download permission is rechecked and displayed only; original export is intentionally absent. No production configuration or network binding; initial catalogue page only. Verify actual storage RLS and API path, streaming byte limits, multi-page catalogue, revocation while displaying, native fullscreen/gesture/device tests before activation.

## Native examination session state
See android/MOBILE-EXAMINATION.md. Added shared question navigation, saved-answer restore, monotonic deadline, revision guards, manual/expiry submission state and server confirmation checks. RPC wiring and actual exam UI remain pending.

## Shared runtime composition
MobileRuntime owns distinct auth/catalog/study engines, optional public current-affairs client and per-session result/notification factories. ConfiguredKsolApp injects these into the existing screens and native PDF interfaces. Default KsolApp is unchanged and remains disconnected. Runtime owner must sign out before close/replacement; no live endpoint, publishable key, token, database action, exam start or teacher OAuth activation was added. Mock construction fixture tests no network calls or default news client. Platform configuration, explicit approved test environment, live question snapshot contract, teacher sign-in, push delivery and combined device testing remain outstanding.

Teacher runtime now owns Google PKCE exchange and approved teacher access clients; serialized memory-only controller validates one-time callback, handles denial and expiry, refreshes server approval and revokes on logout. Optional teacher portal shows verified name, employee ID and active multi-class/subject/work assignments. No platform callback registration, actual Google browser launch, student/teacher simultaneous-session policy or teacher mutations enabled; default entry is still disconnected. Build and device validation pending. No production changes.
