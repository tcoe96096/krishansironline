# Verified mobile OAuth links — activation checklist
Proposed exact route: https://krishansir.online/mobile-auth/callback (not deployed).
Android: choose final release signing certificate, obtain SHA-256 fingerprint, publish /.well-known/assetlinks.json for online.krishansir.app, use autoVerify HTTPS intent filter restricted to callback path, verify with adb app links commands on physical device. Debug signing must not be trusted on production domain.
iOS: obtain actual Apple Team ID and signed app capability, publish /.well-known/apple-app-site-association with exact app identifier and callback path, configure associated domains entitlement and validate signed device flow. Simulator is not a substitute.
Supabase: isolated project allowlist for exact callback path and nonce query handling; verify Google provider, test PKCE code exchange and reject wrong account/role, expired/replayed/foreign callback. Never use broad wildcard redirects. Preserve current website OAuth routes.
Until all checks succeed do not publish association files, add production redirect allowlists, enable Google UI, or log callback URLs. Review whether GitHub Pages can serve both files without redirection. Code exchange is memory-only and has no platform binding. Secure vault restore/refresh and logout integration remain separate gates. Apple signing/team details not yet supplied.

Shared browser handoff contract and conditional teacher Google button added to configured runtime. It obtains platform-generated PKCE material, invokes an optional platform browser, accepts only the existing strict callback contract and clears abandoned pending attempts in a non-cancellable cleanup. No native browser launcher or association files are enabled, no callback URL is manually entered, no production allowlist or credentials changed. Platform verified-link implementation and signed-device testing still required. The default app supplies no browser and remains disconnected.

## Review-only association preparation

Run from the repository root after independently confirming the permanent Android
release certificate fingerprint (from the signed APK, not its debug build) and
the actual Apple Team ID from the intended signed iOS provisioning identity:

```sh
python3 scripts/prepare_mobile_auth_links.py --android-sha256 "<release certificate SHA-256>" --apple-team-id "<actual Team ID>" --confirm-release-identity "REVIEW VERIFIED IDENTITIES"
```

The script checks input formats and writes the two association documents only to
`android/build/mobile-auth-link-review/`. It cannot establish that the supplied
identities are genuine. Do not commit these review outputs or publish them
automatically. No signing private key or token is needed. Android assetlinks
delegates URL handling to the signed app; the eventual manifest must restrict
the intent filter to the exact HTTPS host and callback path. The iOS association
restricts its path to the same callback. Before publication, confirm the actual
signed app identifiers and domain, serve both association documents over HTTPS
without redirects, verify actual device association, and exercise PKCE end to
end with the existing Supabase Google provider, including nonce preservation and
single-use callbacks. Keep the existing website redirects unchanged.
The current native student/teacher Google pilot stays disabled; these are
preparation files only, not a working browser handoff.
