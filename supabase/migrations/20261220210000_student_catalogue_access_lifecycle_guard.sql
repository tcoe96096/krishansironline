-- Centralize catalogue access checks and prevent stale/invalid active enrollments.
-- Additive hardening: legacy unlinked content keeps its existing access rules.

create or replace function public.student_has_active_programme_access(p_programme_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $function$
  select (select auth.uid()) is not null
    and p_programme_id is not null
    and public.student_account_is_eligible((select auth.uid()))
    and exists (
      select 1 from public.academic_catalogue_programs p
      join public.student_programme_enrollments e on e.programme_id = p.id
      where p.id = p_programme_id and p.status = 'published'
        and e.student_id = (select auth.uid()) and e.enrollment_status = 'active'
    );
$function$;

-- No caller-supplied learner identity: anonymous calls always return false.
revoke all on function public.student_has_active_programme_access(uuid) from public;
grant execute on function public.student_has_active_programme_access(uuid) to anon, authenticated;

create or replace function private.guard_student_programme_enrollment_activation()
returns trigger language plpgsql security definer set search_path = ''
as $function$
begin
  if new.enrollment_status = 'active' then
    if new.reviewed_at is null or new.reviewed_by is null
       or new.reviewed_by is distinct from (select auth.uid()) then
      raise exception 'An authorized admin review is required to activate an enrollment'
        using errcode = '42501';
    end if;
    if not exists (
      select 1 from public.student_profiles sp
      where sp.user_id = new.student_id and sp.approval_status = 'approved'
        and sp.account_status = 'active' and sp.deleted_at is null
    ) then
      raise exception 'Only an approved, active, non-deleted student can be activated'
        using errcode = '42501';
    end if;
    if not exists (
      select 1 from public.academic_catalogue_programs p
      where p.id = new.programme_id and p.status = 'published'
    ) then
      raise exception 'Only a published programme can be activated'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$function$;

revoke all on function private.guard_student_programme_enrollment_activation() from public, anon, authenticated;
drop trigger if exists student_programme_enrollment_activation_guard on public.student_programme_enrollments;
create trigger student_programme_enrollment_activation_guard
  before insert or update of student_id, programme_id, enrollment_status, reviewed_at, reviewed_by
  on public.student_programme_enrollments
  for each row execute function private.guard_student_programme_enrollment_activation();

-- The same predicate controls test reads and attempt starts. Legacy unlinked
-- tests remain readable under their existing publication rules.
drop policy if exists "published tests are readable" on public.tests;
create policy "published tests are readable" on public.tests for select to anon, authenticated
using (is_published = true and (
  catalogue_program_id is null
  or public.student_has_active_programme_access(catalogue_program_id)
));

create or replace view public.ksol_published_test_summary
with (security_invoker = true)
as
select id,title,class_level,audience_type,target_exam,subject,chapter,duration_minutes,
  total_marks,attempt_limit,updated_at,
  case when jsonb_typeof(questions) = 'array' then jsonb_array_length(questions) else 0 end as question_count,
  catalogue_program_id,catalogue_subject_id,catalogue_chapter_id
from public.tests where is_published = true;

-- Preserve lifecycle, locking, resume, verification and attempt-limit rules.
-- start_test_attempt_with_draft delegates here, so draft starts are covered too.
create or replace function public.start_test_attempt(p_test_id text)
returns public.test_attempts language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_test public.tests%rowtype;
  v_profile public.student_profiles%rowtype;
  v_count integer;
  v_attempt public.test_attempts%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_profile from public.student_profiles where user_id = auth.uid() for share;
  if not found then raise exception 'Complete your student profile first'; end if;
  if v_profile.approval_status <> 'approved' then
    raise exception 'Student registration is awaiting admin approval';
  end if;
  if v_profile.account_status <> 'active' or v_profile.deleted_at is not null then
    raise exception 'Student account is not active';
  end if;

  perform pg_advisory_xact_lock(hashtext(auth.uid()::text || ':' || p_test_id));
  select * into v_test from public.tests where id = p_test_id and is_published = true;
  if not found then raise exception 'Test is not available'; end if;

  if v_test.catalogue_program_id is not null
     and not public.student_has_active_programme_access(v_test.catalogue_program_id) then
    raise exception 'An active enrollment in a published programme is required'
      using errcode = '42501';
  end if;
  if v_test.audience_type is null or v_test.audience_type not in ('school','competitive') then
    raise exception 'Unsupported test audience';
  end if;

  update public.test_attempts set status = 'expired'
  where student_id = auth.uid() and test_id = p_test_id
    and status = 'in_progress' and expires_at <= now();

  select * into v_attempt from public.test_attempts
  where student_id = auth.uid() and test_id = p_test_id
    and status = 'in_progress' and expires_at > now()
  order by attempt_number desc limit 1;
  if found then return v_attempt; end if;

  if not private.ksol_my_google_verification() then
    raise exception 'Complete your one-time Google verification before starting a new test'
      using errcode = '42501';
  end if;
  select count(*) into v_count from public.test_attempts
  where student_id = auth.uid() and test_id = p_test_id;
  if v_count >= v_test.attempt_limit then raise exception 'Attempt limit reached'; end if;

  insert into public.test_attempts(student_id,test_id,attempt_number,expires_at,total_marks)
  values (auth.uid(),p_test_id,v_count+1,now()+make_interval(mins => v_test.duration_minutes),v_test.total_marks)
  returning * into v_attempt;
  return v_attempt;
end;
$function$;

-- Reuse the central predicate for media metadata and Storage downloads.
drop policy if exists "Published ready presentations" on public.ksol_presentations;
create policy "Published ready presentations" on public.ksol_presentations for select to anon, authenticated
using (published and status='ready' and (
  catalogue_program_id is null or public.student_has_active_programme_access(catalogue_program_id)
));

drop policy if exists "Published educational videos" on public.ksol_study_video_links;
create policy "Published educational videos" on public.ksol_study_video_links for select to anon, authenticated
using (published and (
  catalogue_program_id is null or public.student_has_active_programme_access(catalogue_program_id)
));

drop policy if exists "Students read published mock series" on public.mock_test_series;
create policy "Students read published mock series" on public.mock_test_series for select to authenticated
using (is_published=true and public.student_account_is_eligible((select auth.uid())) and (
  catalogue_program_id is null or public.student_has_active_programme_access(catalogue_program_id)
));

drop policy if exists "Published rendered slide access" on storage.objects;
create policy "Published rendered slide access" on storage.objects for select to anon, authenticated
using (bucket_id='ksol-ppt-slides' and exists (
  select 1 from public.ksol_presentations p
  where p.published and p.status='ready'
    and objects.name like (p.id::text || '/slide-%')
    and (storage.foldername(objects.name))[1]=p.id::text
    and (p.catalogue_program_id is null or public.student_has_active_programme_access(p.catalogue_program_id))
));

drop policy if exists "Explicitly enabled original download" on storage.objects;
create policy "Explicitly enabled original download" on storage.objects for select to anon, authenticated
using (bucket_id='ksol-ppt-originals' and exists (
  select 1 from public.ksol_presentations p
  where p.published and p.status='ready' and p.allow_download
    and objects.name=(p.id::text || '/source.pptx')
    and (p.catalogue_program_id is null or public.student_has_active_programme_access(p.catalogue_program_id))
));

drop policy if exists "Explicitly enabled PDF or Word original download" on storage.objects;
create policy "Explicitly enabled PDF or Word original download" on storage.objects for select to anon, authenticated
using (bucket_id='ksol-ppt-originals' and exists (
  select 1 from public.ksol_presentations p
  where p.published and p.status='ready' and p.allow_download
    and p.source_format in ('pdf','docx')
    and objects.name=(p.id::text || '/source.' || p.source_format)
    and (p.catalogue_program_id is null or public.student_has_active_programme_access(p.catalogue_program_id))
));
