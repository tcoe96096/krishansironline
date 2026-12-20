-- Universal academic catalogue foundation.
-- Additive only: legacy class_level columns, content rows and test history remain unchanged.
create table if not exists public.academic_catalogue_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title_en text not null check (length(btrim(title_en)) between 1 and 120),
  title_hi text not null check (length(btrim(title_hi)) between 1 and 120),
  description_en text not null default '',
  description_hi text not null default '',
  status text not null default 'draft' check (status in ('draft','published','archived')),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.academic_catalogue_programs (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.academic_catalogue_categories(id) on delete restrict,
  parent_program_id uuid references public.academic_catalogue_programs(id) on delete restrict,
  slug text not null,
  program_type text not null check (program_type in ('class','course','degree','exam','training','custom')),
  title_en text not null check (length(btrim(title_en)) between 1 and 160),
  title_hi text not null check (length(btrim(title_hi)) between 1 and 160),
  description_en text not null default '',
  description_hi text not null default '',
  board_or_provider text,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(category_id, slug)
);

create table if not exists public.academic_catalogue_subjects (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.academic_catalogue_programs(id) on delete restrict,
  slug text not null,
  title_en text not null check (length(btrim(title_en)) between 1 and 160),
  title_hi text not null check (length(btrim(title_hi)) between 1 and 160),
  description_en text not null default '',
  description_hi text not null default '',
  status text not null default 'draft' check (status in ('draft','published','archived')),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(program_id, slug)
);

create table if not exists public.academic_catalogue_chapters (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.academic_catalogue_subjects(id) on delete restrict,
  parent_chapter_id uuid references public.academic_catalogue_chapters(id) on delete restrict,
  slug text not null,
  chapter_number integer,
  title_en text not null check (length(btrim(title_en)) between 1 and 200),
  title_hi text not null check (length(btrim(title_hi)) between 1 and 200),
  summary_en text not null default '',
  summary_hi text not null default '',
  topics jsonb not null default '[]'::jsonb check (jsonb_typeof(topics) = 'array'),
  learning_outcomes jsonb not null default '[]'::jsonb check (jsonb_typeof(learning_outcomes) = 'array'),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(subject_id, slug)
);

create index if not exists academic_catalogue_programs_category_idx on public.academic_catalogue_programs(category_id, position);
create index if not exists academic_catalogue_subjects_program_idx on public.academic_catalogue_subjects(program_id, position);
create index if not exists academic_catalogue_chapters_subject_idx on public.academic_catalogue_chapters(subject_id, position);

alter table public.academic_catalogue_categories enable row level security;
alter table public.academic_catalogue_programs enable row level security;
alter table public.academic_catalogue_subjects enable row level security;
alter table public.academic_catalogue_chapters enable row level security;

drop policy if exists academic_catalogue_categories_public_read on public.academic_catalogue_categories;
create policy academic_catalogue_categories_public_read on public.academic_catalogue_categories
 for select to anon, authenticated using (status = 'published' or (select public.is_admin()));
drop policy if exists academic_catalogue_categories_admin_write on public.academic_catalogue_categories;
drop policy if exists academic_catalogue_categories_admin_insert_draft on public.academic_catalogue_categories;
create policy academic_catalogue_categories_admin_insert_draft on public.academic_catalogue_categories
 for insert to authenticated
 with check ((select public.is_admin()) and status <> 'published');
drop policy if exists academic_catalogue_categories_admin_update_draft on public.academic_catalogue_categories;
create policy academic_catalogue_categories_admin_update_draft on public.academic_catalogue_categories
 for update to authenticated
 using ((select public.is_admin()) and status <> 'published')
 with check ((select public.is_admin()) and status <> 'published');
drop policy if exists academic_catalogue_categories_super_admin_publish on public.academic_catalogue_categories;
create policy academic_catalogue_categories_super_admin_publish on public.academic_catalogue_categories
 for insert to authenticated
 with check ((select public.is_super_admin()));
drop policy if exists academic_catalogue_categories_super_admin_update on public.academic_catalogue_categories;
create policy academic_catalogue_categories_super_admin_update on public.academic_catalogue_categories
 for update to authenticated
 using ((select public.is_super_admin()))
 with check ((select public.is_super_admin()));

drop policy if exists academic_catalogue_programs_public_read on public.academic_catalogue_programs;
create policy academic_catalogue_programs_public_read on public.academic_catalogue_programs
 for select to anon, authenticated using (
   status = 'published' or (select public.is_admin())
 );
drop policy if exists academic_catalogue_programs_admin_write on public.academic_catalogue_programs;
drop policy if exists academic_catalogue_programs_admin_insert_draft on public.academic_catalogue_programs;
create policy academic_catalogue_programs_admin_insert_draft on public.academic_catalogue_programs
 for insert to authenticated
 with check ((select public.is_admin()) and status <> 'published');
