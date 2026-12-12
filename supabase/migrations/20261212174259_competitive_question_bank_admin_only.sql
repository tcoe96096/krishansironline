create table public.competitive_question_bank_sets (
 id uuid primary key default gen_random_uuid(),
 title jsonb not null check(jsonb_typeof(title)='object'),
 target_exam text not null check(length(btrim(target_exam)) between 1 and 160),
 subject text not null check(length(btrim(subject)) between 1 and 200),
 chapter text not null check(length(btrim(chapter)) between 1 and 300),
 questions jsonb not null check(jsonb_typeof(questions)='array' and jsonb_array_length(questions)>0 and octet_length(questions::text)<=2000000),
 answer_key jsonb not null check(jsonb_typeof(answer_key)='array'),
 created_by uuid default auth.uid() references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint competitive_bank_answer_count check(jsonb_array_length(questions)=jsonb_array_length(answer_key))
);
alter table public.competitive_question_bank_sets enable row level security;
revoke all privileges on table public.competitive_question_bank_sets from public, anon, authenticated;
grant select on table public.competitive_question_bank_sets to authenticated;
grant insert on table public.competitive_question_bank_sets to authenticated;
create policy competitive_bank_admin_read on public.competitive_question_bank_sets for select to authenticated using ((select public.is_admin()));
create policy competitive_bank_admin_insert on public.competitive_question_bank_sets for insert to authenticated with check ((select public.is_admin()) and created_by=(select auth.uid()));
create index competitive_bank_updated on public.competitive_question_bank_sets(updated_at desc);