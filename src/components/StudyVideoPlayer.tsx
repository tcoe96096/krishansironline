import React from 'react';
import { PlayCircle, Video } from 'lucide-react';
import { studyYouTubeEmbedUrl, approvedLegacyStudyVideo } from '../lib/studyVideoPolicy';

interface StudyVideoPlayerProps {
  src: string;
  title: string;
}

export const StudyVideoPlayer: React.FC<StudyVideoPlayerProps> = ({ src, title }) => {
  const embedUrl = studyYouTubeEmbedUrl(src);
  const legacyUrl = embedUrl ? null : approvedLegacyStudyVideo(src);

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center gap-2 border-b border-slate-100 bg-[#eef6fc] px-4 py-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-sky-800 shadow-sm"><Video className="h-5 w-5" /></span>
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-sky-800">Video Lesson</p>
          <h3 className="truncate text-sm font-extrabold text-slate-900">{title}</h3>
        </div>
      </div>
      <div className="aspect-video w-full bg-slate-950">
        {embedUrl ? (
          <iframe
            src={embedUrl}
            loading="lazy"
            title={title}
            className="h-full w-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : legacyUrl ? (
          <video className="h-full w-full" controls playsInline preload="none">
            <source src={legacyUrl} />
            Your browser does not support HTML video.
          </video>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 px-5 text-center text-white">
            <PlayCircle className="h-10 w-10 text-sky-300" />
            <p className="text-sm font-semibold">Video link is not valid</p>
          </div>
        )}
      </div>
    </section>
  );
};
