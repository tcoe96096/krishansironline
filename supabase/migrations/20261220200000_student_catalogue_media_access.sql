-- Add catalogue links and enforce enrollment-aware access for learning media and mock series.
-- Existing legacy records (catalogue_program_id IS NULL) retain their current published access.
-- Storage download controls remain governed by allow_download and the existing format rules.

alter table public.ksol_presentations
  add column if not exists catalogue_program_id uuid references public.academic_catalogue_programs(id) on delete set null,
  add column if not exists catalogue_subject_id uuid references public.academic_catalogue_subjects(id) on delete set null,
  add column if not exists catalogue_chapter_id uuid references public.academic_catalogue_chapters(id) on delete set null;

alter table public.ksol_study_video_links
  add column if not exists catalogue_program_id uuid references public.academic_catalogue_programs(id) on delete set null,
  add column if not exists catalogue_subject_id uuid references public.academic_catalogue_subjects(id) on delete set null,
  add column if not exists catalogue_chapter_id uuid references public.academic_catalogue_chapters(id) on delete set null;

alter table public.mock_test_series
  add column if not exists catalogue_program_id uuid references public.academic_catalogue_programs(id) on delete set null,
  add column if not exists catalogue_subject_id uuid references public.academic_catalogue_subjects(id) on delete set null,
  add column if not exists catalogue_chapter_id uuid references public.academic_catalogue_chapters(id) on delete set null;

create index if not exists ksol_presentations_catalogue_program_idx on public.ksol_presentations(catalogue_program_id);
create index if not exists ksol_study_video_links_catalogue_program_idx on public.ksol_study_video_links(catalogue_program_id);
create index if not exists mock_test_series_catalogue_program_idx on public.mock_test_series(catalogue_program_id);

-- Public media metadata: unlinked legacy material remains public; linked material
-- requires an eligible account with an active enrollment in the linked programme.
drop policy if exists "Published ready presentations" on public.ksol_presentations;
create policy "Published ready presentations"
  on public.ksol_presentations for select to anon, authenticated
  using (
    published and status = 'ready'
    and (
      catalogue_program_id is null
      or (
        (select auth.uid()) is not null
        and public.student_account_is_eligible((select auth.uid()))
        and exists (
          select 1 from public.student_programme_enrollments e
          where e.student_id = (select auth.uid())
            and e.programme_id = ksol_presentations.catalogue_program_id
            and e.enrollment_status = 'active'
        )
      )
    )
  );

drop policy if exists "Published educational videos" on public.ksol_study_video_links;
create policy "Published educational videos"
  on public.ksol_study_video_links for select to anon, authenticated
  using (
    published
    and (
      catalogue_program_id is null
      or (
        (select auth.uid()) is not null
        and public.student_account_is_eligible((select auth.uid()))
        and exists (
          select 1 from public.student_programme_enrollments e
          where e.student_id = (select auth.uid())
            and e.programme_id = ksol_study_video_links.catalogue_program_id
            and e.enrollment_status = 'active'
        )
      )
    )
  );

-- Mock series are authenticated-only already. Preserve eligibility and add programme scope.
drop policy if exists "Students read published mock series" on public.mock_test_series;
create policy "Students read published mock series"
  on public.mock_test_series for select to authenticated
  using (
    is_published = true
    and public.student_account_is_eligible((select auth.uid()))
    and (
      catalogue_program_id is null
      or exists (
        select 1 from public.student_programme_enrollments e
        where e.student_id = (select auth.uid())
          and e.programme_id = mock_test_series.catalogue_program_id
          and e.enrollment_status = 'active'
      )
    )
  );

-- Rendered slide files: the bucket stays protected; only published ready
-- legacy items or actively enrolled catalogue items can be fetched.
drop policy if exists "Published rendered slide access" on storage.objects;
create policy "Published rendered slide access"
  on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'ksol-ppt-slides'
    and exists (
      select 1 from public.ksol_presentations p
      where p.published and p.status = 'ready'
        and objects.name like (p.id::text || '/slide-%')
        and (storage.foldername(objects.name))[1] = p.id::text
        and (
          p.catalogue_program_id is null
          or (
            (select auth.uid()) is not null
            and public.student_account_is_eligible((select auth.uid()))
            and exists (
              select 1 from public.student_programme_enrollments e
              where e.student_id = (select auth.uid())
                and e.programme_id = p.catalogue_program_id
                and e.enrollment_status = 'active'
            )
          )
        )
    )
  );

-- Original-file download remains opt-in and format-limited; catalogue eligibility
-- is an additional condition, never a replacement for allow_download.
drop policy if exists "Explicitly enabled original download" on storage.objects;
create policy "Explicitly enabled original download"
  on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'ksol-ppt-originals'
    and exists (
      select 1 from public.ksol_presentations p
      where p.published and p.status = 'ready' and p.allow_download
        and objects.name = (p.id::text || '/source.pptx')
        and (
          p.catalogue_program_id is null
          or (
            (select auth.uid()) is not null
            and public.student_account_is_eligible((select auth.uid()))
            and exists (
              select 1 from public.student_programme_enrollments e
              where e.student_id = (select auth.uid())
                and e.programme_id = p.catalogue_program_id
                and e.enrollment_status = 'active'
            )
          )
        )
    )
  );

drop policy if exists "Explicitly enabled PDF or Word original download" on storage.objects;
create policy "Explicitly enabled PDF or Word original download"
  on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'ksol-ppt-originals'
    and exists (
      select 1 from public.ksol_presentations p
      where p.published and p.status = 'ready' and p.allow_download
        and p.source_format in ('pdf','docx')
        and objects.name = (p.id::text || '/source.' || p.source_format)
        and (
          p.catalogue_program_id is null
          or (
            (select auth.uid()) is not null
            and public.student_account_is_eligible((select auth.uid()))
            and exists (
              select 1 from public.student_programme_enrollments e
              where e.student_id = (select auth.uid())
                and e.programme_id = p.catalogue_program_id
                and e.enrollment_status = 'active'
            )
          )
        )
    )
  );