drop policy if exists academic_catalogue_programs_admin_update_draft on public.academic_catalogue_programs;
create policy academic_catalogue_programs_admin_update_draft on public.academic_catalogue_programs
 for update to authenticated
 using ((select public.is_admin()) and status <> 'published')
 with check ((select public.is_admin()) and status <> 'published');
drop policy if exists academic_catalogue_programs_super_admin_publish on public.academic_catalogue_programs;
create policy academic_catalogue_programs_super_admin_publish on public.academic_catalogue_programs
 for insert to authenticated
 with check ((select public.is_super_admin()));
drop policy if exists academic_catalogue_programs_super_admin_update on public.academic_catalogue_programs;
create policy academic_catalogue_programs_super_admin_update on public.academic_catalogue_programs
 for update to authenticated
 using ((select public.is_super_admin()))
 with check ((select public.is_super_admin()));

drop policy if exists academic_catalogue_subjects_public_read on public.academic_catalogue_subjects;
create policy academic_catalogue_subjects_public_read on public.academic_catalogue_subjects
 for select to anon, authenticated using (
   status = 'published' or (select public.is_admin())
 );
drop policy if exists academic_catalogue_subjects_admin_write on public.academic_catalogue_subjects;
drop policy if exists academic_catalogue_subjects_admin_insert_draft on public.academic_catalogue_subjects;
create policy academic_catalogue_subjects_admin_insert_draft on public.academic_catalogue_subjects
 for insert to authenticated
 with check ((select public.is_admin()) and status <> 'published');
drop policy if exists academic_catalogue_subjects_admin_update_draft on public.academic_catalogue_subjects;
create policy academic_catalogue_subjects_admin_update_draft on public.academic_catalogue_subjects
 for update to authenticated
 using ((select public.is_admin()) and status <> 'published')
 with check ((select public.is_admin()) and status <> 'published');
drop policy if exists academic_catalogue_subjects_super_admin_publish on public.academic_catalogue_subjects;
create policy academic_catalogue_subjects_super_admin_publish on public.academic_catalogue_subjects
 for insert to authenticated
 with check ((select public.is_super_admin()));
drop policy if exists academic_catalogue_subjects_super_admin_update on public.academic_catalogue_subjects;
create policy academic_catalogue_subjects_super_admin_update on public.academic_catalogue_subjects
 for update to authenticated
 using ((select public.is_super_admin()))
 with check ((select public.is_super_admin()));

drop policy if exists academic_catalogue_chapters_public_read on public.academic_catalogue_chapters;
create policy academic_catalogue_chapters_public_read on public.academic_catalogue_chapters
 for select to anon, authenticated using (
   status = 'published' or (select public.is_admin())
 );
drop policy if exists academic_catalogue_chapters_admin_write on public.academic_catalogue_chapters;
drop policy if exists academic_catalogue_chapters_admin_insert_draft on public.academic_catalogue_chapters;
create policy academic_catalogue_chapters_admin_insert_draft on public.academic_catalogue_chapters
 for insert to authenticated
 with check ((select public.is_admin()) and status <> 'published');
drop policy if exists academic_catalogue_chapters_admin_update_draft on public.academic_catalogue_chapters;
create policy academic_catalogue_chapters_admin_update_draft on public.academic_catalogue_chapters
 for update to authenticated
 using ((select public.is_admin()) and status <> 'published')
 with check ((select public.is_admin()) and status <> 'published');
drop policy if exists academic_catalogue_chapters_super_admin_publish on public.academic_catalogue_chapters;
create policy academic_catalogue_chapters_super_admin_publish on public.academic_catalogue_chapters
 for insert to authenticated
 with check ((select public.is_super_admin()));
drop policy if exists academic_catalogue_chapters_super_admin_update on public.academic_catalogue_chapters;
create policy academic_catalogue_chapters_super_admin_update on public.academic_catalogue_chapters
 for update to authenticated
 using ((select public.is_super_admin()))
 with check ((select public.is_super_admin()));

comment on table public.academic_catalogue_categories is 'Universal bilingual catalogue categories: school, competitive exams, higher education, professional and custom learning.';
comment on table public.academic_catalogue_programs is 'Classes, courses, degrees, exams and training programmes; independent of legacy class_level.';
comment on table public.academic_catalogue_subjects is 'Subjects belonging to any catalogue programme.';
comment on table public.academic_catalogue_chapters is 'Chapters, units or topics belonging to any catalogue subject.';

-- Publication is reserved for Super Admin. Other admins may maintain only
-- non-public drafts and archives. No DELETE policy is granted: records are
-- archived, not deleted, to preserve stable content and historical references.
