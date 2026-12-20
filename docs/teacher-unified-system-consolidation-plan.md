# Unified Teacher System — Consolidation Plan

Status: review-only proposal. No production activation, database migration, merge to main, or deployment is authorized by this change.

## Goal

Present Teacher Core Beta and Teacher V2 as one Teacher System with one registration-to-dashboard journey, one permission model, and a single validation workflow. Preserve existing capabilities; consolidate duplicated orchestration and tests only where coverage is retained.

## Existing capability inventory

### Teacher identity and lifecycle
- Google-based teacher sign-in and separate registration/dashboard callbacks.
- Teacher application with qualifications, experience, requested class/subject/work scopes and declaration evidence.
- Admin review states including pending, approved, rejected and suspended.
- Verified profile snapshot and assignment display.
- Employee ID, QR/barcode and printable employee card.

### Private identity documents
- Private teacher photograph with server capability checks and Storage access controls.
- Private resume upload with server reservation/finalization and content preflight.
- Resume quarantine/scanner-related controls and reviewer status summaries.
- No public photo/resume URL should be introduced.

### Academic workspaces
- Teacher-scoped study-material drafts and admin review.
- Assessment/test drafts and review workspaces.
- Competitive-exam authoring and publication controls.
- Publication remains a separate, explicit admin-controlled action.

### Administration and governance
- Super Admin review and queue controls.
- Fixed roles, custom permissions and class/subject/work-type scope.
- Independent verification, RPC grant audit, migration safety and activation-readiness checks.
- Read-only preview assembly and synthetic browser contracts.

## Consolidation decisions

1. Keep the existing Teacher portal entry point and compose the existing V2 modules within it; avoid a second competing teacher portal.
2. Retain all unique feature tests, security tests, SQL static checks and browser smoke scripts.
3. Run the broad `tests/teacher*.test.ts` and `tests/teacher*.test.mjs` suite once in the unified workflow instead of repeating overlapping explicit lists.
4. Replace the two overlapping Teacher validation workflows with one unified no-deployment workflow.
5. Preserve distinct browser contracts for registration/approval, integrated site, active guest access, photo preview, private photo and private resume.
6. Keep the independent resume-scanner production/self-test workflows separate; they have a different operational purpose and must not be silently disabled.
7. Do not delete feature components, migrations, SQL proposals or tests merely because their names contain Beta or V2.

## Safety boundaries

- Client-side feature flags are presentation gates only; server RPC checks and Supabase RLS remain authoritative.
- Proposed SQL is parsed/static-audited only; no SQL is executed against Supabase.
- Synthetic browser tests must use test Supabase placeholders and mock data.
- No production activation, real teacher data migration, policy change, deployment or merge is part of this PR.

## Known validation blocker

The existing validation workflows run `npm run lint`, which maps to `tsc --noEmit`. Earlier PR runs failed at this step, so later checks did not execute. The consolidated workflow preserves this gate; it does not mask or bypass TypeScript errors. Root-cause remediation should be handled as a separately reviewed, scoped change after the exact current compiler output is captured.

## Follow-up audit before production readiness

- Map every Teacher SQL proposal to deployed migration status and dependent RPC/table/storage policy.
- Verify role and scope enforcement for every admin/staff action.
- Confirm resume scanner operational readiness and reviewer quarantine restrictions.
- Verify all route links and end-to-end registration, approval, login, dashboard and assignment lifecycle.
- Review test coverage for any gaps created by combining browser checks.
- Obtain explicit approval before any database activation, production merge or deployment.
