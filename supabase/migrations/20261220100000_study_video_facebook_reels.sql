-- Extend the existing public educational video catalogue to support Facebook Reels.
-- Keeps existing YouTube IDs and mobile clients compatible; no video bytes are stored.
begin;
alter table public.ksol_study_video_links
  add column if not exists provider text not null default 'youtube',
  add column if not exists video_url text;
update public.ksol_study_video_links
set video_url='https://www.youtube.com/watch?v='||youtube_id
where video_url is null and youtube_id is not null;
alter table public.ksol_study_video_links
  alter column youtube_id drop not null;
alter table public.ksol_study_video_links
  add constraint ksol_study_video_provider_check
  check(provider in ('youtube','facebook'));
alter table public.ksol_study_video_links
  add constraint ksol_study_video_url_check
  check(
    (provider='youtube' and youtube_id ~ '^[A-Za-z0-9_-]{11}$' and video_url='https://www.youtube.com/watch?v='||youtube_id)
    or
    (provider='facebook' and youtube_id is null and video_url ~ '^https://www\.facebook\.com/(share/(r|v)/|reel/|videos/|watch\?v=)')
  );
revoke all on public.ksol_study_video_links from public,anon,authenticated,service_role;
grant select on public.ksol_study_video_links to anon,authenticated;
grant insert (class_level,subject,chapter,title,youtube_id,provider,video_url) on public.ksol_study_video_links to authenticated;
grant update (class_level,subject,chapter,title,youtube_id,provider,video_url,published) on public.ksol_study_video_links to authenticated;
commit;
