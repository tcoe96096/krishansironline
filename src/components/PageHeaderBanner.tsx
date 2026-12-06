import React from 'react';
import { useLanguage } from '../context/LanguageContext';
import { ArrowLeft, type LucideIcon } from 'lucide-react';

interface PageHeaderBannerProps {
  titleEn: string;
  titleHi: string;
  /** Legacy call-site compatibility only. No duplicate introduction is rendered. */
  subtitleEn?: string;
  subtitleHi?: string;
  badgeEn?: string;
  badgeHi?: string;
  icon: LucideIcon;
  onBackHome: () => void;
  actions?: React.ReactNode;
}

export const PageHeaderBanner: React.FC<PageHeaderBannerProps> = ({ titleEn, titleHi, icon: Icon, onBackHome, actions }) => {
  const { language } = useLanguage();
  return <section className="ksol-page-titlebar">
    <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2 sm:px-6 lg:px-8">
      <h1 className="flex min-w-0 flex-1 items-center gap-2 text-base font-extrabold leading-snug text-[#4c117e] sm:text-xl"><Icon className="h-5 w-5 shrink-0 text-[#c44708]" aria-hidden="true"/><span>{language==='en'?titleEn:titleHi}</span></h1>
      <button type="button" onClick={onBackHome} className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-md border border-[#dfd2ef] bg-white px-2.5 text-xs font-semibold text-[#4c117e] hover:bg-[#f1e9fb]"><ArrowLeft className="h-3.5 w-3.5" aria-hidden="true"/>{language==='en'?'Back to Home':'मुख्य पृष्ठ पर जाएँ'}</button>
      {actions&&<div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  </section>;
};
