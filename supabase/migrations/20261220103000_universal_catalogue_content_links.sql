-- Backward-compatible links from learning content to the universal catalogue.
-- Legacy class_level/subject/chapter values remain intact for existing records.
alter table public.ksol_study_video_links
  add column if not exists catalogue_program_id uuid references public.academic_catalogue_programs(id) on delete set null,
  add column if not exists catalogue_subject_id uuid references public.academic_catalogue_subjects(id) on delete set null,
  add column if not exists catalogue_chapter_id uuid references public.academic_catalogue_chapters(id) on delete set null;

alter table public.ksol_presentations
  add column if not exists catalogue_program_id uuid references public.academic_catalogue_programs(id) on delete set null,
  add column if not exists catalogue_subject_id uuid references public.academic_catalogue_subjects(id) on delete set null,
  add column if not exists catalogue_chapter_id uuid references public.academic_catalogue_chapters(id) on delete set null;

alter table public.tests
  add column if not exists catalogue_program_id uuid references public.academic_catalogue_programs(id) on delete set null,
  add column if not exists catalogue_subject_id uuid references public.academic_catalogue_subjects(id) on delete set null,
  add column if not exists catalogue_chapter_id uuid references public.academic_catalogue_chapters(id) on delete set null;

alter table public.mock_test_series
  add column if not exists catalogue_program_id uuid references public.academic_catalogue_programs(id) on delete set null,
  add column if not exists catalogue_subject_id uuid references public.academic_catalogue_subjects(id) on delete set null;

create index if not exists ksol_study_video_catalogue_program_idx on public.ksol_study_video_links(catalogue_program_id);
create index if not exists ksol_study_video_catalogue_subject_idx on public.ksol_study_video_links(catalogue_subject_id);
create index if not exists ksol_presentations_catalogue_program_idx on public.ksol_presentations(catalogue_program_id);
create index if not exists ksol_presentations_catalogue_subject_idx on public.ksol_presentations(catalogue_subject_id);
create index if not exists tests_catalogue_program_idx on public.tests(catalogue_program_id);
create index if not exists tests_catalogue_subject_idx on public.tests(catalogue_subject_id);
create index if not exists mock_test_series_catalogue_program_idx on public.mock_test_series(catalogue_program_id);

comment on column public.ksol_study_video_links.catalogue_program_id is 'Optional universal programme link; legacy class_level remains authoritative until content is explicitly remapped.';
comment on column public.ksol_presentations.catalogue_program_id is 'Optional universal programme link; legacy class_level remains for backwards compatibility.';
comment on column public.tests.catalogue_program_id is 'Optional universal programme link; historical test metadata and attempts remain unchanged.';
comment on column public.mock_test_series.catalogue_program_id is 'Optional universal programme link; legacy class_level remains available.';
