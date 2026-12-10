import React from 'react';
import { useLanguage } from '../context/LanguageContext';
import { Award, BookOpen, GraduationCap, Laptop, ClipboardList, NotebookPen, Target, FileText } from 'lucide-react';
import { type WebsiteConfig } from '../services/siteConfigService';

interface WelcomeProps { onNavigate: (section: string) => void; config?: WebsiteConfig|null; secondaryHeading?: boolean; }

export const OriginalWelcomeFrame: React.FC<WelcomeProps> = ({ config: siteConfig, secondaryHeading = false }) => {
  const { language } = useLanguage();
  const en = language === 'en';
  const Heading = secondaryHeading ? 'h2' : 'h1';
  const custom = siteConfig?.hero || {};
  const tr = (english:string,hindi:string)=>en?english:hindi;
  // Upgrade the former built-in wording while retaining deliberate published edits.
  const copy = (key:string, fallback:string, legacy:string[]=[]):string => {
    const value=custom[key];
    return typeof value==='string'&&value.trim()&&!legacy.includes(value.trim())?value:fallback;
  };
  const brand=copy(en?'titleEn':'titleHi',tr('Krishan Sir Online Learning','कृष्ण सर ऑनलाइन लर्निंग'));
  const defaultBrand=brand===tr('Krishan Sir Online Learning','कृष्ण सर ऑनलाइन लर्निंग');
  const features=[
    {Icon:BookOpen,label:tr('Study Materials','अध्ययन सामग्री')},
    {Icon:Laptop,label:tr('Online Tests','ऑनलाइन टेस्ट')},
    {Icon:ClipboardList,label:tr('Practice Questions','अभ्यास प्रश्न')},
    {Icon:NotebookPen,label:tr('Revision Notes','रिवीजन नोट्स')},
  ];
  const qualifications=[
    {Icon:GraduationCap,label:tr('M.A. Political Science','एम.ए. राजनीति विज्ञान'),wide:false},
    {Icon:GraduationCap,label:tr('M.Phil.','एम.फिल.'),wide:false},
    {Icon:Award,label:tr('UGC NET – Political Science (2×)','UGC NET – राजनीति विज्ञान (2 बार)'),wide:true},
    {Icon:Award,label:tr('UGC NET – Education','UGC NET – शिक्षा'),wide:true},
    {Icon:BookOpen,label:tr('B.Ed. • M.Ed.','बी.एड. • एम.एड.'),wide:false},
    {Icon:FileText,label:tr('CTET (Both Levels) • HTET','CTET (दोनों स्तर) • HTET'),wide:false},
  ];
  return (
    <section data-ksol-educator-showcase className="relative isolate w-full min-w-0 overflow-hidden border-b border-[#e1d1f0] text-[#321049]" style={{background:'radial-gradient(ellipse at 17% 36%,#ffffff 0%,transparent 60%),radial-gradient(ellipse at 100% 0%,#e1c6fa 0%,transparent 57%),linear-gradient(135deg,#f8f2ff,#fff 49%,#ead9fb)'}}>
      <svg aria-hidden="true" viewBox="0 0 1440 480" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 -z-10 h-full w-full">
        <path d="M0 0H1440V60Q1160 180 760 80T0 45Z" fill="#e6d2f8" opacity=".36"/>
        <path d="M0 456Q260 405 620 453T1440 385V480H0Z" fill="#d6b5f4" opacity=".55"/>
        <path d="M0 474Q380 432 720 469T1440 425V480H0Z" fill="#a975db" opacity=".48"/>
        <path d="M1190 480Q1360 458 1440 400V480Z" fill="#ffad39" opacity=".57"/>
      </svg>
      <div className="relative mx-auto grid w-full min-w-0 max-w-7xl items-center gap-5 px-4 py-5 sm:px-6 sm:py-7 lg:grid-cols-[minmax(0,1.43fr)_minmax(0,1fr)] lg:gap-7 lg:px-8">
        <div className="min-w-0">
          <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-[#ffad4a] bg-gradient-to-r from-[#fff8ee] to-[#ffe9e9] px-3 py-1.5 text-[11px] font-extrabold tracking-wide text-[#691c92] shadow-sm sm:px-4 sm:text-xs">
            <GraduationCap aria-hidden="true" className="h-5 w-5 shrink-0"/>
            {copy(en?'eyebrowEn':'eyebrowHi',tr('100% FREE DIGITAL EDUCATION','100% निःशुल्क डिजिटल शिक्षा'),['FREE ONLINE LEARNING','निःशुल्क ऑनलाइन शिक्षा'])}
          </div>
          <p className="mt-3 border-l-4 border-[#842ab1] pl-3 text-xl font-black leading-tight text-[#3b075a] sm:text-3xl">{copy(en?'welcomeEn':'welcomeHi',tr('Welcome to','आपका स्वागत है'))}</p>
          <div className="relative mt-2">
            <div aria-hidden="true" className="absolute inset-x-3 -bottom-1.5 h-3 -rotate-1 rounded-full bg-gradient-to-r from-[#ff9d05] via-[#ffbf57] to-transparent"/>
            <Heading className="relative break-words rounded-xl bg-gradient-to-br from-[#9636b1] via-[#65178c] to-[#35065b] px-3 py-2.5 text-[clamp(1.45rem,3vw,2.7rem)] font-black leading-[1.16] tracking-tight text-white shadow-[0_4px_0_#350653,0_8px_16px_#68178b25] sm:px-4">
              {defaultBrand?<>{tr('Krishan Sir','कृष्ण सर')} <span className="text-[#ffb536]">{tr('Online Learning','ऑनलाइन लर्निंग')}</span></>:brand}
            </Heading>
          </div>
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-gradient-to-r from-white/90 to-[#e6cbfb] px-3 py-2 text-sm font-extrabold leading-snug text-[#72199a] sm:text-base lg:text-lg">
            <Laptop aria-hidden="true" className="h-5 w-5 shrink-0 text-[#c56808] sm:h-6 sm:w-6"/>
            {tr('Digital Learning & Examination Preparation Platform','डिजिटल शिक्षा एवं परीक्षा की तैयारी का संपूर्ण मंच')}
          </div>
          <div className="mt-4 space-y-2.5 text-[13px] leading-relaxed text-[#382e4b] sm:text-[15px]">
            <p className="border-l-[3px] border-[#f58b1f] pl-3">{copy(en?'descriptionEn':'descriptionHi',tr('A dedicated platform offering 100% free, high-quality learning that is accessible, engaging and effective for every learner.','प्रत्येक विद्यार्थी के लिए 100% निःशुल्क, सुलभ, रोचक और प्रभावी गुणवत्तापूर्ण शिक्षा प्रदान करने वाला समर्पित डिजिटल मंच।'),['A dedicated digital learning platform designed to make quality education accessible, engaging and meaningful for every learner.','प्रत्येक विद्यार्थी तक गुणवत्तापूर्ण शिक्षा को सरल, रोचक और प्रभावी रूप में पहुँचाने के उद्देश्य से विकसित एक समर्पित डिजिटल शिक्षण मंच।'])}</p>
            <p className="border-l-[3px] border-[#f58b1f] pl-3">{copy(en?'secondaryEn':'secondaryHi',tr('Explore bilingual resources for Classes 6–12, Social Science, NCERT, HBSE, online tests, practice questions, current affairs and competitive exam preparation — all in one place.','कक्षा 6–12, सामाजिक विज्ञान, NCERT, HBSE, द्विभाषी अध्ययन सामग्री, ऑनलाइन टेस्ट, अभ्यास प्रश्न, समसामयिक घटनाएँ एवं प्रतियोगी परीक्षाओं की तैयारी — सभी एक ही मंच पर।'),['Explore bilingual study resources for Classes 6–12, Social Science, NCERT and HBSE, along with online tests, practice questions, current affairs and competitive exam preparation.','यहाँ कक्षा 6–12, सामाजिक विज्ञान, NCERT एवं HBSE के लिए द्विभाषी अध्ययन सामग्री के साथ ऑनलाइन टेस्ट, अभ्यास प्रश्न, समसामयिक घटनाएँ और प्रतियोगी परीक्षाओं की तैयारी हेतु उपयोगी संसाधन उपलब्ध हैं।'])}</p>
          </div>
          <div className="mt-4 flex items-center gap-2 sm:gap-3">
            <span aria-hidden="true" className="h-px flex-1 bg-[#bb88e2]"/>
            <p className="min-w-0 rounded-xl bg-gradient-to-r from-[#9132b1] to-[#430762] px-3 py-2 text-center text-xs font-extrabold italic leading-snug text-white shadow-sm sm:text-sm lg:text-base">{copy(en?'taglineEn':'taglineHi',tr('Learn • Practice • Improve • Succeed','सीखें • अभ्यास करें • सुधार करें • सफलता पाएँ'),['Learn with Confidence. Prepare with Purpose. Achieve with Excellence.','आत्मविश्वास से सीखें। उद्देश्य के साथ तैयारी करें। उत्कृष्टता के साथ सफलता पाएँ।'])}</p>
            <span aria-hidden="true" className="h-px flex-1 bg-[#bb88e2]"/>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {features.map(({Icon,label})=><div key={label} className="flex min-w-0 items-center gap-2 rounded-xl border border-[#dfc7f4] bg-gradient-to-b from-white to-[#fff3ee] px-2 py-3 shadow-[0_3px_0_#fff,0_6px_12px_#5d228b14]"><Icon aria-hidden="true" className="h-6 w-6 shrink-0 text-[#7c249f]"/><span className="min-w-0 break-words text-xs font-extrabold leading-tight text-[#390b60]">{label}</span></div>)}
          </div>
        </div>
        <div className="relative min-w-0 rounded-[1.6rem] border border-white bg-white/75 p-1.5 shadow-[0_12px_32px_#6323a135,inset_0_0_0_2px_#eee0fc] sm:p-2">
          <div className="relative isolate grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] items-center gap-2 rounded-[1.25rem] bg-gradient-to-br from-[#8c3caf] via-[#651e91] to-[#41106d] px-2 pb-3 pt-3 sm:gap-3 sm:px-3">
            <svg aria-hidden="true" viewBox="0 0 400 180" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 -z-10 h-full w-full rounded-[1.25rem]">
              <path d="M0 170Q105 70 225 0H165Q60 55 0 128Z" fill="#bd6ce3" opacity=".38"/>
              <path d="M400 0Q365 70 307 90Q368 65 400 37Z" fill="#ff9c1a"/>
            </svg>
            <div className="relative -mt-4 aspect-square w-full overflow-hidden rounded-[1rem] border-[4px] border-white bg-[#eee7f6] shadow-[0_6px_0_#3f0b64,0_12px_22px_#260a4855] sm:-mt-5 sm:border-[5px]">
              <img src={`${import.meta.env.BASE_URL}${import.meta.env.PROD?'images/ksol-teacher-optimized.webp':'images/krishan-sir.png'}`} alt={tr('Krishan Kumar – TGT Social Science','कृष्ण कुमार – टीजीटी सामाजिक विज्ञान')} className="block h-full w-full object-cover object-[24%_28%]" loading="lazy" decoding="async" referrerPolicy="no-referrer"/>
            </div>
            <div className="min-w-0">
              <div className="break-words text-[clamp(1.15rem,2.5vw,2.25rem)] font-black leading-[1.1] tracking-tight text-white">{tr('Krishan Kumar','कृष्ण कुमार')}</div>
              <div className="mt-2 rounded-xl bg-gradient-to-r from-[#ffd271] to-[#ff981d] px-2 py-2 text-[10px] font-extrabold leading-snug text-[#3a0b5b] sm:text-xs">{tr('TGT Social Science • Government School Educator','टीजीटी सामाजिक विज्ञान • सरकारी विद्यालय शिक्षक')}</div>
            </div>
          </div>
          <div className="px-1 pb-1 pt-3 sm:px-2">
            <div className="flex items-center gap-2">
              <span aria-hidden="true" className="h-px flex-1 bg-[#b47cdc]"/>
              <h2 className="flex items-center gap-1.5 rounded-full bg-[#f0e4fc] px-2 py-1 text-center text-xs font-extrabold text-[#52137c] sm:text-sm"><GraduationCap aria-hidden="true" className="h-5 w-5 shrink-0"/>{tr('Academic Qualifications','शैक्षणिक योग्यताएँ')}</h2>
              <span aria-hidden="true" className="h-px flex-1 bg-[#b47cdc]"/>
            </div>
            <div className="mt-2 grid grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] gap-1.5">
              {qualifications.map(({Icon,label,wide})=><div key={label} className={(wide?'col-span-2 ':'')+'flex min-w-0 items-center gap-1.5 rounded-lg border border-[#dcc4f3] bg-gradient-to-b from-white to-[#f1e8fa] px-2 py-1.5 text-[10px] font-bold leading-snug text-[#390c5e] shadow-sm sm:text-xs'}><Icon aria-hidden="true" className={'h-4 w-4 shrink-0 '+(Icon===Award?'text-[#d67609]':'text-[#741d9b]')}/><span className="min-w-0 break-words">{label}</span></div>)}
            </div>
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#ffe0c7] bg-gradient-to-r from-[#fff8eb] to-[#fce4db] px-2.5 py-2.5 text-[11px] font-bold italic leading-snug text-[#4a0f71] sm:text-xs">
              <Target aria-hidden="true" className="h-6 w-6 shrink-0 text-[#e27808]"/>
              {tr('Guiding Students Towards Conceptual Clarity, Factual Accuracy & Board Exam Excellence','विद्यार्थियों को अवधारणात्मक स्पष्टता, तथ्यात्मक सटीकता एवं बोर्ड परीक्षा में उत्कृष्टता की ओर मार्गदर्शन')}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
