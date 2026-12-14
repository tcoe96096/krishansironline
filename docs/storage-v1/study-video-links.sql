-- Public educational YouTube links only; no video bytes, OAuth or paid API.
create table public.ksol_study_video_links (
 id uuid primary key default gen_random_uuid(),
 class_level text not null check(class_level in ('6','7','8','9','10','11','12')),
 subject text not null check(length(btrim(subject)) between 1 and 100),
 chapter text not null check(length(btrim(chapter)) between 1 and 150),
 title text not null check(length(btrim(title)) between 1 and 200),
 youtube_id text not null check(youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
 published boolean not null default false,
 created_at timestamptz not null default now(),
 unique(class_level,subject,chapter,youtube_id)
);
alter table public.ksol_study_video_links enable row level security;
revoke all on public.ksol_study_video_links from public,anon,authenticated,service_role;
grant select on public.ksol_study_video_links to anon,authenticated;
grant insert (class_level,subject,chapter,title,youtube_id) on public.ksol_study_video_links to authenticated;
grant update (class_level,subject,chapter,title,youtube_id,published) on public.ksol_study_video_links to authenticated;
create policy "Published educational videos" on public.ksol_study_video_links for select to anon,authenticated using(published);
create policy "Video admin reads" on public.ksol_study_video_links for select to authenticated using((select public.ksol_presentation_admin()));
create policy "Video admin drafts" on public.ksol_study_video_links for insert to authenticated with check((select public.ksol_presentation_admin()) and not published);
create policy "Video admin edits" on public.ksol_study_video_links for update to authenticated using((select public.ksol_presentation_admin())) with check((select public.ksol_presentation_admin()));
create index ksol_study_video_links_catalogue on public.ksol_study_video_links(class_level,published,created_at desc);
