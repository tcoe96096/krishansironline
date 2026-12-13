-- Applied to production using student_daily_study_plans_owner_sync.
-- Personal self-reported plans only; no official result or activity records are changed.
create table public.student_daily_study_plans (
 student_id uuid not null references public.student_profiles(user_id) on delete cascade,
 study_date date not null,
 goal_minutes smallint not null check(goal_minutes in (15,30,45,60,90,120,180)),
 completed_minutes smallint not null check(completed_minutes between 0 and 1440),
 completed_tasks text[] not null default '{}' check(cardinality(completed_tasks)<=3 and array_position(completed_tasks,null) is null and completed_tasks <@ array['material','test','review']::text[]),
 revision uuid not null default gen_random_uuid(),
 primary key(student_id,study_date)
);
alter table public.student_daily_study_plans enable row level security;
revoke all on public.student_daily_study_plans from public,anon,authenticated;
grant select,insert,update on public.student_daily_study_plans to authenticated;
create policy study_plan_read on public.student_daily_study_plans for select to authenticated using (student_id=(select auth.uid()) and exists (select 1 from public.student_profiles p where p.user_id=student_id and p.account_status='active' and p.approval_status='approved' and p.deleted_at is null));
create policy study_plan_insert on public.student_daily_study_plans for insert to authenticated with check (student_id=(select auth.uid()) and study_date=(now() at time zone 'Asia/Kolkata')::date and exists (select 1 from public.student_profiles p where p.user_id=student_id and p.account_status='active' and p.approval_status='approved' and p.deleted_at is null));
create policy study_plan_update on public.student_daily_study_plans for update to authenticated using (student_id=(select auth.uid()) and study_date=(now() at time zone 'Asia/Kolkata')::date and exists (select 1 from public.student_profiles p where p.user_id=student_id and p.account_status='active' and p.approval_status='approved' and p.deleted_at is null)) with check (student_id=(select auth.uid()) and study_date=(now() at time zone 'Asia/Kolkata')::date and exists (select 1 from public.student_profiles p where p.user_id=student_id and p.account_status='active' and p.approval_status='approved' and p.deleted_at is null));
