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
