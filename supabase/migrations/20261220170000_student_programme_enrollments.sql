-- Multi-programme learner enrollment foundation.
-- Additive only: does not alter student_profiles, registration triggers, tests or history.
create table if not exists public.student_programme_enrollments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.student_profiles(user_id) on delete restrict,
  programme_id uuid not null references public.academic_catalogue_programs(id) on delete restrict,
  enrollment_status text not null default 'pending'
    check (enrollment_status in ('pending','active','paused','archived')),
  requested_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint student_programme_enrollments_review_pair
    check ((reviewed_at is null and reviewed_by is null) or (reviewed_at is not null and reviewed_by is not null))
);

create unique index if not exists student_programme_enrollments_one_live_pair
  on public.student_programme_enrollments(student_id, programme_id)
  where enrollment_status <> 'archived';

create index if not exists student_programme_enrollments_student_status_idx
  on public.student_programme_enrollments(student_id, enrollment_status, created_at desc);

create index if not exists student_programme_enrollments_programme_status_idx
  on public.student_programme_enrollments(programme_id, enrollment_status);

alter table public.student_programme_enrollments enable row level security;

drop policy if exists student_programme_enrollments_read_own on public.student_programme_enrollments;
create policy student_programme_enrollments_read_own
  on public.student_programme_enrollments for select to authenticated
  using (student_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists student_programme_enrollments_request_own on public.student_programme_enrollments;
create policy student_programme_enrollments_request_own
  on public.student_programme_enrollments for insert to authenticated
  with check (
    student_id = (select auth.uid())
    and enrollment_status = 'pending'
    and reviewed_at is null
    and reviewed_by is null
    and exists (
      select 1 from public.student_profiles sp
      where sp.user_id = (select auth.uid())
        and sp.approval_status = 'approved'
        and sp.account_status = 'active'
        and sp.deleted_at is null
    )
    and exists (
      select 1 from public.academic_catalogue_programs p
      where p.id = programme_id and p.status = 'published'
    )
  );

drop policy if exists student_programme_enrollments_admin_manage on public.student_programme_enrollments;
create policy student_programme_enrollments_admin_manage
  on public.student_programme_enrollments for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

comment on table public.student_programme_enrollments is
  'Multiple programme enrollments per learner. Student requests are pending only; authorized admins review and activate. Legacy student_profiles fields remain authoritative for legacy flows.';
