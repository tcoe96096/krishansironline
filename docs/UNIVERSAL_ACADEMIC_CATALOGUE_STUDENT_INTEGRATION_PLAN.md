# Universal Academic Catalogue — Student Integration Plan

## Current verified state

- The admin catalogue foundation defines bilingual categories, programmes, subjects and chapters.
- Admin editors can associate optional catalogue IDs with study videos, presentations, question-bank sets and mock-test series.
- The Test Editor now includes the cascading catalogue picker and sends the three IDs in its save payload.
- A draft migration adds nullable catalogue references to `tests` and updates `admin_save_test` to validate programme → subject → chapter ownership before saving.
- `admin_get_test_for_edit` returns `to_jsonb(t)`, so the added columns will be included automatically after the migration is applied.
- The live student profile schema currently uses legacy fields such as `learner_type`, `class_level`, `target_exam`, `course`, `learning_interest` and `additional_target_exams`. It has no stable catalogue programme/subject enrollment IDs.
- Student test visibility currently branches between school class matching and competitive target-exam matching. It does not yet authorize a general course, degree, training or custom programme.
- Student study-material browsing remains class-level 6–12 based. Presentation and video records still retain legacy class/subject/chapter fields.

## Required student-side architecture

1. **Profile/enrollment identity**
   - Add optional stable catalogue programme enrollment references to student profiles.
   - Support multiple enrollments where learners may study more than one course or prepare for more than one exam.
   - Preserve all existing profile fields and approval/account-status controls.
   - Keep legacy class and target-exam matching active during migration.

2. **Content eligibility**
   - Tests, mock series, presentations, videos and future learning resources should carry optional catalogue programme/subject/chapter references.
   - Define one shared eligibility rule: published content is visible only when the learner has an approved/active matching enrollment, or when content is explicitly public.
   - Do not infer access from a free-text course name or subject label.
   - Keep attempt limits, test ownership, answer-key privacy and existing result history unchanged.

3. **Student experience**
   - Add a programme/course switcher to the Student Dashboard.
   - Render subjects and chapters from the selected programme, rather than hardcoded class tabs.
   - Show multiple active programmes without mixing their content.
   - Retain a legacy school-class view for existing students until they are migrated or choose a new programme.

4. **Admin publishing governance**
   - Catalogue rows and content metadata remain drafts until review.
   - Publishing must go through the existing immutable review snapshot and Super Admin approval flow.
   - Do not expose a direct publish path from the new catalogue editor.
   - Archived catalogue records must not be selectable for new content; historical records and attempts remain readable.

## Safe implementation sequence

- Phase A: complete admin persistence and edit/restore paths for every supported content type.
- Phase B: design profile enrollment tables/columns and RLS policies; audit registration, approval, profile-edit and account-suspension flows before changing them.
- Phase C: implement shared server-side learner eligibility and test-list filtering; verify test-start RPCs independently so hidden tests cannot be started by guessing IDs.
- Phase D: implement Student Dashboard programme switcher and universal study-material navigation.
- Phase E: update mock-series and progress/report queries to use stable catalogue IDs while retaining legacy fields.
- Phase F: end-to-end tests for school, competitive, degree, training, multiple enrollments, archived programmes, suspended students, historical attempts and unauthorized cross-programme access.

## Explicit non-actions

- No Supabase migration has been applied.
- No production merge or deployment has been performed.
- No existing student profiles, test rows, answer keys, attempts, results or legacy class records have been rewritten.
- Do not treat the current admin picker as proof that student-side universal access is complete.

## Registration, profile lifecycle and RLS audit (20 Dec 2026)

Read-only checks of the live Supabase project and the feature branch found:

- `student_profiles` is the single learner identity row keyed by `user_id`. It contains legacy fields plus `learner_type`, `target_exam`, `course`, `learning_interest`, and lifecycle fields.
- The table currently has only two profile policies: admins manage profiles; a student can read their own profile. No student self-update policy is present. Profile edits therefore must continue through controlled server-side/admin paths rather than direct client updates.
- The auth trigger `handle_new_student_profile` is school-only and requires class 6–12, name, roll number and school. It must not be repurposed as the universal registration path.
- The existing Google learner registration function supports four legacy learner categories (school, competitive, higher, general). It stores free-text course/exam fields and currently does not create stable catalogue enrolments.
- The email OTP finalization path is school-specific and validates verified email, guardian contact and profile lifecycle before approval. Keep this path unchanged until a separate universal onboarding flow is designed.
- `student_account_is_eligible` requires approved + active + not deleted. This lifecycle gate must remain mandatory for every catalogue enrollment and content access check.
- Admin student management already edits legacy profile fields and controls approval/account lifecycle. Catalogue enrollment editing should be a separate, permission-checked panel; do not overload or silently change the legacy profile form.

