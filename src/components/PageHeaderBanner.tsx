import React from 'react';
import { useLanguage } from '../context/LanguageContext';
import { ArrowLeft, Home, ChevronRight, LucideIcon } from 'lucide-react';

interface PageHeaderBannerProps {
  titleEn: string;
  titleHi: string;
  subtitleEn: string;
  subtitleHi: string;
  badgeEn: string;
  badgeHi: string;
  icon: LucideIcon;
  onBackHome: () => void;
  actions?: React.ReactNode;
}

export const PageHeaderBanner: React.FC<PageHeaderBannerProps> = ({ titleEn, titleHi, subtitleEn, subtitleHi, badgeEn, badgeHi, icon: Icon, onBackHome, actions }) => {
  const { language } = useLanguage();
  return (
    <section className="relative isolate overflow-hidden border-b border-[#dfd2ef] bg-gradient-to-br from-[#f0e7fc] via-white to-[#fff1e6] text-slate-900">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_88%_8%,rgba(121,59,176,.10),transparent_34%)]" />
      <div className="absolute -right-12 -top-24 -z-10 h-72 w-72 rounded-full border border-[#dfd2ef]/50" />
      <div className="absolute right-16 -bottom-36 -z-10 h-72 w-72 rounded-full border border-[#ffcf9d]/40" />
      <div className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-500">
            <button onClick={onBackHome} className="inline-flex items-center gap-1 hover:text-[#a93a05] transition-colors font-semibold"><Home className="w-3.5 h-3.5" /><span>{language === 'en' ? 'Home' : 'मुख्य पृष्ठ'}</span></button>
            <ChevronRight className="w-3.5 h-3.5 text-[#c9a8e4]" /><span className="text-[#4c117e] font-bold line-clamp-1">{language === 'en' ? titleEn : titleHi}</span>
          </nav>
          <button onClick={onBackHome} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-[#f1e9fb] text-[11px] font-semibold text-[#4c117e] transition-colors border border-[#dfd2ef] shadow-sm"><ArrowLeft className="w-3.5 h-3.5" /><span>{language === 'en' ? 'Back to Home' : 'मुख्य पृष्ठ पर वापस जाएं'}</span></button>
        </div>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
          <div className="space-y-3 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#f1e9fb] border border-[#dfd2ef] text-[#4c117e] text-[10px] sm:text-xs font-bold tracking-wide"><Icon className="w-4 h-4 text-[#c44708]" /><span>{language === 'en' ? badgeEn : badgeHi}</span></div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-[#4c117e] leading-tight">{language === 'en' ? titleEn : titleHi}</h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-3xl">{language === 'en' ? subtitleEn : subtitleHi}</p>
          </div>
          {actions && <div className="shrink-0 flex items-center gap-3">{actions}</div>}
        </div>
      </div>
    </section>
  );
};
