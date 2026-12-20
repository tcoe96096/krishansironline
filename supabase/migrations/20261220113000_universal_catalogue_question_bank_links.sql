-- Add optional universal catalogue references to both question bank audiences.
-- Existing question sets and answer keys are retained without rewriting.
alter table public.question_bank_sets
  add column if not exists catalogue_program_id uuid references public.academic_catalogue_programs(id) on delete set null,
  add column if not exists catalogue_subject_id uuid references public.academic_catalogue_subjects(id) on delete set null,
  add column if not exists catalogue_chapter_id uuid references public.academic_catalogue_chapters(id) on delete set null;

alter table public.competitive_question_bank_sets
  add column if not exists catalogue_program_id uuid references public.academic_catalogue_programs(id) on delete set null,
  add column if not exists catalogue_subject_id uuid references public.academic_catalogue_subjects(id) on delete set null,
  add column if not exists catalogue_chapter_id uuid references public.academic_catalogue_chapters(id) on delete set null;

create index if not exists question_bank_sets_catalogue_program_idx on public.question_bank_sets(catalogue_program_id);
create index if not exists competitive_question_bank_sets_catalogue_program_idx on public.competitive_question_bank_sets(catalogue_program_id);
