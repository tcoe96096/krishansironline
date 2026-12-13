-- Applied to production using migration student_display_preferences_owner_sync.
-- No existing table, test attempt or student result is modified.
create table public.student_display_preferences (
 student_id uuid not null references public.student_profiles(user_id) on delete cascade,
 preference text not null,
 value text not null,
 primary key(student_id,preference),
 constraint student_display_value_check check ((preference='theme' and value in ('0','1','2','3','4')) or (preference='mode' and value in ('day','night','system')))
);
alter table public.student_display_preferences enable row level security;
revoke all on public.student_display_preferences from public,anon,authenticated;
grant select,insert,update on public.student_display_preferences to authenticated;
create policy student_display_read on public.student_display_preferences for select to authenticated using (student_id=(select auth.uid()) and exists (select 1 from public.student_profiles p where p.user_id=student_id and p.account_status='active' and p.approval_status='approved' and p.deleted_at is null));
create policy student_display_insert on public.student_display_preferences for insert to authenticated with check (student_id=(select auth.uid()) and exists (select 1 from public.student_profiles p where p.user_id=student_id and p.account_status='active' and p.approval_status='approved' and p.deleted_at is null));
create policy student_display_update on public.student_display_preferences for update to authenticated using (student_id=(select auth.uid()) and exists (select 1 from public.student_profiles p where p.user_id=student_id and p.account_status='active' and p.approval_status='approved' and p.deleted_at is null)) with check (student_id=(select auth.uid()) and exists (select 1 from public.student_profiles p where p.user_id=student_id and p.account_status='active' and p.approval_status='approved' and p.deleted_at is null));