### Required implementation decision

Use a separate `student_programme_enrollments` relation rather than putting a single programme ID on `student_profiles`. This supports multiple courses/exams per learner and preserves the current profile identity and lifecycle row. Proposed fields: stable UUID, student user_id, programme_id, enrollment_status (pending/active/paused/archived), created/updated timestamps, and approval metadata. Enforce one non-archived enrollment per student/programme with a unique partial index. Student self-service may request an enrollment but cannot activate it; activation must follow the existing approval governance. RLS must allow a learner to read their own enrollments and request only pending enrollment rows; admins can review/activate within their authorized scope. A trigger/RPC must reject activation for unapproved, suspended or deleted profiles and archived programmes.

### Next safe implementation order

1. Add the enrollment schema and RLS in a new additive migration (not applied yet).
2. Add an Admin Student Management enrollment review/editor with audit trail.
3. Add a student programme request flow that never changes approval_status/account_status.
4. Add shared server-side eligibility checks to test list and test-start RPCs before exposing catalogue programmes to students.
5. Only then add dashboard programme switcher and universal material browsing.

No live database changes, profile rewrites, registration-flow changes, merges or deployments were made during this audit.

## Enrollment schema draft added

- Added `supabase/migrations/20261220170000_student_programme_enrollments.sql` on this feature branch.
- It creates a separate multi-programme enrollment table, a partial unique index preventing duplicate non-archived student/programme pairs, and indexes for learner/programme status lookups.
- RLS permits learners to read their own enrollments and submit only `pending` requests for published programmes when their profile is approved, active and not deleted.
- Only authorized admins can review and change enrollment status. Learners cannot activate or edit their own requests through the table policies.
- The migration is a draft in GitHub only. It has NOT been applied to Supabase.
- Content access must still re-check the learner lifecycle and active enrollment server-side at read/start time; enrollment status alone is never an access token.

## Student and admin enrollment UI draft (20 Dec 2026)

- Added `src/components/AdminStudentEnrollments.tsx` and integrated an **Enrollments** tab into the Admin Student inspector. Admins can assign a programme and move existing requests among pending, active, paused and archived states. Admin assignment requires a verified signed-in admin identity.
- Added `src/components/StudentProgrammeSwitcher.tsx` and placed it in the Student Dashboard for approved, active learners. It lists active enrollments and lets the learner request another published programme; learner requests are pending only.
- These UI components depend on the new enrollment/catalogue migrations being applied in a non-production test environment before runtime validation. No migration has been applied.
- **Security implementation follow-up:** migration `20261220190000_student_catalogue_test_access.sql` and `20261220200000_student_catalogue_media_access.sql` add RLS and attempt-start checks. The later additive migration `20261220210000_student_catalogue_access_lifecycle_guard.sql` centralizes those checks, also requires the programme to remain published, and rejects invalid admin activation of enrollments. Student list filtering is a presentation layer only; RLS and RPC checks remain authoritative.
- The new access-hardening migration is staged on the PR branch only. It has not been applied to any Supabase project. Catalogue-linked student content must remain unpublished until the full migration chain has been reviewed and validated in an isolated test environment.
- Pull request #309 remains open and draft. Current GitHub snapshot reports mergeable=false; investigate the branch/base conflict before requesting review. No workflow run result was returned for the latest head commit.
## Shared catalogue eligibility hardening (20 Dec 2026)

- Added a single server-side predicate, `student_has_active_programme_access`, checking the authenticated learner lifecycle, active enrollment and current programme publication status.
- Reused that predicate in published-test RLS, the security-invoker test summary, mock-series/media metadata and slide/original-file Storage policies.
- Updated `start_test_attempt` to enforce the same predicate before returning or creating an attempt. The server-draft start RPC delegates to this function, so catalogue eligibility is rechecked on start/resume.
- Added a database trigger rejecting enrollment activation unless the signed-in admin is recorded as reviewer, the student is approved/active/not deleted, and the programme is published.
- Paused/archived enrollments and archived/unpublished programmes do not grant linked test or media access. Existing unlinked legacy content retains its previous access rules.
- Added source-contract regression coverage for the shared predicate and activation guard.
- This migration is staged on the PR branch only. It has not been applied to any Supabase project and requires SQL review plus isolated test-environment validation before production approval.
