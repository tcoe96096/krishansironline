# Mobile authentication integration
Source contract audited against website main at cf18e3f978585f7b391608aeb20b81e43927f208:
- src/lib/supabase.ts: real email or normalized Indian mobile -> student.<91digits>@login.krishansir.online.
- src/context/AuthContext.tsx: Supabase email/password sign-in; student profile must have approval_status=approved, account_status=active, deleted_at=null. Missing profile or error denies access. Metadata and UI are not authority.
- src/components/GoogleStudentRegistration.tsx: Google OAuth currently returns to website student dashboard.
- src/components/TeacherSiteWorkspace.tsx: teacher Google OAuth; authentication does not grant teacher role.

Mobile integration is not active. No credentials are requested, stored or transmitted by the prototype.
Next: configure environment-specific public URL and publishable key; verify role and lifecycle through server/RLS, add secure OS session storage and refresh/revocation, configure platform OAuth callbacks with PKCE, ensure teacher permissions via server contracts, test account lifecycle and cross-client sign-out. Never use service-role keys in either app. No production changes authorized by this document.
