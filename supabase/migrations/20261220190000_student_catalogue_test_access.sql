-- Enforce catalogue programme eligibility at the database read and attempt-start boundaries.
-- Additive security hardening. Apply only after the catalogue and enrollment migrations.
-- Legacy tests with no catalogue_program_id retain their existing published visibility.

drop policy if exists "published tests are readable" on public.tests;
create policy "published tests are readable"
  on public.tests
  for select
  to anon, authenticated
  using (
    is_published = true
    and (
      catalogue_program_id is null
      or (
        (select auth.uid()) is not null
        and public.student_account_is_eligible((select auth.uid()))
        and exists (
          select 1
          from public.student_programme_enrollments e
          where e.student_id = (select auth.uid())
            and e.programme_id = tests.catalogue_program_id
            and e.enrollment_status = 'active'
        )
      )
    )
  );

-- The view must honor the underlying tests table RLS rather than bypass it.
create or replace view public.ksol_published_test_summary
with (security_invoker = true)
as
select
  id,
  title,
  class_level,
  audience_type,
  target_exam,
  subject,
  chapter,
  duration_minutes,
  total_marks,
  attempt_limit,
  updated_at,
  catalogue_program_id,
  catalogue_subject_id,
  catalogue_chapter_id,
  case
    when jsonb_typeof(questions) = 'array' then jsonb_array_length(questions)
    else 0
  end as question_count
from public.tests
where is_published = true;

-- Keep all existing lifecycle, resume, Google verification, locking and attempt-limit
-- behavior. Catalogue tests additionally require an active, approved learner enrollment.
create or replace function public.start_test_attempt(p_test_id text)
 returns public.test_attempts
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_test public.tests%rowtype;
  v_profile public.student_profiles%rowtype;
  v_count integer;
  v_attempt public.test_attempts%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;

  select * into v_profile
  from public.student_profiles
  where user_id = auth.uid()
  for share;

  if not found then raise exception 'Complete your student profile first'; end if;
  if v_profile.approval_status <> 'approved' then
    raise exception 'Student registration is awaiting admin approval';
  end if;
  if v_profile.account_status <> 'active' or v_profile.deleted_at is not null then
    raise exception 'Student account is not active';
  end if;

  perform pg_advisory_xact_lock(hashtext(auth.uid()::text || ':' || p_test_id));

  select * into v_test
  from public.tests
  where id = p_test_id and is_published = true;

  if not found then raise exception 'Test is not available'; end if;

  -- A catalogue-linked test requires a live enrollment; legacy tests keep
  -- their existing school/competitive audience behavior.
  if v_test.catalogue_program_id is not null and not exists (
    select 1
    from public.student_programme_enrollments e
    where e.student_id = auth.uid()
      and e.programme_id = v_test.catalogue_program_id
      and e.enrollment_status = 'active'
  ) then
    raise exception 'An active programme enrollment is required' using errcode = '42501';
  end if;

  -- Registration category is a learning preference, not an access restriction.
  if v_test.audience_type is null or v_test.audience_type not in ('school','competitive') then
    raise exception 'Unsupported test audience';
  end if;

  update public.test_attempts
  set status = 'expired'
  where student_id = auth.uid()
    and test_id = p_test_id
    and status = 'in_progress'
    and expires_at <= now();

  select * into v_attempt
  from public.test_attempts
  where student_id = auth.uid()
    and test_id = p_test_id
    and status = 'in_progress'
    and expires_at > now()
  order by attempt_number desc
  limit 1;

  if found then return v_attempt; end if;

  -- Only new attempts require verified Google identity; existing attempts can resume.
  if not private.ksol_my_google_verification() then
    raise exception 'Complete your one-time Google verification before starting a new test'
      using errcode = '42501';
  end if;

  select count(*) into v_count
  from public.test_attempts
  where student_id = auth.uid() and test_id = p_test_id;

  if v_count >= v_test.attempt_limit then
    raise exception 'Attempt limit reached';
  end if;

  insert into public.test_attempts(student_id, test_id, attempt_number, expires_at, total_marks)
  values (
    auth.uid(),
    p_test_id,
    v_count + 1,
    now() + make_interval(mins => v_test.duration_minutes),
    v_test.total_marks
  )
  returning * into v_attempt;

  return v_attempt;
end;
$function$;

comment on policy "published tests are readable" on public.tests is
  'Published legacy tests remain readable; catalogue-linked tests require the learner to be approved, active and actively enrolled in the linked programme.';
