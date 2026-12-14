import React, { useEffect, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { TEACHER_INFO } from '../data/portalData';
import { BookOpen, ArrowUp, Mail, ShieldCheck } from 'lucide-react';
import { getPublishedWebsiteConfig } from '../services/siteConfigService';
import { learningLinks, infoLinks, publicHref, SUPPORT_EMAIL } from '../data/publicInfo';

interface FooterProps { onNavigate: (section: string) => void; publishedHeader?:Record<string,string>|null; }
const groups = [
  {en:'Quick Links',hi:'त्वरित लिंक',ids:['home','exams','tests','materials','classes','affairs']},
  {en:'Student & Teacher Support',hi:'विद्यार्थी एवं शिक्षक सहायता',ids:['studentDashboard','teacher','results','examPolicy']},
  {en:'Legal & Privacy',hi:'कानूनी एवं गोपनीयता',ids:['privacy','terms','childSafety','disclaimer','copyright','cookies','dataDeletion']},
  {en:'About & Contact',hi:'परिचय एवं संपर्क',ids:['about','contact','help','feedback','grievance','accessibility','sitemap']},
];
export const Footer: React.FC<FooterProps> = ({publishedHeader}) => {
  const {language} = useLanguage();
  const en = language === 'en';
  const [fallbackHeader,setSiteHeader] = useState<Record<string,string>>({});
  const siteHeader=publishedHeader===undefined?fallbackHeader:publishedHeader??{};
  useEffect(()=>{
    if(publishedHeader!==undefined)return;
    let active=true;
    void getPublishedWebsiteConfig().then(config=>{if(active&&config?.header)setSiteHeader(config.header)}).catch(error=>console.warn('Published footer configuration unavailable:',error));
    return ()=>{active=false};
  },[publishedHeader]);
  const links=[...learningLinks,...infoLinks];
  return <footer className="border-t-[3px] border-[#c44708] bg-gradient-to-r from-[#36075f] via-[#4c117e] to-[#3b0968] text-[#f0e5fa]">
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#ffab55] bg-white text-[#4c117e]"><BookOpen className="h-6 w-6" aria-hidden="true"/></div>
          <div className="min-w-0"><div className="break-words text-lg font-extrabold text-white">{siteHeader.brand||'Krishan Sir'}</div><div className="text-xs font-bold text-[#ffab55]">{siteHeader.subBrand||'Online Learning'}</div></div>
        </div>
        <p className="max-w-xl text-xs leading-relaxed text-[#f0e5fa]">{siteHeader.footer||(en?TEACHER_INFO.tagline.en:TEACHER_INFO.tagline.hi)}</p>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-6 lg:grid-cols-4 lg:gap-8">
        {groups.map(g=><nav key={g.en} aria-label={en?g.en:g.hi} className="min-w-0">
          <h2 className="mb-3 text-xs font-extrabold uppercase tracking-wide text-[#ffab55]">{en?g.en:g.hi}</h2>
          <ul className="space-y-1">{g.ids.map(id=>{const link=links.find(l=>l.id===id);return link?<li key={id}><a href={publicHref(link.slug)} className={'inline-block min-h-8 break-words py-1.5 text-xs leading-relaxed hover:text-[#ffcf9d] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ffab55] '+(id==='exams'?'font-extrabold text-[#ffcf9d]':'text-[#f0e5fa]')}>{link.title[language]}</a></li>:null})}</ul>
          {g.en==='About & Contact'&&<div className="mt-3 space-y-2 border-t border-white/10 pt-3"><p className="text-xs font-bold text-white">{TEACHER_INFO.name}</p><a href={'mailto:'+SUPPORT_EMAIL} className="flex min-w-0 items-start gap-1.5 text-xs text-[#ffcf9d] hover:underline"><Mail className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true"/><span className="break-all">{SUPPORT_EMAIL}</span></a></div>}
        </nav>)}
      </div>
      <div className="mt-6 flex items-start gap-2 rounded-xl border border-white/10 bg-white/5 p-3 text-xs leading-relaxed"><ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true"/><span>{en?'For student privacy, use the support contact and never share passwords or private student records.':'विद्यार्थी गोपनीयता के लिए सहायता संपर्क का उपयोग करें और पासवर्ड या निजी विद्यार्थी रिकॉर्ड साझा न करें।'}</span></div>
    </div>
    <div className="border-t border-white/10 bg-[#210638] px-4 py-4">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 text-[11px] text-[#e5d5f3]">
        <nav aria-label={en?'Social media':'सोशल मीडिया'} className="flex w-full flex-wrap items-center gap-2">
          <span className="mr-1 text-sm font-semibold text-white">{en?'Follow us':'हमसे जुड़ें'}</span>
          {[
            ['YouTube','https://www.youtube.com/@krishansironline'],
            ['Facebook','https://www.facebook.com/profile.php?id=61597557241356'],
            ['Instagram','https://www.instagram.com/krishansironline/'],
          ].map(([name,url])=><a key={name} href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-white/30 px-3 text-xs font-semibold text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ffab55]">{name}<span aria-hidden="true" className="text-[#ffab55]">↗</span></a>)}
        </nav>
        <p>© {new Date().getFullYear()} Krishan Sir – Online Learning. {en?'All rights reserved.':'सर्वाधिकार सुरक्षित।'}</p>
        <button type="button" onClick={()=>window.scrollTo({top:0,behavior:'smooth'})} className="flex min-h-9 items-center gap-2 rounded-lg bg-[#c44708] px-3 font-semibold text-white hover:bg-[#a93a05] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffab55]"><span>{en?'Back to top':'ऊपर जाएँ'}</span><ArrowUp className="h-3.5 w-3.5" aria-hidden="true"/></button>
      </div>
    </div>
  </footer>;
};
