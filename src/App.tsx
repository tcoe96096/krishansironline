import {LEGACY_TEST_TARGETS} from './lib/teacherManagementValidation';
import React, { useState, useEffect, useLayoutEffect, useRef, lazy, Suspense } from 'react';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { Header } from './components/Header';
import { CompetitiveExamPage, usePublicExamCatalog, DEFAULT_EXAM } from './components/CompetitiveExamPage';
import { FloatingStudentLogin } from './components/FloatingStudentLogin';
import { FloatingAdvertisement } from './components/AdvertisementSystem';
import { AuthModal } from './components/AuthModal';
import {studentGoogleCallbackPending} from './components/GoogleStudentRegistration';
import {legacyLinkPending,legacyGoogleVerificationRequired,hasVerifiedGoogle} from './components/LegacyStudentGoogleVerification';

import { useAuth } from './context/AuthContext';
import { Hero } from './components/Hero';
import { isSlideImage,homePosterFor,type HomeSlide } from './services/homeSlider';
import { requireSupabase } from './lib/supabase';
import { NoticeBoard,HomeViewerPoster } from './components/NoticeBoard';
import { OriginalWelcomeFrame } from './components/OriginalWelcomeFrame';
import { QuickAccessCards } from './components/QuickAccessCards';
import { ClassSelector } from './components/ClassSelector';
import { ClassLearningPage, parseSchoolClass } from './components/ClassLearningPage';





import { KSOLIntroduction, KSOLVisionMission, KSOLValuesAndCommitment } from './components/KSOLAboutContent';


import { Footer } from './components/Footer';



import { PageHeaderBanner } from './components/PageHeaderBanner';
import { PublicInfoPage } from './components/PublicInfoPage';
import { publicInfoPages, type InfoPageId } from './data/publicInfo';
import { ClassLevel } from './types';
import { TEACHER_INFO } from './data/portalData';
import { getPublishedWebsiteConfig, readCachedSiteLogo, rememberPublishedSiteLogo, type WebsiteConfig } from './services/siteConfigService';
import { PublishedStudioRuntime } from './visual-editor/PublishedStudioRuntime';
import { parseStudioPages, studioTemplateSections } from './visual-editor/studioBuilder';
import {
  BookOpen,
  ClipboardCheck,
  UserRound,
  Award,
  FileText,
  Landmark,
  GraduationCap,
  HelpCircle,
  ArrowRight,
  ArrowLeft,
  Home,
  Sparkles,
  ChevronRight,
  MessageSquare,
  Laptop,
  TrainFront,
  Wallet,
  Lightbulb,
  Globe,
  FlaskConical,
  DraftingCompass,
  Dna,
  Atom,
  Telescope,
  Newspaper,
  Activity,
  Brain,
  CalendarDays,
  ArrowUpRight,
} from 'lucide-react';

// Keep dedicated routes and on-demand search out of the public homepage bundle.
const AboutTeacher=lazy(()=>import('./components/AboutTeacher').then(m=>({default:m.AboutTeacher})));
const ContactSection=lazy(()=>import('./components/ContactSection').then(m=>({default:m.ContactSection})));
const SearchModal=lazy(()=>import('./components/SearchModal').then(m=>({default:m.SearchModal})));
// Keep private workspaces and dedicated study routes out of the public homepage bundle.
const StudentDashboard=lazy(()=>import('./components/StudentDashboard').then(m=>({default:m.StudentDashboard})));
const OnlineTestEngine=lazy(()=>import('./components/OnlineTestEngine').then(m=>({default:m.OnlineTestEngine})));
const StudyMaterialsView=lazy(()=>import('./components/StudyMaterialsView').then(m=>({default:m.StudyMaterialsView})));
const ConstitutionCorner=lazy(()=>import('./components/ConstitutionCorner').then(m=>({default:m.ConstitutionCorner})));
const ResultsPortal=lazy(()=>import('./components/ResultsPortal').then(m=>({default:m.ResultsPortal})));
const AdminDashboard=lazy(()=>import('./components/AdminDashboard').then(m=>({default:m.AdminDashboard})));
const TeacherSiteWorkspace=lazy(()=>import('./components/TeacherSiteWorkspace').then(m=>({default:m.TeacherSiteWorkspace})));
// Load the large historical news archive only on a learning hub that needs it.
const CurrentAffairsView = lazy(()=>import('./components/CurrentAffairsView').then(m=>({default:m.CurrentAffairsView})));
const AffairsLoading=({en}:{en:boolean})=>{

  return <div role="status" aria-busy="true" className="mx-auto max-w-7xl px-4 py-8 text-center text-sm font-semibold text-sky-900"><span className="sr-only"><span className="mr-2 inline-block h-4 w-4 rounded-full border-2 border-sky-200 border-t-sky-800 motion-safe:animate-spin" aria-hidden="true"/>{en?'Loading study hub…':'अध्ययन केंद्र लोड हो रहा है…'}</span></div>;
};




const HTET_MISSION_ID = 'htet-2026-common-mock-test-01';
const HTET_MISSION_LINK = '/online-tests/?exam=HTET&testId=' + HTET_MISSION_ID;
const HTET_SERIES_LINK = '/all-exams/?exam=htet#htet-mission-success';
type HtetSeriesTest = { id:string; title:{en?:string;hi?:string}; total_marks:number; duration_minutes:number; chapter:string };
const HTET_POSTER_CACHE = 'ksol-htet-mission-poster-v1';
function readHtetPoster():string|undefined {
 try {const value=localStorage.getItem(HTET_POSTER_CACHE);return isSlideImage(value)?value:undefined;} catch {return undefined;}
}
function HtetMissionCard({ en, posterImage, configReady, showTests=false }: {en:boolean;posterImage:unknown;configReady:boolean;showTests?:boolean}) {
 const [cachedPoster]=useState(readHtetPoster);
 const [seriesTests,setSeriesTests] = useState<HtetSeriesTest[]>([]);
 const [loaded,setLoaded] = useState(false);
 const published=seriesTests.some(t=>t.id===HTET_MISSION_ID);
 const [qr,setQr] = useState('');
 const poster=isSlideImage(posterImage)?posterImage:!configReady?cachedPoster:undefined;
 useEffect(()=>{
   if(!configReady)return;
   try {if(isSlideImage(posterImage))localStorage.setItem(HTET_POSTER_CACHE,posterImage);else localStorage.removeItem(HTET_POSTER_CACHE);} catch {/* optional cache */}
 },[configReady,posterImage]);
 useEffect(()=>{
   let active=true;
   void Promise.resolve().then(()=>requireSupabase().from('tests').select('id,title,total_marks,duration_minutes,chapter').eq('audience_type','competitive').eq('target_exam','HTET').eq('is_published',true).like('chapter','HTET Mission Success 2026%').order('chapter',{ascending:true})).then(({data,error})=>{if(active){setSeriesTests(!error&&Array.isArray(data)?data as HtetSeriesTest[]:[]);setLoaded(!error);}}).catch(()=>{if(active)setLoaded(false);});
   void import('qrcode').then(m=>m.default.toDataURL('https://krishansir.online'+HTET_SERIES_LINK,{width:180,margin:4,errorCorrectionLevel:'M'})).then(value=>{if(active)setQr(value);}).catch(()=>{});
   return()=>{active=false;};
 },[]);
 const base=import.meta.env.BASE_URL.replace(/\/$/,'');
 const href=base+HTET_MISSION_LINK;
 const seriesHref=base+HTET_SERIES_LINK;
 return <section id="htet-mission-success" aria-label="HTET Mission Success 2026" className="mx-auto w-full max-w-[420px] px-3 py-2 sm:px-2">
   <div className="overflow-hidden rounded-xl border border-red-200 bg-gradient-to-br from-red-950 via-red-700 to-orange-600 text-white shadow-md">
     {poster?<a href={seriesHref} className="block focus-visible:outline focus-visible:outline-2 focus-visible:outline-white" aria-label={en?'HTET Mission Success 2026':'HTET मिशन सक्सेस 2026'}><img src={poster} alt="HTET Mission Success 2026 – Mega Free Test Series" className="block aspect-[3/2] w-full bg-red-950 object-contain" loading="eager" fetchPriority="high" decoding="async"/></a>:!configReady?<div className="aspect-[3/2] w-full bg-red-950" aria-hidden="true"/>:<div className="bg-red-950 px-4 py-3 text-white"><h2 className="text-base font-extrabold">HTET Mission Success 2026</h2><p className="text-xs text-amber-100">Mega Free Test Series · PRT / TGT / PGT</p></div>}
     <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/20 bg-white/95 px-3 py-2 text-slate-900">
       <div className="min-w-0 flex-1"><h3 className="text-sm font-black text-red-900 sm:text-base">{en?'Common Subjects – Mock Test 01':'सामान्य विषय – मॉडल टेस्ट 01'}</h3><p className="mt-1 text-xs font-semibold text-slate-700">90 {en?'questions':'प्रश्न'} · 90 {en?'marks':'अंक'} · 90 {en?'minutes':'मिनट'}</p><p className="mt-1 text-xs text-slate-600">{en?'Bilingual · Detailed solutions after final attempt':'द्विभाषी · अंतिम प्रयास के बाद विस्तृत समाधान'}</p>{!showTests&&<a className="mt-1 inline-block text-xs font-bold text-red-800 underline" href={seriesHref}>{en?'View all series tests':'सीरीज़ के सभी टेस्ट देखें'}</a>}</div>
       <div className="flex items-center gap-2">
        {configReady&&!poster&&qr&&<img src={qr} alt={en?'Scan QR to open the full HTET Mission Success series':'पूरी HTET मिशन सक्सेस सीरीज़ खोलने का QR कोड'} width={76} height={76} className="h-[76px] w-[76px] rounded border border-slate-200 bg-white" decoding="async"/>}
        {published?<a href={href} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-red-700 px-4 py-2 text-sm font-bold text-white hover:bg-red-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-900">{en?'Start Test':'टेस्ट शुरू करें'}</a>:loaded?<span className="rounded-xl bg-amber-100 px-3 py-2 text-xs font-bold text-amber-900">{en?'Coming soon':'शीघ्र उपलब्ध'}</span>:null}
       </div>
     </div>
     {showTests&&<div className="space-y-2 border-t border-red-100 bg-white p-3 text-slate-900">
       <h3 className="text-sm font-bold text-red-950">{en?'All series tests':'सीरीज़ के सभी टेस्ट'}</h3>
       {seriesTests.map(t=><a key={t.id} href={base+'/online-tests/?'+new URLSearchParams({exam:'HTET',testId:t.id}).toString()} className="flex items-center justify-between gap-2 rounded-lg border border-red-100 px-3 py-2 text-xs hover:bg-red-50"><span className="min-w-0"><b className="block break-words">{(en?t.title?.en:t.title?.hi)||t.title?.en||t.id}</b><span className="text-slate-500">{t.total_marks} {en?'marks':'अंक'} · {t.duration_minutes} {en?'min':'मिनट'}</span></span><ArrowRight className="h-4 w-4 shrink-0 text-red-800"/></a>)}
       {loaded&&seriesTests.length===0&&<p className="text-xs text-slate-500">{en?'Tests will appear here after publication.':'प्रकाशित होने पर टेस्ट यहाँ दिखाई देंगे।'}</p>}
     </div>}
   </div>
 </section>;
}

type HomeHubHeadline = {id:string;date:string;category:string;title:{en:string;hi:string};summary:{en:string;hi:string};relevance:{en:string;hi:string};source:string;sourceUrl:string;languages?:('en'|'hi')[];sourceLinks?:{en?:string;hi?:string};imageUrl?:string|null;imageCredit?:string|null};
// Cache the static, public news JSON only. Never cache sessions, test attempts or private data.
const HOME_NEWS_CACHE='ksol-public-news-session-v3';
const HOME_HIGHLIGHT_LIMIT=10;
const HOME_NEWS_TTL=300000;
type CachedHomeNews={savedAt:number;items:HomeHubHeadline[];importantItems:HomeHubHeadline[]};
function readHomeNewsCache():CachedHomeNews|null{
 try{
  const raw=sessionStorage.getItem(HOME_NEWS_CACHE);
  if(!raw||raw.length>500000)return null;
  const value=JSON.parse(raw) as CachedHomeNews;
  const age=Date.now()-value.savedAt;
  if(!Number.isFinite(age)||age<0||age>=HOME_NEWS_TTL||!Array.isArray(value.items)||!value.items.length||value.items.length>HOME_HIGHLIGHT_LIMIT||!Array.isArray(value.importantItems))return null;
  return value;
 }catch{return null;}
}
function rememberHomeNews(items:HomeHubHeadline[],importantItems:HomeHubHeadline[]){
 try{
  const raw=JSON.stringify({savedAt:Date.now(),items,importantItems});
  if(raw.length<=500000)sessionStorage.setItem(HOME_NEWS_CACHE,raw);
  else sessionStorage.removeItem(HOME_NEWS_CACHE);
 }catch{/* browser storage is optional */}
}
function HomeKnowledgeHub({en,onOpen,newsPoster}:{en:boolean;onOpen:(section:string)=>void;newsPoster?:HomeSlide}) {
  const [initialNews]=useState(readHomeNewsCache);
  const [headlines,setHeadlines]=useState<HomeHubHeadline[]>(()=>initialNews?.items??[]);
  const [loaded,setLoaded]=useState(Boolean(initialNews));
  const [selected,setSelected]=useState(0);
  const [pendingNews,setPendingNews]=useState<number|null>(null);
  const [playing,setPlaying]=useState(true);
  const [hovered,setHovered]=useState(false);
  const [focused,setFocused]=useState(false);
  const [failedImages,setFailedImages]=useState<Record<string,boolean>>({});
  const [readyImages,setReadyImages]=useState<Record<string,boolean>>({});
  const newsSlideRef=useRef<HTMLDivElement>(null);
  const [newsInView,setNewsInView]=useState(false);
  const [newsNearView,setNewsNearView]=useState(false);
  const [newsTabVisible,setNewsTabVisible]=useState(()=>!document.hidden);
  useEffect(()=>{
    const node=newsSlideRef.current;
    const onVisibility=()=>setNewsTabVisible(!document.hidden);
    document.addEventListener('visibilitychange',onVisibility);
    if(!node||typeof IntersectionObserver==='undefined'){setNewsNearView(true);setNewsInView(true);return()=>document.removeEventListener('visibilitychange',onVisibility);}
    const near=new IntersectionObserver(entries=>setNewsNearView(entries.some(e=>e.isIntersecting)),{rootMargin:'120px'});
    const visible=new IntersectionObserver(entries=>setNewsInView(entries.some(e=>e.isIntersecting)),{threshold:0.05});
    near.observe(node);visible.observe(node);
    return()=>{near.disconnect();visible.disconnect();document.removeEventListener('visibilitychange',onVisibility);};
  },[]);
  const [dailyQuestion,setDailyQuestion]=useState<import('./data/generalAwareness').GKEntry|null>(null);
  const [dailyAnswer,setDailyAnswer]=useState<number|null>(null);
  useEffect(()=>{
    let active=true;
    let timer:number|undefined;
    let selectedDay:number|undefined;
    let available:import('./data/generalAwareness').GKEntry[]=[];
    const refreshDailyQuestion=()=>{
      if(!active||!available.length)return;
      const now=Date.now();
      const day=Math.floor((now+330*60000)/86400000);
      if(selectedDay!==day){
        selectedDay=day;
        setDailyQuestion(available[day%available.length]);
        setDailyAnswer(null);
      }
      if(timer!==undefined)window.clearTimeout(timer);
      const nextMidnight=(day+1)*86400000-330*60000;
      timer=window.setTimeout(refreshDailyQuestion,Math.max(100,nextMidnight-Date.now()+100));
    };
    void import('./data/generalAwareness').then(({GK_ENTRIES})=>{
      if(!active)return;
      const seen=new Set<string>();
      available=GK_ENTRIES.filter(q=>{
        if(seen.has(q.id)||q.options.length!==4||q.correct<0||q.correct>=4||!Number.isInteger(q.correct)||!q.question.en||!q.question.hi||!q.explanation.en||!q.explanation.hi||!q.sourceUrl||q.options.some(option=>!option.en||!option.hi))return false;
        seen.add(q.id);
        return true;
      });
      refreshDailyQuestion();
    }).catch(()=>{});
    const onVisible=()=>{if(document.visibilityState==='visible')refreshDailyQuestion();};
    document.addEventListener('visibilitychange',onVisible);
    window.addEventListener('focus',refreshDailyQuestion);
    return()=>{
      active=false;
      if(timer!==undefined)window.clearTimeout(timer);
      document.removeEventListener('visibilitychange',onVisible);
      window.removeEventListener('focus',refreshDailyQuestion);
    };
  },[]);

  const [importantRows,setImportantRows]=useState<HomeHubHeadline[]>(()=>initialNews?.importantItems??[]);
  const [importantLoaded,setImportantLoaded]=useState(Boolean(initialNews));
  const [importantPeriod,setImportantPeriod]=useState<1|7>(1);
  useEffect(()=>{
    let active=true;
    const controller=new AbortController();
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)setPlaying(false);
    let editionKey=initialNews?JSON.stringify(initialNews.items):'';
    let loadingEdition=false,lastStarted=0;
    const load=async()=>{
      if(loadingEdition||Date.now()-lastStarted<60000)return;
      loadingEdition=true;lastStarted=Date.now();
      try{
        const url=new URL('current-affairs-highlights.json',new URL(import.meta.env.BASE_URL,window.location.origin));
        const res=await fetch(url,{cache:'no-cache',signal:controller.signal});
        if(!res.ok)throw new Error('Highlights unavailable');
        const feed=await res.json();
        if(!Array.isArray(feed.items)||!feed.items.length)throw new Error('No highlights');
        const nextItems=feed.items.slice(0,HOME_HIGHLIGHT_LIMIT) as HomeHubHeadline[];
        const nextKey=JSON.stringify(nextItems);
        const nextImportant:HomeHubHeadline[]=Array.isArray(feed.importantItems)?feed.importantItems:[];
        if(active){rememberHomeNews(nextItems,nextImportant);if(editionKey!==nextKey){editionKey=nextKey;setSelected(0);setPendingNews(null);setReadyImages({});setFailedImages({});setHeadlines(nextItems);}setImportantRows(previous=>JSON.stringify(previous)===JSON.stringify(nextImportant)?previous:nextImportant);}
      }catch{
        if(!active||editionKey)return;
        try{
          const reviewed=await import('./data/dailyCurrentAffairs');
          const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
          const seen=new Set<string>();
          const rows=[...reviewed.DAILY_AFFAIRS].filter(item=>item.date<=today).sort((a,b)=>b.date.localeCompare(a.date)).filter(item=>{const key=item.sourceUrl.replace(/\/$/,'');if(seen.has(key))return false;seen.add(key);return true;});
          const featured:HomeHubHeadline[]=[];
          const latest=rows[0]?.date;
          for(const item of rows.filter(item=>item.date===latest)){if(!featured.some(row=>row.category===item.category))featured.push(item);if(featured.length===HOME_HIGHLIGHT_LIMIT)break;}
          for(const item of rows){if(featured.length>=HOME_HIGHLIGHT_LIMIT)break;if(!featured.some(row=>row.id===item.id))featured.push(item);}
          if(active){setHeadlines(featured);setImportantRows(rows);}
        }catch{/* The hub links remain usable. */}
      }finally{loadingEdition=false;if(active){setLoaded(true);setImportantLoaded(true);}}
    };
    void load();
    const refresh=()=>{if(!document.hidden)void load();};
    const refreshTimer=window.setInterval(refresh,300000);
    document.addEventListener('visibilitychange',refresh);
    return()=>{active=false;controller.abort();window.clearInterval(refreshTimer);document.removeEventListener('visibilitychange',refresh);};
  },[]);
  const activeNews=headlines[selected];
  const activeSettled=Boolean(activeNews&&(!activeNews.imageUrl||readyImages[activeNews.id]||failedImages[activeNews.id]));
  const newsConnection=(navigator as Navigator & {connection?:{saveData?:boolean;effectiveType?:string}}).connection;
  const allowNewsPreload=!newsConnection?.saveData&&!['slow-2g','2g'].includes(newsConnection?.effectiveType||'');
  const preparedNews=pendingNews??(playing&&newsInView&&activeSettled&&allowNewsPreload&&headlines.length>1?(selected+1)%headlines.length:null);
  const requestNews=(index:number)=>setPendingNews(index===selected?null:index);
  // Keep the currently displayed story until the incoming photo is decoded.
  useEffect(()=>{
    if(pendingNews===null||!newsNearView||!newsTabVisible)return;
    const target=headlines[pendingNews];
    if(!target){setPendingNews(null);return;}
    const img=newsSlideRef.current?.querySelector<HTMLImageElement>('img[data-news-index="'+pendingNews+'"]');
    if(!target.imageUrl||failedImages[target.id]||(readyImages[target.id]&&img?.complete&&img.naturalWidth>0)){
      setSelected(pendingNews);setPendingNews(null);
    }
  },[pendingNews,headlines,readyImages,failedImages,newsNearView,newsTabVisible]);
  useEffect(()=>{
    if(!newsNearView||!newsTabVisible)return;
    const index=activeSettled?(pendingNews??selected):selected;
    const target=headlines[index];
    if(!target?.imageUrl||failedImages[target.id])return;
    const timer=window.setTimeout(()=>{
      const img=newsSlideRef.current?.querySelector<HTMLImageElement>('img[data-news-index="'+index+'"]');
      if(!img?.complete||!img.naturalWidth)setFailedImages(old=>({...old,[target.id]:true}));
    },12000);
    return()=>window.clearTimeout(timer);
  },[headlines,selected,pendingNews,activeSettled,failedImages,newsNearView,newsTabVisible]);
  useEffect(()=>{
    if(!playing||hovered||focused||!newsInView||!newsTabVisible||!activeSettled||pendingNews!==null||headlines.length<2)return;
    const timer=window.setTimeout(()=>setPendingNews((selected+1)%headlines.length),6500);
    return()=>window.clearTimeout(timer);
  },[playing,hovered,focused,headlines.length,newsInView,newsTabVisible,selected,activeSettled,pendingNews]);
  const t=(english:string,hindi:string)=>en?english:hindi;
  const lang=en?'en':'hi';
  const story=headlines[selected]||headlines[0];
  // Show the category illustration only when a photo is absent or has actually failed.
  const artByCategory:Record<string,{Icon:typeof Globe;colors:[string,string]}>= {
    'Economy':{Icon:Wallet,colors:['#12364a','#0c766e']},
    'International':{Icon:Globe,colors:['#182954','#3559a8']},
    'Education & Science':{Icon:FlaskConical,colors:['#31265c','#7453a2']},
    'Constitution & Polity':{Icon:Landmark,colors:['#5a2821','#9b532e']},
    'National':{Icon:Landmark,colors:['#583a1b','#a56b27']},
    'Haryana State':{Icon:Landmark,colors:['#294d30','#658a36']},
    'Environment':{Icon:Globe,colors:['#154638','#479454']},
    'Sports':{Icon:Award,colors:['#183951','#35769b']},
    'Awards & Honours':{Icon:Award,colors:['#633a1d','#ac8136']},
    'Government Schemes':{Icon:FileText,colors:['#374264','#5868a5']},
    'Reports & Indices':{Icon:Activity,colors:['#164c55','#368787']},
    'Appointments & Obituaries':{Icon:UserRound,colors:['#343b55','#646a8a']},
    'Important Days':{Icon:CalendarDays,colors:['#69404a','#a45e6d']},
    'Culture':{Icon:BookOpen,colors:['#69334d','#a85c85']},
  };
  const art=artByCategory[story?.category||'']||{Icon:Newspaper,colors:['#22334b','#4f698a']};
  const photoVisible=Boolean(story?.imageUrl&&readyImages[story.id]&&!failedImages[story.id]);
  const showNewsIllustration=Boolean(story&&(!story.imageUrl||failedImages[story.id]));
  const languageOf=(item:HomeHubHeadline)=>item.languages&&!item.languages.includes(lang)?item.languages[0]||lang:lang;
  const storyLang=story?languageOf(story):lang;
  const sourceLink=story?.sourceLinks?.[storyLang]||story?.sourceUrl;
  const dateLabel=(date:string)=>new Intl.DateTimeFormat(en?'en-IN':'hi-IN',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'));
  const categoryLabel=(category:string)=>en?category:({'National':'राष्ट्रीय','International':'अंतरराष्ट्रीय','Haryana State':'हरियाणा','Constitution & Polity':'राजव्यवस्था','Education & Science':'शिक्षा एवं विज्ञान','Economy':'अर्थव्यवस्था','Environment':'पर्यावरण','Sports':'खेल','Culture':'संस्कृति','Important Days':'महत्वपूर्ण दिवस','Awards & Honours':'पुरस्कार एवं सम्मान','Appointments & Obituaries':'नियुक्तियाँ एवं निधन','Government Schemes':'सरकारी योजनाएँ','Reports & Indices':'रिपोर्ट एवं सूचकांक'} as Record<string,string>)[category]||category;
  const currentDay=new Date(Date.now()+330*60000).toISOString().slice(0,10);
  const importantStart=new Date(new Date(currentDay+'T00:00:00Z').getTime()-(importantPeriod-1)*86400000).toISOString().slice(0,10);
  const sourceKey=(url:string)=>{
    try{const u=new URL(url);const prid=u.searchParams.get('PRID')||u.searchParams.get('prid');return /(^|\.)pib\.gov\.in$/i.test(u.hostname)&&prid?'pib:'+prid:u.hostname.replace(/^www\./,'')+u.pathname.replace(/\/$/,'');}catch{return url;}
  };
  const titleKey=(value:string)=>value.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]/gu,'');
  const seenIds=new Set(headlines.map(x=>x.id));
  const seenSources=new Set(headlines.flatMap(x=>[x.sourceUrl,...Object.values(x.sourceLinks||{}).filter((v):v is string=>typeof v==='string')]).map(sourceKey));
  const seenTitles=new Set(headlines.flatMap(x=>[x.title.en,x.title.hi]).filter(Boolean).map(titleKey));
  // Date-first selection: older curated items must never displace newer eligible reports.
  const priorityTopics=new Set(['Haryana State','Constitution & Polity','International','Economy','Education & Science','Government Schemes','Reports & Indices','Appointments & Obituaries','Awards & Honours','Environment','Sports','Important Days']);
  const examPriority=(row:HomeHubHeadline)=>{
    const headline=row.title.en+' '+row.title.hi;
    const routine=/auction results?|underwriting auction|money market operations|government stock|extension of period|cut.off yield|नीलामी परिणाम/i.test(headline);
    const summary=row.summary?.[languageOf(row)]||'';
    const detail=summary&&!/Read the original official release for details|विस्तार के लिए मूल सरकारी विज्ञप्ति पढ़ें/.test(summary);
    return (priorityTopics.has(row.category)?3:0)+(detail?2:0)+(/reviewed source-linked/i.test(row.source)?1:0)-(routine?5:0);
  };
  const uniqueImportant=[...importantRows].sort((a,b)=>b.date.localeCompare(a.date)||examPriority(b)-examPriority(a)).filter(row=>{
    if(row.date<importantStart||row.date>currentDay||seenIds.has(row.id))return false;
    const links=[row.sourceUrl,...Object.values(row.sourceLinks||{}).filter((v):v is string=>typeof v==='string')].map(sourceKey);
    const titles=[row.title.en,row.title.hi].filter(Boolean).map(titleKey);
    if(links.some(x=>seenSources.has(x))||titles.some(x=>seenTitles.has(x)))return false;
    seenIds.add(row.id);links.forEach(x=>seenSources.add(x));titles.forEach(x=>seenTitles.add(x));return true;
  });
  if(importantPeriod===1 && !uniqueImportant.length){
    uniqueImportant.push(...headlines.filter(row=>row.date===currentDay));
  }
  const importantItems:HomeHubHeadline[]=[];
  // Diversify categories inside each date before proceeding to an older date.
  for(const day of [...new Set(uniqueImportant.map(row=>row.date))]){
    const dayRows=uniqueImportant.filter(row=>row.date===day);
    const pickedCategories=new Set<string>();
    for(const row of dayRows){if(importantItems.length>=8)break;if(!pickedCategories.has(row.category)){importantItems.push(row);pickedCategories.add(row.category);}}
    for(const row of dayRows){if(importantItems.length>=8)break;if(!importantItems.some(x=>x.id===row.id))importantItems.push(row);}
    if(importantItems.length>=8)break;
  }
  const periods=[['daily','Daily','दैनिक'],['weekly','Weekly','साप्ताहिक'],['monthly','Monthly','मासिक'],['quarterly','Quarterly','त्रैमासिक'],['halfyearly','Half-yearly','अर्धवार्षिक'],['yearly','Yearly','वार्षिक']];
  const modules=[{key:'daily',Icon:Newspaper,label:t('News','समाचार'),detail:t('Latest headlines','नवीनतम समाचार'),tone:'text-[#800000]'},{key:'daily',Icon:Activity,label:t('Current Affairs','करंट अफेयर्स'),detail:t('Daily analysis','दैनिक विश्लेषण'),tone:'text-[#800000]'},{key:'gk',Icon:Brain,label:t('General Awareness','सामान्य जागरूकता'),detail:t('Knowledge bank','ज्ञान बैंक'),tone:'text-[#800000]'}];
  const focus='focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#793bb0]';
  const move=(delta:number)=>{if(headlines.length)requestNews((selected+delta+headlines.length)%headlines.length);};
  return <section aria-labelledby="home-knowledge-title" className="relative isolate overflow-hidden border-y border-[#dfd2ef]/55 bg-[#faf7fd] text-[#000000]">
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[length:100%_100%] bg-center bg-no-repeat opacity-[0.38]" style={{backgroundImage:'url("'+import.meta.env.BASE_URL+(import.meta.env.PROD?'images/ksol-news-background-optimized.webp':'images/file_00000000a02082119d43a7413105b3b7.png')+'")'}}/>
    <div className="relative mx-auto max-w-7xl bg-transparent px-3 sm:px-5 [text-shadow:0_1px_0_rgba(255,255,255,0.9)]">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#c44708] py-2.5">
        <div className="flex min-w-0 items-center gap-2.5"><Globe aria-hidden="true" className="h-8 w-8 shrink-0 text-[#800000]"/><div>
          <h2 id="home-knowledge-title" className="text-xl font-extrabold leading-tight tracking-tight text-[#000000] sm:text-2xl">{t('Current Affairs & GK Hub','करंट अफेयर्स एवं GK हब')}</h2>
          <p className="text-xs font-bold tracking-[.12em] text-[#000000]">{t('KSOL • DAILY INTELLIGENCE','KSOL • दैनिक ज्ञान')}</p>
        </div></div>
        <div className="flex items-center gap-2 text-xs font-bold text-[#000000]"><span className="h-2 w-2 rounded-full bg-emerald-600"/>{t('Latest edition','नवीनतम संस्करण')}{headlines[0]&&<time dateTime={headlines[0].date} className="text-[#000000]">{dateLabel(headlines[0].date)}</time>}</div>
      </header>
      <div className="grid lg:grid-cols-[minmax(0,1.22fr)_minmax(0,1fr)_minmax(0,.63fr)]">
        <div aria-label={t('Day highlights slideshow','दिन की प्रमुख खबरों का स्लाइड शो')} className="min-w-0 py-1.5 lg:pr-3" onMouseEnter={()=>setHovered(true)} onMouseLeave={()=>setHovered(false)} onFocusCapture={()=>setFocused(true)} onBlurCapture={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null))setFocused(false);}}>
          <div className="mb-1 flex items-center justify-between gap-2"><h3 className="flex items-center gap-2 text-[15px] font-extrabold uppercase tracking-wide text-[#000000]"><span className="h-4 w-1 bg-[#c44708]"/>{newsPoster?t('Featured announcement','विशेष सूचना'):headlines.some(row=>row.date!==currentDay)?t('Latest Highlights','हाल की प्रमुख खबरें'):t('Highlights of the Day','दिन की प्रमुख खबरें')}</h3><span className="w-14 shrink-0 text-right text-xs font-bold tabular-nums text-[#000000]">{newsPoster?'':headlines.length?String(selected+1).padStart(2,'0')+' / '+String(headlines.length).padStart(2,'0'):'—'}</span></div>
          <div ref={newsSlideRef} className="relative isolate aspect-[5/4] max-h-[400px] min-h-[240px] w-full overflow-hidden bg-transparent">
            {newsPoster?<div className="absolute inset-0 bg-transparent">{newsPoster.href?<a href={newsPoster.href} className="absolute inset-0 block focus-visible:outline focus-visible:outline-2 focus-visible:outline-purple-600"><img src={newsPoster.image} alt={newsPoster.title||t('Featured announcement','विशेष सूचना')} loading="lazy" decoding="async" className="h-full w-full object-contain"/></a>:<img src={newsPoster.image} alt={newsPoster.title||t('Featured announcement','विशेष सूचना')} loading="lazy" decoding="async" className="h-full w-full object-contain"/>}</div>:<>
            <div className={'absolute inset-0 overflow-hidden text-white '+(photoVisible?'invisible':'')} style={{background:'linear-gradient(125deg,'+art.colors[0]+','+art.colors[1]+')'}} aria-hidden="true">
              <div className="absolute -right-10 -top-24 h-80 w-80 rounded-full border-[35px] border-white/10"/>
              <div className="absolute -left-16 top-20 h-56 w-56 rounded-full border-[22px] border-white/10"/>
              {showNewsIllustration&&<div className="absolute inset-x-0 top-0 flex h-[65%] flex-col items-center justify-center gap-2 px-4 text-center [text-shadow:none]">
                <art.Icon className="h-20 w-20 opacity-90 sm:h-24 sm:w-24" strokeWidth={1.3}/>
                <span className="text-sm font-extrabold tracking-wide sm:text-base">{story?categoryLabel(story.category):t('KSOL Daily Briefing','KSOL दैनिक समाचार')}</span>
                <span className="text-[10px] font-semibold tracking-wide text-white/80">{t('Illustration • KSOL','विषय चित्र • KSOL')}</span>
              </div>}
            </div>
            {headlines.map((item,i)=>item.imageUrl&&!failedImages[item.id]&&((selected===i&&(newsNearView&&newsTabVisible||readyImages[item.id]))||(preparedNews===i&&newsNearView&&newsTabVisible&&activeSettled))?<div key={item.id+':'+item.imageUrl} aria-hidden={selected!==i||!readyImages[item.id]} className={'absolute inset-0 bg-transparent transition-opacity duration-300 ease-in-out motion-reduce:transition-none '+(selected===i&&readyImages[item.id]?'opacity-100':'pointer-events-none opacity-0')}><img data-news-index={i} src={item.imageUrl} alt={selected===i?item.title[languageOf(item)]:''} loading="eager" fetchPriority={selected===i?'auto':'low'} decoding="async" referrerPolicy="no-referrer" onLoad={e=>{const img=e.currentTarget;void img.decode().catch(()=>{}).then(()=>{if(img.isConnected&&img.naturalWidth>0)setReadyImages(prev=>({...prev,[item.id]:true}));});}} onError={()=>setFailedImages(prev=>({...prev,[item.id]:true}))} className="absolute inset-0 block h-full w-full object-contain object-center"/></div>:null)}
            {photoVisible&&story&&<span className="absolute right-1.5 top-1.5 z-10 max-w-[75%] truncate rounded-sm bg-black/50 px-1.5 py-0.5 text-[10px] text-white [text-shadow:0_1px_3px_black]">{t('Photo: ','फोटो: ')}{story.imageCredit||story.source.split(' — ')[0]}</span>}
            <div className="absolute inset-x-0 bottom-0 z-20 min-w-0 bg-gradient-to-t from-black/70 via-black/40 to-transparent px-2.5 pb-1 pt-6 text-white [text-shadow:0_1px_3px_black,0_0_5px_black]">
              {story?<div className="grid h-[100px] min-w-0 grid-rows-[14px_36px_16px_18px] gap-1 overflow-hidden">
                <div className="flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap text-[10px] font-bold leading-[14px]"><span className="min-w-0 truncate uppercase tracking-wide text-[#fed7aa]">{categoryLabel(story.category)}</span><span className="shrink-0 text-white/70">·</span><time dateTime={story.date} className="shrink-0 text-white/90">{dateLabel(story.date)}</time></div>
                <h4 className="line-clamp-2 min-w-0 break-words text-[14px] font-extrabold leading-[18px] text-white sm:text-[15px]">{story.title[storyLang]}</h4>
                <p className="truncate min-w-0 text-xs leading-4 text-white/90">{story.summary[storyLang]}</p>
                <div className="flex min-w-0 items-center justify-between gap-2 overflow-hidden whitespace-nowrap"><a href={sourceLink} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-1 text-xs font-extrabold text-[#fed7aa] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">{t('Read original news','मूल समाचार पढ़ें')}<ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true"/></a><span className="min-w-0 truncate text-[10px] text-white/85">{story.source.split(' — ')[0]}</span></div>
              </div>:<p role="status" className="flex h-[100px] items-end pb-2 text-sm text-white">{loaded?t('Open the hub for available news.','उपलब्ध समाचार हब में देखें।'):<span className="sr-only">{t('Loading daily highlights…','दैनिक हाइलाइट्स लोड हो रही हैं…')}</span>}</p>}
              <div className="flex h-8 min-w-0 items-center justify-between gap-1 border-t border-white/20">
                <div className="flex h-7 min-w-0 flex-1 items-center gap-0.5">{headlines.map((item,i)=><button key={item.id} type="button" onClick={()=>requestNews(i)} aria-label={t('Show highlight ','हाइलाइट दिखाएं ')+(i+1)} aria-current={selected===i?'true':undefined} className="flex h-7 min-w-0 max-w-5 flex-1 items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"><span className={'block h-1.5 w-1.5 max-w-full rounded-full transition-colors motion-reduce:transition-none sm:h-2 sm:w-2 '+(selected===i?'bg-white':'bg-white/45 hover:bg-white/75')}/></button>)}</div>
                <div className="flex shrink-0 items-center gap-1"><button type="button" onClick={()=>move(-1)} aria-label={t('Previous highlight','पिछली खबर')} className="flex h-7 w-7 items-center justify-center text-white hover:text-[#fed7aa] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"><ArrowLeft className="h-4 w-4"/></button><button type="button" onClick={()=>setPlaying(p=>!p)} aria-label={playing?t('Pause slideshow','स्लाइड शो रोकें'):t('Play slideshow','स्लाइड शो चलाएं')} className="h-7 w-7 shrink-0 text-xs font-bold text-white hover:text-[#fed7aa] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">{playing?'Ⅱ':'▶'}</button><button type="button" onClick={()=>move(1)} aria-label={t('Next highlight','अगली खबर')} className="flex h-7 w-7 items-center justify-center text-white hover:text-[#fed7aa] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"><ArrowRight className="h-4 w-4"/></button></div>
              </div>
            </div>
            </>}
          </div>
        </div>
        <div className="flex min-w-0 flex-col border-t border-[#dfd2ef]/55 py-1.5 lg:border-l lg:border-t-0 lg:px-3">
          <div className="mb-1 flex items-center gap-1.5"><Activity aria-hidden="true" className="h-4 w-4 shrink-0 text-[#c44708]"/><h3 className="text-[15px] font-extrabold uppercase tracking-wide text-[#000000]">{t('Important Current Affairs','महत्वपूर्ण करेंट अफेयर्स')}</h3></div>
          <div className="flex min-w-0 border-b border-[#dfd2ef]/55 text-sm font-bold" aria-label={t('Current affairs period','करेंट अफेयर्स अवधि')}>
            {([1,7] as const).map(days=><button key={days} type="button" aria-pressed={importantPeriod===days} onClick={()=>setImportantPeriod(days)} className={'flex-1 border-b-2 px-1 py-1.5 text-center '+(importantPeriod===days?'border-[#c44708] bg-transparent text-[#000000]':'border-transparent text-[#000000] hover:text-[#000000]')+' '+focus}>{days===1?t('Today','आज'):t('Last 7 Days','पिछले 7 दिन')}</button>)}
          </div>
          <div className="min-h-0 max-h-[310px] overflow-y-auto lg:max-h-[clamp(180px,24vw,330px)]" aria-label={t('Selected exam-relevant updates','चयनित परीक्षा उपयोगी अपडेट')}>
            {!loaded||!importantLoaded?<p role="status" className="sr-only">{t('Loading important updates…','महत्वपूर्ण अपडेट लोड हो रहे हैं…')}</p>:importantItems.length===0?<p className="py-3 text-xs text-[#000000]">{t('No verified updates for this period yet.','इस अवधि के सत्यापित समाचार अभी उपलब्ध नहीं हैं।')}</p>:importantItems.map(item=>{
              const itemLang=languageOf(item);
              const link=item.sourceLinks?.[itemLang]||item.sourceUrl;
              const brief=item.title[itemLang]||item.title.en||item.title.hi;
              return <a key={item.id} href={link} target="_blank" rel="noopener noreferrer" title={brief} className={'group flex min-w-0 items-start gap-1.5 border-b border-[#793bb0]/15 px-1 py-1.5 last:border-b-0 hover:bg-white/10 '+focus}><span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 bg-[#c44708]"/><span className="min-w-0 flex-1"><span className="block text-xs font-bold leading-tight text-[#800000]">{categoryLabel(item.category)} · {dateLabel(item.date)}</span><span className="line-clamp-2 block text-[14px] font-bold leading-snug text-[#000000] group-hover:underline">{brief}</span></span><ArrowUpRight aria-hidden="true" className="mt-1 h-3.5 w-3.5 shrink-0 text-[#800000]"/></a>;
            })}
          </div>
          <button type="button" onClick={()=>onOpen(importantPeriod===1?'daily':'weekly')} className={'mt-auto flex w-full items-center justify-between gap-1 border-t border-[#dfd2ef]/55 pt-1.5 text-left text-xs font-bold text-[#800000] '+focus}>{t('View more current affairs','और करेंट अफेयर्स देखें')}<ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0"/></button>
        </div>
        <div className="flex min-w-0 flex-col gap-2 border-t border-[#dfd2ef]/55 py-1.5 lg:border-l lg:border-t-0 lg:pl-3">
          <nav aria-label={t('Knowledge sections','ज्ञान अनुभाग')} className="grid grid-cols-3 shrink-0 border-b border-[#101b36]/15 lg:grid-cols-1">
          {modules.map(({key,Icon,label,detail,tone})=><button key={label} type="button" onClick={()=>onOpen(key)} className={'flex min-w-0 flex-col items-center justify-center gap-1 border-r border-[#dfd2ef]/55 px-1 py-1.5 text-center last:border-r-0 hover:bg-white/10 lg:flex-row lg:justify-start lg:gap-2 lg:border-b lg:border-r-0 lg:px-2 lg:text-left lg:last:border-b-0 '+focus}><Icon aria-hidden="true" className={'h-5 w-5 shrink-0 '+tone}/><span className="min-w-0"><span className="block text-sm font-extrabold leading-tight sm:text-sm">{label}</span><span className="block text-xs font-semibold leading-tight text-[#000000]">{detail}</span></span><ArrowUpRight aria-hidden="true" className="ml-auto hidden h-4 w-4 shrink-0 text-[#800000] lg:block"/></button>)}
        </nav>
          <div className="min-w-0 max-h-[300px] overflow-y-auto pr-1" aria-label={t('Daily GK Challenge','आज का ज्ञान प्रश्न')}>
            <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-[#dfd2ef] pb-1.5"><h3 className="flex items-center gap-1.5 text-sm font-extrabold uppercase tracking-wide text-[#000000]"><Brain aria-hidden="true" className="h-4 w-4 shrink-0 text-[#c44708]"/>{t('Daily GK Challenge','आज का ज्ञान प्रश्न')}</h3><span className="shrink-0 text-[10px] font-bold text-[#800000]">{t('1 question','1 प्रश्न')}</span></div>
          {dailyQuestion?<div className="min-w-0">
            <div className="mb-1 text-[10px] font-semibold text-[#800000]">{categoryLabel(dailyQuestion.category)} · {t('Daily practice','दैनिक अभ्यास')}</div>
            <h4 className="mb-1.5 text-sm font-bold leading-snug text-[#000000]">{dailyQuestion.question[lang]}</h4>
            <div className="divide-y divide-[#e8dff1]">
              {dailyQuestion.options.map((option,i)=><button key={i} type="button" disabled={dailyAnswer!==null} onClick={()=>setDailyAnswer(i)} className={'flex min-h-7 w-full items-center gap-2 px-1 py-1 text-left text-xs font-semibold leading-snug '+(dailyAnswer!==null&&i===dailyQuestion.correct?'bg-emerald-100/60 font-bold text-emerald-800':dailyAnswer===i?'bg-red-100/60 text-red-800':'text-[#000000] hover:bg-white/20')+' '+focus}><span className="flex h-5 w-5 shrink-0 items-center justify-center border border-current text-[10px] font-bold">{String.fromCharCode(65+i)}</span><span className="min-w-0 flex-1">{option[lang]}</span>{dailyAnswer!==null&&i===dailyQuestion.correct&&<span aria-hidden="true">✓</span>}</button>)}
            </div>
            <div aria-live="polite" className="mt-1.5 min-h-[50px] text-xs leading-snug text-[#000000]">
              {dailyAnswer===null?<p>{t('Select an answer to reveal the explanation.','उत्तर चुनें और उसकी व्याख्या देखें।')}</p>:<><p className={'font-bold '+(dailyAnswer===dailyQuestion.correct?'text-emerald-800':'text-red-700')}>{dailyAnswer===dailyQuestion.correct?t('Correct answer!','सही उत्तर!'):t('Correct answer: ','सही उत्तर: ')+dailyQuestion.options[dailyQuestion.correct][lang]}</p><p className="mt-0.5">{dailyQuestion.explanation[lang]}</p><a href={dailyQuestion.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-0.5 inline-block text-[10px] font-semibold text-[#800000] underline">{dailyQuestion.source}</a></>}
            </div>
            <button type="button" onClick={()=>onOpen('mcq')} className={'mt-1 inline-flex items-center gap-1 border-b border-[#c44708] text-xs font-bold text-[#800000] '+focus}>{t('Practice more questions','और प्रश्न हल करें')}<ArrowRight aria-hidden="true" className="h-3.5 w-3.5"/></button>
          </div>:<p className="py-3 text-xs text-[#000000]">{t('Explore the general knowledge question bank.','सामान्य ज्ञान प्रश्न बैंक देखें।')} <button type="button" onClick={()=>onOpen('mcq')} className="font-bold text-[#800000] underline">{t('Open','खोलें')}</button></p>}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-3 border-y border-[#dfd2ef]/55 bg-transparent">
        {([{key:'one',Icon:Lightbulb,label:t('Daily Facts','दैनिक तथ्य'),tone:'text-[#800000]'},{key:'mcq',Icon:HelpCircle,label:t('Daily Quiz & MCQ','दैनिक क्विज एवं MCQ'),tone:'text-[#800000]'},{key:'notes',Icon:FileText,label:t('Revision & PDF','रिवीजन एवं PDF'),tone:'text-[#800000]'}]).map(({key,Icon,label,tone})=><button key={key} type="button" onClick={()=>onOpen(key)} className={'flex min-h-10 items-center justify-center gap-1.5 border-r border-[#dfd2ef]/55 px-1.5 py-2 text-center text-sm font-bold last:border-r-0 hover:bg-white/10 '+focus}><Icon className={'h-5 w-5 shrink-0 '+tone} aria-hidden="true"/>{label}<ArrowRight className="hidden h-3.5 w-3.5 text-[#000000] sm:block" aria-hidden="true"/></button>)}
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-2 py-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="text-xs font-bold uppercase tracking-wide text-[#800000]">{t('Archives','संकलन')}</span>{periods.map(([key,english,hindi])=><button key={key} type="button" onClick={()=>onOpen(key)} className={'border-r border-[#dfd2ef]/55 pr-2 text-xs font-bold text-[#000000] last:border-r-0 hover:text-[#800000] '+focus}>{t(english,hindi)}</button>)}</div>
        <button type="button" onClick={()=>onOpen('daily')} className={'inline-flex items-center gap-1 border-b border-[#c44708] py-1 text-xs font-extrabold text-[#000000] hover:text-[#000000] '+focus}>{t('Explore Knowledge Hub','पूरा ज्ञान हब देखें')}<ArrowRight className="h-4 w-4" aria-hidden="true"/></button>
      </footer>
    </div>
  </section>;
}

// Homepage-only social rail. Existing footer links remain available as a fallback.
const homeSocialLinks = [
  { name: 'YouTube', url: 'https://www.youtube.com/@krishansironline', brand: 'youtube' },
  { name: 'Facebook', url: 'https://www.facebook.com/profile.php?id=61597557241356', brand: 'facebook' },
  { name: 'Instagram', url: 'https://www.instagram.com/krishansironline/', brand: 'instagram' },
] as const;

function FloatingSocialRail({en}:{en:boolean}) {
  return <nav data-testid="floating-social-rail" aria-label={en?'Connect with us on social media':'सोशल मीडिया पर हमसे जुड़ें'}
    className="fixed left-[max(0px,env(safe-area-inset-left))] top-1/2 z-30 flex w-12 -translate-y-1/2 flex-col gap-1 rounded-r-2xl border border-l-0 border-white/20 bg-[#290b40]/95 p-0.5 shadow-[0_6px_24px_rgba(41,11,64,0.28)] print:hidden [body.exam-mode-active_&]:hidden">
    {homeSocialLinks.map(({name,url,brand})=><a key={brand} href={url} target="_blank" rel="noopener noreferrer"
      aria-label={en?name+' (opens in a new tab)':name+' (नए टैब में खुलेगा)'}
      className="group flex h-11 w-11 shrink-0 items-center gap-2 overflow-hidden rounded-full border border-transparent bg-[#290b40] px-[5px] text-xs font-bold text-white transition-[width,background-color,border-color] duration-200 hover:w-36 hover:border-[#ffab55] hover:bg-[#4c117e] focus-visible:w-36 focus-visible:border-[#ffab55] focus-visible:bg-[#4c117e] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#ffab55] motion-reduce:transition-none">
      <span aria-hidden="true" className={'grid h-8 w-8 shrink-0 place-items-center rounded-full '+(brand==='youtube'?'bg-[#ff0000]':brand==='facebook'?'bg-[#1877f2]':'bg-[radial-gradient(circle_at_30%_100%,#feda75_0%,#fa7e1e_25%,#d62976_55%,#962fbf_78%,#4f5bd5_100%)]')}>
        {brand==='youtube'?<svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="4" fill="white"/><path d="m10 8 6 4-6 4Z" fill="#ff0000"/></svg>:brand==='facebook'?<svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true" fill="white"><path d="M14.2 24V13.2h3.6l.6-4.2h-4.2V6.3c0-1.2.4-2.1 2.1-2.1h2.3V.4C18.2.3 16.8 0 15.2 0c-3.4 0-5.7 2.1-5.7 5.9V9H6v4.2h3.5V24z"/></svg>:<svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="white" strokeWidth="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="white" stroke="none"/></svg>}
      </span>
      <span aria-hidden="true" className="whitespace-nowrap opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none">{name}</span>
    </a>)}
  </nav>;
}

type PageId = 'home' | 'classes' | 'exams' | 'tests' | 'materials' | 'polity' | 'affairs' | 'results' | 'about' | 'contact' | 'studentDashboard' | 'teacher' | 'teacherRegistration' | 'teacherLogin' | 'teacherDashboard' | 'admin' | 'adminPreview' | InfoPageId;

const VALID_PAGES: PageId[] = [
  'home',
  'classes',
  'exams',
  'tests',
  'materials',
  'polity',
  'affairs',
  'results',
  'about',
  'contact',
  'studentDashboard',
  'teacher',
  'teacherRegistration',
  'teacherLogin',
  'teacherDashboard',
  'admin',
  'adminPreview',
  ...publicInfoPages.map(p=>p.id),
];


type StoreRelease = { version:string; url:string };
// Resolve only a published, complete official APK. Never use a cached button URL on click.
async function readLatestAndroidRelease(signal:AbortSignal):Promise<StoreRelease|null>{
  const data:unknown[]=[];
  // Scan all public releases, including pages dominated by non-Android tags.
  // Fail closed if the safety bound is reached; never silently choose an older APK.
  for(let page=1;page<=10;page++){
    const response=await fetch('https://api.github.com/repos/tcoe96096/krishansironline/releases?per_page=100&page='+page,{signal,credentials:'omit',cache:'no-store',headers:{Accept:'application/vnd.github+json'}});
    if(!response.ok)throw Error('Android release metadata unavailable');
    const rows:unknown=await response.json();
    if(!Array.isArray(rows))throw Error('Invalid Android release metadata');
    data.push(...rows);
    if(rows.length<100)break;
    if(page===10)throw Error('Android release history exceeds verification limit');
  }
  // The signed-release workflow publishes one actual APK, never an Actions ZIP.
  // Only exact versioned assets from our official repository may be linked.
  const officialAndroid=(data:unknown):StoreRelease|null=>{
    if(!Array.isArray(data))return null;
    let latest:{code:number;release:StoreRelease}|null=null;
    for(const row of data){
      if(!row||row.draft!==false||typeof row.tag_name!=='string')continue;
      const match=/^android-v([1-9][0-9]{0,8})$/.exec(row.tag_name);
      if(!match||!Array.isArray(row.assets))continue;
      const code=Number(match[1]);
      if(code<3)continue;
      const url='https://github.com/tcoe96096/krishansironline/releases/download/'+row.tag_name+'/KSOL.apk';
      const complete=(name:string,downloadUrl:string)=>row.assets.filter((asset:any)=>asset?.name===name&&asset?.state==='uploaded'&&asset?.browser_download_url===downloadUrl&&Number(asset.size)>0).length===1;
      if(!complete('KSOL.apk',url)||!complete('KSOL.apk.sha256',url+'.sha256'))continue;
      if(!latest||code>latest.code)latest={code,release:{version:match[1],url}};
    }
    return latest?.release??null;
  };
  if(!Array.isArray(data))throw Error('Invalid Android release metadata');
  return officialAndroid(data);
}

function KSOLAppStore({en,logo}:{en:boolean;logo:string|null}) {
  const [releases,setReleases]=useState<{android:StoreRelease|null;ios:StoreRelease|null}>({android:null,ios:null});
  const [status,setStatus]=useState<'loading'|'ready'|'error'>('loading');
  const [guide,setGuide]=useState<'auto'|'android'|'ios'|null>('auto');
  const [refresh,setRefresh]=useState(0);
  const [downloadBusy,setDownloadBusy]=useState(false);
  const [downloadMessage,setDownloadMessage]=useState<'checking'|'missing'|'error'|null>(null);
  const downloadBusyRef=useRef(false);
  const storeRef=useRef<HTMLElement>(null);
  const [storeNear,setStoreNear]=useState(false);
  useEffect(()=>{
    const node=storeRef.current;
    if(!node||typeof IntersectionObserver==='undefined'){setStoreNear(true);return;}
    const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting)){setStoreNear(true);observer.disconnect();}},{rootMargin:'300px'});
    observer.observe(node);return()=>observer.disconnect();
  },[]);
  const tr=(a:string,b:string)=>en?a:b;
  useEffect(()=>{
    if(!storeNear)return;
    const controller=new AbortController();
    setStatus('loading');
    setReleases({android:null,ios:null});
    const timeout=window.setTimeout(()=>{controller.abort();setStatus('error');},15000);
    const validate=(value:unknown,platform:'android'|'ios'):StoreRelease|null=>{
      if(!value||typeof value!=='object')return null;
      const item=value as Partial<StoreRelease>;
      if(typeof item.version!=='string'||!item.version.trim()||typeof item.url!=='string')return null;
      try{
        const url=new URL(item.url);
        if(url.protocol!=='https:'||url.username||url.password)return null;
        if(platform==='android'&&!(url.hostname==='github.com'&&url.pathname.startsWith('/tcoe96096/krishansironline/releases/download/')&&url.pathname.endsWith('.apk')))return null;
        if(platform==='ios'&&url.hostname!=='apps.apple.com'&&url.hostname!=='testflight.apple.com')return null;
        return {version:item.version.slice(0,50),url:url.href};
      }catch{return null;}
    };
    const readJson=async(url:string)=>{
      const response=await fetch(url,{signal:controller.signal,credentials:'omit',cache:'no-cache'});
      if(!response.ok)throw Error('Release metadata unavailable');
      return response.json();
    };
    Promise.allSettled([
      readLatestAndroidRelease(controller.signal),
      readJson(import.meta.env.BASE_URL+'ksol-app-release.json')
    ]).then(([github,metadata])=>{
      if(controller.signal.aborted)return;
      // Never promote a missing/unpublished Android APK or an Actions artifact.
      const android=github.status==='fulfilled'?github.value:null;
      const ios=metadata.status==='fulfilled'?validate(metadata.value?.ios,'ios'):null;
      setReleases({android,ios});
      if(android)setGuide(current=>current==='android'?null:current);
      if(ios)setGuide(current=>current==='ios'?null:current);
      setStatus(github.status==='fulfilled'?'ready':'error');
    }).finally(()=>window.clearTimeout(timeout));
    return ()=>{window.clearTimeout(timeout);controller.abort();};
  },[refresh,storeNear]);
  // Re-resolve on every tap so a page left open never downloads yesterday's APK.
  const downloadLatestAndroid=async()=>{
    if(downloadBusyRef.current)return;
    downloadBusyRef.current=true;setDownloadBusy(true);setDownloadMessage('checking');
    const controller=new AbortController();
    const timeout=window.setTimeout(()=>controller.abort(),15000);
    try{
      const latest=await readLatestAndroidRelease(controller.signal);
      if(!latest){setReleases(current=>({...current,android:null}));setStatus('ready');setDownloadMessage('missing');return;}
      setReleases(current=>({...current,android:latest}));setStatus('ready');
      setDownloadMessage(null);setGuide(null);
      // Same-tab navigation works on mobile and keeps Android's download prompt intact.
      window.location.assign(latest.url);
    }catch{
      setDownloadMessage('error');setStatus('error');
    }finally{window.clearTimeout(timeout);downloadBusyRef.current=false;setDownloadBusy(false);}
  };
  // Use exactly the same published logo as Header; never an AI rendition or a different fallback image.
  const [logoFailed,setLogoFailed]=useState(false);
  useEffect(()=>setLogoFailed(false),[logo]);
  const brand=(className:string)=>logo&&!logoFailed
    ? <img key={logo} src={logo} alt="Krishan Sir Online Learning logo" className={className+' bg-white object-contain shrink-0'} decoding="sync" draggable={false} style={{imageRendering:"auto",filter:"none",opacity:1}} onError={()=>setLogoFailed(true)}/>
    : <span aria-hidden="true" className={className+' grid place-items-center bg-white text-[8px] font-bold text-[#39135e]'}>KSOL</span>;
  const glyph=(name:'download'|'book'|'refresh'|'shield'|'cap'|'bolt',className='h-4 w-4')=><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className}>
    {name==='download'?<><path d="M12 3v12m-5-5 5 5 5-5"/><path d="M4 15v5h16v-5"/></>:name==='book'?<><path d="M12 6C9 3 5 3 2 5v15c4-2 7-2 10 1 3-3 6-3 10-1V5c-3-2-7-2-10 1Z"/><path d="M12 6v15"/></>:name==='refresh'?<><path d="M20 10a8 8 0 0 0-14-5L3 8m0-5v5h5M4 14a8 8 0 0 0 14 5l3-3m0 5v-5h-5"/></>:name==='shield'?<><path d="m12 2 9 4v6c0 5-4 8-9 10-5-2-9-5-9-10V6z"/><path d="m8 12 3 3 5-6"/></>:name==='cap'?<><path d="m2 9 10-5 10 5-10 5Z"/><path d="M6 11v6c4 3 8 3 12 0v-6m4-2v7"/></>:<path d="m13 2-9 12h7l-1 8 10-13h-7z"/>}
  </svg>;
  const platformLogo=(ios:boolean)=>ios?<svg aria-hidden="true" viewBox="0 0 24 24" className="h-12 w-12 sm:h-14 sm:w-14"><path fill="#15121b" d="M17.1 12.3c0-2 1-3.5 2.9-4.6-1-1.5-2.6-2.2-4.7-2.4-2-.2-3.5 1.2-4.5 1.2-1 0-2.6-1.1-4.2-1.1C3.3 5.5 1 8.1 1 12.5c0 4 2.9 9.5 5.6 9.5 1.2 0 2.1-.9 4-.9 2 0 2.7.9 4.1.9 2.1 0 4.1-3.5 4.9-5.8-1.6-.7-2.5-2.1-2.5-3.9zM14.2 3.6C15.2 2.4 15.8 1 15.6 0c-1.3.1-2.8.9-3.7 1.9-1 1.1-1.5 2.4-1.4 3.6 1.4.1 2.8-.7 3.7-1.9z"/></svg>:<svg aria-hidden="true" viewBox="0 0 44 44" className="h-12 w-12 sm:h-14 sm:w-14"><path d="M3 31 A19 19 0 0 1 41 31 Z" fill="#16a34a"/><path d="M10 16 L6 8 M34 16 L38 8" stroke="#16a34a" strokeWidth="2.7" strokeLinecap="round"/><circle cx="13" cy="22" r="1.8" fill="white"/><circle cx="31" cy="22" r="1.8" fill="white"/></svg>;
  const phone=(ios:boolean)=><div className="relative z-10 w-[43%] max-w-[205px] shrink-0" style={{aspectRatio:'9 / 19.5',transformOrigin:'50% 95%',transform:ios?'translateY(-7px) perspective(1050px) rotateZ(6deg) rotateY(16deg)':'translateY(2px) perspective(1050px) rotateZ(-6deg) rotateY(-16deg)',containerType:'inline-size'}}>
    {/* Dark titanium device rails, separate from the original live screen/logo. */}
    <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{borderRadius:ios?'15% / 7%':'11% / 5%',transform:ios?'translate(-7px,4px)':'translate(7px,4px)',background:ios?'linear-gradient(90deg,#141418 0%,#777680 1.4%,#c6c4cb 2.6%,#5b5a63 4.2%,#29292e 6%,#121216 12%)':'linear-gradient(90deg,#121418 88%,#30343b 94%,#6d727c 96%,#b9bfc9 97.5%,#3b3e45 99%,#15171b 100%)',boxShadow:'0 15px 22px #17102040,0 2px 2px #08080b99,inset 0 0 0 1px #07080a'}}/>
    <div aria-hidden="true" className="pointer-events-none absolute z-20" style={{top:'10%',height:'77%',width:'1px',left:ios?'-5px':undefined,right:ios?undefined:'-5px',background:'linear-gradient(180deg,transparent,#ffffffb0 18%,#92959e70 48%,#fff9 75%,transparent)'}}/>
    {[{top:'22%',height:'6%'},{top:'31%',height:'11%'}].map((key,index)=><span key={index} aria-hidden="true" className="pointer-events-none absolute z-20 rounded-[2px]" style={{top:key.top,height:key.height,width:'3px',left:ios?'-7px':undefined,right:ios?undefined:'-7px',background:'linear-gradient(90deg,#222329,#91949b,#41424a)',boxShadow:'0 1px 1px #0b0b0e,inset 0 0 0 .5px #bbbbc466'}}/>)}
    {[12,78].map(top=><span key={top} aria-hidden="true" className="pointer-events-none absolute z-20" style={{top:top+'%',height:'1px',width:'5px',left:ios?'-6px':undefined,right:ios?undefined:'-6px',background:'#17181c',opacity:.75}}/>)}
    <div className="relative h-full w-full p-[3px]" style={{borderRadius:ios?'15% / 7%':'11% / 5%',background:ios?'linear-gradient(145deg,#a5a2ae 0%,#414149 8%,#17171c 24%,#67646d 70%,#b9b5bf 95%,#33323a)':'linear-gradient(145deg,#a9b1bd 0%,#454b55 8%,#16191e 24%,#656c78 70%,#bdc4cf 95%,#333640)',boxShadow:'0 13px 23px #27133945, 0 4px 7px #120a1d66, inset 0 0 0 1px #ffffff99, inset 0 0 0 2px #514b59'}}>
      <div className="relative h-full w-full bg-[#0b0b0e] p-[2px]" style={{borderRadius:'inherit',boxShadow:'inset 0 0 0 1px #0a0810'}}>
        <div className="relative flex h-full w-full flex-col overflow-hidden bg-white text-[5.5cqw] leading-tight text-[#23152f]" style={{borderRadius:ios?'13% / 6%':'9% / 4.1%'}}>
          <div className="relative shrink-0 bg-gradient-to-br from-[#421077] via-[#65219b] to-[#7a39b2] px-[4cqw] pb-[3cqw] text-white">
            <div className="relative flex h-[12cqw] items-center justify-between px-0.5 text-[4.5cqw] font-semibold">
              <span>9:41</span>
              {ios?<span className="absolute left-1/2 top-[4px] h-[10px] w-[31%] -translate-x-1/2 rounded-full bg-[#08090c] shadow-inner sm:h-[12px]"><span className="absolute right-1 top-[2px] h-[5px] w-[5px] rounded-full bg-[#202937] ring-1 ring-[#0b0f17]"/></span>:<span className="absolute left-1/2 top-[5px] h-[7px] w-[7px] -translate-x-1/2 rounded-full bg-[#08090c] ring-1 ring-[#2b2636]"><span className="absolute left-[2px] top-[2px] h-[2px] w-[2px] rounded-full bg-[#465366]"/></span>}
              <svg aria-hidden="true" viewBox="0 0 37 12" className="h-[9px] w-[27px] shrink-0 fill-current sm:w-[34px]"><path d="M0 11V8h2v3zm4 0V5h2v6zm4 0V2h2v9zM14 5q5-5 10 0l-1 1q-4-4-8 0zm2 3q3-3 6 0l-1 1q-2-2-4 0zM19 11l-1-1h2z"/><rect x="26" y="2" width="9" height="8" rx="2" fill="none" stroke="currentColor"/><rect x="27.5" y="3.5" width="6" height="5" rx="1"/><path d="M36 4v4h1V4z"/></svg>
            </div>
            <div className="flex items-center justify-between">
              <svg viewBox="0 0 24 24" aria-hidden="true" className="h-3.5 w-3.5 fill-none stroke-current sm:h-4 sm:w-4" strokeWidth="2" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
              {brand("h-[20cqw] w-[20cqw] rounded-full ring-1 ring-white/90")}
              <svg viewBox="0 0 24 24" aria-hidden="true" className="h-3.5 w-3.5 fill-none stroke-current sm:h-4 sm:w-4" strokeWidth="1.8"><circle cx="12" cy="8" r="3"/><path d="M5 20v-2a7 7 0 0 1 14 0v2z"/></svg>
            </div>
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-[3.2cqw] overflow-hidden p-[4cqw]">
            <div className="relative flex min-h-0 flex-1 flex-col justify-center overflow-hidden rounded-md bg-gradient-to-br from-[#3b1267] via-[#7834a7] to-[#a567d2] p-[4cqw] text-white">
              <div className="pr-[17cqw]"><span className="block text-[3.6cqw] font-semibold tracking-wide">KRISHAN SIR ONLINE</span><strong className="mt-1 block text-[6.7cqw] leading-tight">FREE ONLINE<br/>EDUCATION</strong></div>
              <span className="mt-1 text-[3.5cqw]">Learn • Practice • Achieve</span>
              {brand("absolute right-1 top-1 h-[16cqw] w-[16cqw] rounded-full ring-1 ring-white/90")}
            </div>
            <strong className="shrink-0">Latest PPT / PDF</strong>
            <div className="grid shrink-0 grid-cols-2 gap-1"><div className="rounded-md bg-[#e8dcfc] py-[4.5cqw] text-center font-bold">PPT</div><div className="rounded-md bg-[#dceaff] py-2 text-center font-bold text-[#345ca3] sm:py-2.5">PDF</div></div>
            <strong className="shrink-0">Latest Current Affairs</strong>
            <div className="flex shrink-0 items-center gap-[2cqw] rounded-md bg-[#f0eafa] p-[3cqw]"><span className="grid h-[12cqw] w-[12cqw] shrink-0 place-items-center rounded bg-[#8ebec5] text-white">◎</span><span className="min-w-0 leading-tight">Daily News Updates<br/><span className="text-[3.7cqw] text-slate-600">Today's important news</span></span></div>
            <strong className="shrink-0">Video Lessons</strong><div className="grid shrink-0 grid-cols-2 gap-1"><span className="rounded-md bg-gradient-to-br from-[#5a168b] to-[#8640b4] py-[5cqw] text-center text-white">▶</span><span className="rounded-md bg-gradient-to-br from-[#8d40bc] to-[#b074d5] py-[5cqw] text-center text-white">▶</span></div>
          </div>
          <div className="shrink-0 border-t border-[#e9e1f2] bg-white px-1 pt-1">
            <div className="flex items-center justify-around gap-0.5 text-[4.5cqw] font-semibold"><span className="rounded-full bg-[#8336b4] px-1.5 py-1 text-white">Home</span><span>Tests</span><span>Study</span><span>Profile</span></div>
            <div className="mx-auto my-1 h-[2px] w-[29%] rounded-full bg-[#332c38]"/>
          </div>
        </div>
      </div>
    </div>
  </div>;
  // Automatically display the temporary release notice only while Android is confirmed unpublished.
  // Published links never open the notice. Guides remain available only on explicit request.
  const activeGuide=guide==='auto'?(status==='ready'&&!releases.android?'android':null):guide;
  const platform=(ios:boolean)=>{
    const key=ios?'ios':'android';
    const release=releases[key];
    const buttonClass='flex min-h-[44px] w-full items-center justify-center gap-1 rounded-xl px-1.5 py-2.5 text-[12px] font-extrabold text-white shadow-[0_4px_10px_#32204425] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6628a0] sm:text-sm '+(ios?'bg-gradient-to-b from-[#443d55] to-[#171320]':'bg-gradient-to-b from-[#19b34e] to-[#067233]');
    const buttonText=<>{glyph('download','h-4 w-4 shrink-0')}<span>{release?(ios?tr('Install App','ऐप इंस्टॉल करें'):tr('Download APK','APK डाउनलोड करें')):ios?tr('Install Web App','वेब ऐप इंस्टॉल करें'):tr('Release Pending','रिलीज लंबित')}</span><span aria-hidden="true">›</span></>;
    return <div className={'relative isolate flex min-w-0 flex-col items-center overflow-hidden rounded-[24px] border border-white bg-white/85 px-2.5 py-4 text-center shadow-[0_12px_28px_#39205d22] sm:px-4 sm:py-6 '+(ios?'text-[#22182d]':'text-[#123e25]')}>
      <div aria-hidden="true" className={'absolute -bottom-5 -right-4 -z-10 h-16 w-[135%] -rotate-12 rounded-[50%] '+(ios?'bg-gradient-to-r from-[#f1e8ff] to-[#d5b6f5]':'bg-gradient-to-r from-[#effff5] to-[#c4f0d5]')}/>
      <div className={'mb-2 grid h-[65px] w-[76px] place-items-center rounded-[50%] sm:h-[78px] sm:w-[94px] '+(ios?'bg-[#f1e9fc]':'bg-[#e7f9ed]')}>{platformLogo(ios)}</div>
      <h3 className="text-xl font-black tracking-tight sm:text-2xl">{ios?'Apple iOS':'Android'}</h3>
      <p className="mb-4 mt-1 min-h-[2.3em] text-[11px] leading-tight text-[#4e455b] sm:text-xs">{release?(ios?'v'+release.version:tr('Build ','बिल्ड ')+release.version):ios?tr('Safari web app available','Safari वेब ऐप उपलब्ध'):status==='loading'?tr('Checking…','जांच जारी…'):status==='error'?tr('Status unavailable — retry','स्थिति उपलब्ध नहीं — फिर जाँचें'):tr('Signed APK pending','Signed APK लंबित')}</p>
      {!ios?<button type="button" disabled={downloadBusy} aria-busy={downloadBusy} onClick={()=>void downloadLatestAndroid()} className={buttonClass+' disabled:opacity-60'}>{downloadBusy?tr('Checking latest…','नया वर्जन जांच रहे हैं…'):buttonText}</button>:release?<a href={release.url} className={buttonClass} onClick={()=>setGuide(null)}>{buttonText}</a>:<button type="button" aria-expanded={activeGuide===key} onClick={()=>setGuide(activeGuide===key?null:key)} className={buttonClass}>{buttonText}</button>}
    </div>;
  };
  return <section ref={storeRef} id="ksol-app-store" aria-labelledby="ksol-app-store-title" className="relative isolate overflow-hidden border-y border-[#dfd0f0] bg-[#f5effc] py-7 sm:py-10 xl:py-12" style={{background:'radial-gradient(ellipse at 49% 34%,#ffffff 0%,transparent 50%),radial-gradient(ellipse at 100% 0%,#d8c0f9 0%,transparent 58%),linear-gradient(130deg,#fcf9ff 0%,#f0e6fc 55%,#fbf7ff 100%)'}}>
    <svg aria-hidden="true" viewBox="0 0 1440 500" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 -z-10 h-full w-full">
      <defs><linearGradient id="ksol-wave-v4" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#e6d4fa"/><stop offset="1" stopColor="#9a6bd8"/></linearGradient></defs>
      <path d="M0 414C230 490 380 380 590 438S1060 530 1440 397V500H0Z" fill="url(#ksol-wave-v4)" opacity=".38"/>
      <path d="M0 459C245 415 410 511 680 478S1160 382 1440 463V500H0Z" fill="#b995ea" opacity=".27"/>
      <path d="M0 459C245 415 410 511 680 478S1160 382 1440 463" fill="none" stroke="white" strokeWidth="2" opacity=".85"/>
      <path d="M530 85Q810 -40 1180 24" fill="none" stroke="white" strokeWidth="2" opacity=".75"/>
      <path d="M780 0Q420 100 495 400" fill="none" stroke="white" opacity=".45"/>
    </svg>
    <div className="mx-auto grid max-w-[1600px] items-center gap-6 px-4 sm:px-8 xl:grid-cols-[minmax(0,1fr)_minmax(365px,1.08fr)_minmax(0,1fr)] xl:gap-6">
      <div className="relative text-center xl:text-left">
        <div className="mb-5 flex items-center justify-center gap-3 xl:justify-start">{brand("h-[88px] w-[88px] shrink-0 rounded-full border-2 border-white shadow-sm sm:h-[104px] sm:w-[104px]")}<div className="min-w-0 border-l border-[#8e5ab5] pl-3 text-left"><p className="text-[10px] font-bold tracking-[0.15em] text-[#7447a4] sm:text-xs">KRISHAN SIR ONLINE</p><h2 id="ksol-app-store-title" className="text-[clamp(1.1rem,2.05vw,2rem)] font-black leading-tight tracking-tight text-[#39135e]">KSOL APP STORE</h2></div></div>
        <h3 className="text-[clamp(1.75rem,3.65vw,3.3rem)] font-black italic leading-[1.16] tracking-tight text-[#280942]"><span className="block">{tr('Your Education.','आपकी शिक्षा।')}</span><span className="relative mt-1 inline-block rounded-tl-[30px] rounded-br-[30px] bg-gradient-to-r from-[#a94fe4] via-[#7331aa] to-[#4b177d] px-3 py-1.5 text-white shadow-[0_4px_13px_#67319b25]">{tr('Your Mobile.','आपके मोबाइल पर।')}</span></h3>
        <div aria-hidden="true" className="mx-auto mt-2 h-[3px] w-3/5 rounded-full bg-gradient-to-r from-transparent via-[#d69a45] to-transparent xl:ml-8"/>
        <p className="mt-5 text-base leading-relaxed text-[#5d4b74] sm:text-lg">{tr('One App. Unlimited Learning.','एक ऐप। असीमित अध्ययन।')}<br/>{tr('Absolutely Free.','पूरी तरह मुफ्त।')}</p>
        <div className="mt-5 inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-2 rounded-full border border-white bg-white/55 px-3 py-2.5 text-[11px] font-bold text-[#58258a] shadow-sm xl:justify-start">
          <span className="flex items-center gap-1">{glyph('shield')}{tr('Official platform','आधिकारिक प्लेटफॉर्म')}</span><span className="flex items-center gap-1">{glyph('cap')}{tr('Free education','मुफ्त शिक्षा')}</span><span className="flex items-center gap-1">{glyph('bolt')}{tr('Easy updates','आसान अपडेट')}</span>
        </div>
        <svg aria-hidden="true" viewBox="0 0 180 76" className="pointer-events-none mt-4 hidden h-14 w-32 opacity-80 xl:block"><path d="M90 65C63 43 33 47 6 58l14-37C46 14 70 25 90 48c20-23 44-34 70-27l14 37c-27-11-57-15-84 7Z" fill="#c6a0e9"/><path d="M90 61C63 38 40 35 16 48l14-36C54 7 77 24 90 48c13-24 36-41 60-36l14 36c-24-13-47-10-74 13Z" fill="#fff"/><path d="M90 48v13M28 28q34-5 56 20m68-20q-34-5-56 20" fill="none" stroke="#e2cff7" strokeWidth="2"/></svg>
      </div>
      <div className="relative min-w-0">
        <div aria-hidden="true" className="relative mx-auto flex w-full max-w-[460px] items-end justify-center gap-3 px-3 pb-9 pt-8 sm:gap-5">
          <div className="absolute inset-x-4 top-6 bottom-5 rounded-full bg-[radial-gradient(ellipse_at_center,_#d4b3fa_0%,_transparent_72%)]"/>
          <div className="absolute bottom-3 left-[4%] right-[4%] h-12 rounded-[50%] bg-gradient-to-r from-[#8f62c9] via-[#c3a1ed] to-[#9b70d0] shadow-[0_15px_28px_#7732b04d,inset_0_-2px_4px_#f6e9ff]"/>
          <div className="absolute bottom-9 left-[4%] right-[4%] h-7 rounded-[50%] border-2 border-white/80 bg-gradient-to-b from-[#f8f0ff] to-[#bd96e7] shadow-[0_2px_8px_#ffffffaa]"/>
          {phone(false)}{phone(true)}
        </div>
        <span className="sr-only">{tr('Illustrative app home screen preview','ऐप होम स्क्रीन का सांकेतिक प्रीव्यू')}</span>
      </div>
      <div className="mx-auto w-full max-w-[520px] min-w-0 space-y-3">
        <div className="grid grid-cols-2 gap-3">{platform(false)}{platform(true)}</div>
        <div className="flex items-center justify-evenly gap-1 rounded-full border border-white bg-white/55 px-2 py-2 text-xs font-bold text-[#5a2488] shadow-sm sm:text-sm">
          <button type="button" aria-expanded={activeGuide==='android'} onClick={()=>setGuide(activeGuide==='android'?null:'android')} className="flex items-center gap-1 rounded px-1 py-1 focus-visible:ring-2 focus-visible:ring-purple-700">{glyph('book')}{tr('Android guide','Android गाइड')}</button><span aria-hidden="true" className="h-5 w-px bg-[#bda0da]"/>
          <button type="button" aria-expanded={activeGuide==='ios'} onClick={()=>setGuide(activeGuide==='ios'?null:'ios')} className="flex items-center gap-1 rounded px-1 py-1 focus-visible:ring-2 focus-visible:ring-purple-700">{glyph('book')}{tr('iOS guide','iOS गाइड')}</button>
        </div>
        <div className="flex items-center justify-center gap-3"><span aria-hidden="true" className="h-px flex-1 bg-gradient-to-r from-transparent to-[#bba0d8]"/><button type="button" disabled={status==='loading'} onClick={()=>setRefresh(n=>n+1)} className="flex items-center gap-2 rounded px-2 py-1 text-base font-extrabold text-[#532181] disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-purple-700">{glyph('refresh','h-5 w-5')}{tr('Check updates','अपडेट जांचें')}</button><span aria-hidden="true" className="h-px flex-1 bg-gradient-to-l from-transparent to-[#bba0d8]"/></div>
        <p role="status" aria-live="polite" className="text-center text-xs text-[#594b69]">{downloadMessage==='checking'?tr('Checking the newest official Android APK…','सबसे नया आधिकारिक Android APK जांच रहे हैं…'):downloadMessage==='missing'?tr('No official signed APK is published yet.','अभी कोई आधिकारिक Signed APK प्रकाशित नहीं है।'):downloadMessage==='error'?tr('Could not verify the latest APK. Tap Download to retry.','नया APK सत्यापित नहीं हो सका। दोबारा डाउनलोड दबाएं।'):status==='loading'?tr('Checking release status…','रिलीज स्थिति जांच रहे हैं…'):status==='error'?tr('Release status unavailable. Try again.','रिलीज स्थिति उपलब्ध नहीं। पुनः जांचें।'):tr('Official release status checked.','आधिकारिक रिलीज स्थिति जांची गई।')}</p>
        {activeGuide&&<div className="flex items-center gap-3 rounded-[20px] border border-white bg-white/75 p-3 text-xs leading-relaxed text-[#30243e] shadow-[0_6px_18px_#42255e10]"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#eee1fc] text-[#6a269b]">{glyph('download','h-6 w-6')}</span><p>{activeGuide==='ios'?releases.ios?tr('Select Install App to open the official iOS distribution link.','आधिकारिक iOS लिंक खोलने के लिए Install App चुनें।'):tr('Open krishansir.online in Safari → Share → Add to Home Screen → Add (enable Open as Web App if shown). This is a web app, not a native iOS release.','Safari में krishansir.online खोलें → Share → Add to Home Screen → Add (Open as Web App विकल्प दिखे तो चालू रखें)। यह वेब ऐप है, नेटिव iOS ऐप नहीं।'):releases.android?tr('Select Download APK to download the official KSOL.apk file, open it, and follow Android’s installation prompts.','Download APK चुनें, डाउनलोड हुई KSOL.apk फाइल खोलें और Android के इंस्टॉल निर्देशों का पालन करें।'):tr('The official signed Android APK is not published yet. A browser Add to Home Screen shortcut is the website, not the native Android app, and does not receive native logo or interface updates. Until publication, use the website.','आधिकारिक signed Android APK अभी प्रकाशित नहीं हुई है। ब्राउज़र का Add to Home Screen शॉर्टकट वेबसाइट है, नेटिव Android ऐप नहीं; उसमें नेटिव लोगो या इंटरफेस के अपडेट नहीं आते। तब तक वेबसाइट का उपयोग करें।')}</p></div>}
      </div>
    </div>
  </section>;
}

const MainApp: React.FC = () => {
  const { language, t } = useLanguage();
  const { user, profile, profileLoading, isAdmin, adminLoading } = useAuth();
  const [homeSections, setHomeSections] = useState<Record<string, boolean>>({});
  const [publishedConfig, setPublishedConfig] = useState<WebsiteConfig | null>(null);
  const [publishedConfigReady,setPublishedConfigReady]=useState(false);
  const [siteLogo,setSiteLogo]=useState<string|null>(readCachedSiteLogo);


  const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
  
  // Support clean SEO URLs and legacy hash links.
  const pathToPage: Record<string, PageId> = {
    '/': 'home',
    '/classes': 'classes',
    '/all-exams': 'exams',
    '/online-tests': 'tests',
    '/study-materials': 'materials',
    '/constitution': 'materials',
    '/current-affairs': 'affairs',
    '/results': 'results',
    '/about': 'about',
    '/contact': 'contact',
    '/support': 'contact',
    '/student-dashboard': 'studentDashboard',
    '/teacher': 'teacher',
    '/teacher-registration': 'teacherRegistration',
    '/teacher-login': 'teacherLogin',
    '/teacher-dashboard': 'teacherDashboard',
    '/admin': 'admin',
    '/admin-preview': 'adminPreview',
    ...Object.fromEntries(publicInfoPages.map(p=>['/'+p.slug,p.id])),
  };
  const pageToPath: Record<PageId, string> = {
    home: '/', classes: '/classes/', exams: '/all-exams/', tests: '/online-tests/',
    materials: '/study-materials/',
    polity: '/constitution/', affairs: '/current-affairs/',
    results: '/results/', about: '/about/', contact: '/support/', studentDashboard: '/student-dashboard/',
    teacher: '/teacher/', teacherRegistration: '/teacher-registration/', teacherLogin: '/teacher-login/', teacherDashboard: '/teacher-dashboard/',
    admin: '/admin/', adminPreview: '/admin-preview/',
    ...Object.fromEntries(publicInfoPages.map(p=>[p.id,'/'+p.slug+'/'])) as Record<InfoPageId,string>,
  };
  const readPageFromLocation = (): PageId => {
    const pathname = window.location.pathname;
    const appPath = basePath && pathname.startsWith(basePath) ? pathname.slice(basePath.length) || '/' : pathname;
    const path = appPath.replace(/\/+$/, '') || '/';
    const fromPath = pathToPage[path];
    if (fromPath) return fromPath;
    const hash = window.location.hash.replace('#', '') as PageId;
    return hash === 'polity' ? 'materials' : VALID_PAGES.includes(hash) ? hash : 'home';
  };
  const [activePage, setActivePage] = useState<PageId>(() =>
    typeof window !== 'undefined' ? readPageFromLocation() : 'home'
  );
  const isFacultyPage=['teacher','teacherRegistration','teacherLogin','teacherDashboard'].includes(activePage);
  const isLiveAdminPage=activePage==='admin';
  useEffect(() => {
    if(isLiveAdminPage)return;
    let active = true,lastStarted=0,inFlight=false,pending=false,appliedKey:string|undefined;
    const refreshPublishedSections = () => {
      if(!active)return;
      if(inFlight){pending=true;return;}
      inFlight=true;lastStarted=Date.now();
      void getPublishedWebsiteConfig().then((config) => {
        if (!active) return;
        const key=JSON.stringify(config);
        if(key!==appliedKey){appliedKey=key;setPublishedConfig(config);setSiteLogo(rememberPublishedSiteLogo(config));setHomeSections(config?.sections??{});}
        setPublishedConfigReady(true);
      }).catch((error) => console.warn('Published homepage section settings unavailable:', error)).finally(()=>{
        inFlight=false;
        if(active&&pending){pending=false;refreshPublishedSections();}
      });
    };
    refreshPublishedSections();
    // Published configuration is non-critical public content. Revalidate its
    // small version marker only when visible; avoid per-visitor Realtime sockets.
    const interval=120000;
    const refreshWhenVisible=()=>{if(!document.hidden&&Date.now()-lastStarted>=interval)refreshPublishedSections();};
    const poll=window.setInterval(refreshWhenVisible,interval);
    window.addEventListener('focus',refreshWhenVisible);
    document.addEventListener('visibilitychange',refreshWhenVisible);
    return () => {
      active=false;
      window.clearInterval(poll);
      window.removeEventListener('focus',refreshWhenVisible);
      document.removeEventListener('visibilitychange',refreshWhenVisible);
    };
  }, [isLiveAdminPage]);
  // Shareable custom-page route that works with static GitHub Pages hosting.
  // A custom page appears ONLY when included in the published configuration.
  const customSlug = new URLSearchParams(window.location.search).get('studio-page') || '';
  const publishedCustomPage = activePage === 'home' ?
    parseStudioPages((publishedConfig?.visualEditor as { customPages?: unknown } | undefined)?.customPages)
      .find(page => page.slug === customSlug && Boolean(customSlug)) : undefined;

  const aboutPanels=['overview','educator','mission','facilities','achievements','team'];
  const aboutTitles:Record<string,[string,string]>={"overview":["About KSOL","KSOL का परिचय"],"educator":["About Krishan Sir","कृष्ण सर का परिचय"],"mission":["Vision & Mission","दृष्टि एवं उद्देश्य"],"facilities":["Learning Facilities","शैक्षणिक सुविधाएँ"],"achievements":["Achievements","उपलब्धियाँ"],"team":["Academic Team","शैक्षणिक टीम"]};
  const aboutSubtitles:Record<string,[string,string]>={"overview":["Our educational initiative, values and commitment to learners.","हमारी शैक्षणिक पहल, मूल मूल्य और शिक्षार्थियों के प्रति प्रतिबद्धता।"],"educator":["Educator profile, educational qualifications, teaching experience and philosophy.","शिक्षक परिचय, शैक्षणिक योग्यताएँ, शिक्षण अनुभव एवं दर्शन।"],"mission":["Our educational vision and detailed mission objectives.","हमारी शैक्षणिक दृष्टि और विस्तृत मिशन उद्देश्य।"],"facilities":["Explore learning resources and academic services.","अध्ययन संसाधन एवं शैक्षणिक सेवाएँ देखें।"],"achievements":["",""],"team":["Meet the academic team and educator.","शैक्षणिक टीम एवं शिक्षक का परिचय।"]};
  const readAboutPanel=()=>{const value=new URLSearchParams(window.location.search).get('section');return value&&aboutPanels.includes(value)?value:'overview';};
  const [aboutPanel,setAboutPanel]=useState(readAboutPanel);
  const readPolitySection=()=>new URLSearchParams(window.location.search).get('section')==='polity'||window.location.pathname.replace(/\/$/,'').endsWith('/constitution')||window.location.hash==='#polity';
  const [showPolity,setShowPolity]=useState(readPolitySection);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  useEffect(()=>{
    const onSearchKey=(event:KeyboardEvent)=>{
      if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k'&&!document.body.classList.contains('exam-mode-active')){event.preventDefault();setIsSearchOpen(true);}
      if(event.key==='Escape')setIsSearchOpen(false);
    };
    window.addEventListener('keydown',onSearchKey);
    return()=>window.removeEventListener('keydown',onSearchKey);
  },[]);
  const [isAuthOpen, setIsAuthOpen] = useState(()=>activePage==='studentDashboard'&&(studentGoogleCallbackPending()||legacyLinkPending()));
  // Presentation-layer gate only; server-side authorization remains independent.
  const requiresStudentGoogleVerification=legacyGoogleVerificationRequired&&!!user&&!profileLoading&&!adminLoading&&!isAdmin&&profile?.user_id===user.id&&profile.approval_status==='approved'&&profile.account_status==='active'&&!profile.deleted_at&&!hasVerifiedGoogle(user);
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register'>('login');
  useEffect(()=>{
    if(!user?.id||activePage!=='studentDashboard')return;
    try{
      const raw=sessionStorage.getItem('ksol.qr-google-return');
      if(!raw)return;
      sessionStorage.removeItem('ksol.qr-google-return');
      const pending=JSON.parse(raw);
      if(typeof pending.token!=='string'||! /^[a-f0-9]{64}$/.test(pending.token)||!Number.isFinite(pending.expires)||pending.expires<=Date.now()||pending.expires>Date.now()+15*60*1000)return;
      // Supabase has established the session. The private report RPC independently
      // checks exact released artifact ownership or super-admin authorization.
      window.location.replace('/results/#report-'+pending.token);
    }catch{/* Do not interrupt ordinary authentication. */}
  },[user?.id,activePage]);
  const requestTestRegistration = (testId?: string) => {
    if (testId) {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('testId', testId);
        sessionStorage.setItem('ksol.pending-test-return', url.pathname + url.search);
      } catch { /* The in-page registration flow remains available. */ }
    }
    setAuthInitialMode('register');
    setIsAuthOpen(true);
  };
  const [testLoginOutcome, setTestLoginOutcome] = useState<{ sequence: number; outcome: 'success' | 'cancel' }>({ sequence: 0, outcome: 'cancel' });
  const readSchoolClass=()=>parseSchoolClass(new URLSearchParams(window.location.search).get('class'));
  const [schoolClass,setSchoolClass]=useState<ClassLevel|undefined>(readSchoolClass);
  // Reset the viewport after the class route commits, before the browser paints it.
  // Do not animate the outgoing long homepage's scroll against the shorter class page.
  const classJumpPending=useRef(false);
  useLayoutEffect(()=>{
    if(!classJumpPending.current||activePage!=='classes')return;
    classJumpPending.current=false;
    const root=document.documentElement;
    const previous=root.style.scrollBehavior;
    root.style.scrollBehavior='auto';
    window.scrollTo({top:0,left:0,behavior:'auto'});
    root.style.scrollBehavior=previous;
  },[activePage,schoolClass]);
  const [selectedClassForMaterials, setSelectedClassForMaterials] = useState<ClassLevel>(()=>readSchoolClass()||'9');
  const testExamTargets = LEGACY_TEST_TARGETS;
  const isDynamicExamTarget=(value:string|null|undefined):value is string=>typeof value==='string'&&/^exam:[a-z0-9][a-z0-9-]{0,62}$/.test(value);
  const readTestClassFilter = (): string | undefined => {
    const params = new URLSearchParams(window.location.search);
    const target = params.get('exam');
    const canonical = testExamTargets.find(exam => exam.toLowerCase() === target?.trim().toLowerCase());
    if (canonical) return 'Exam: '+canonical;
    if(isDynamicExamTarget(target))return 'Exam: '+target;
    const value = params.get('class');
    return value && ['6', '7', '8', '9', '10', '11', '12'].includes(value) ? value : undefined;
  };
  const [selectedClassForTests, setSelectedClassForTests] = useState<string | undefined>(readTestClassFilter);
  const publicExams=usePublicExamCatalog(!isLiveAdminPage);
  const examIds: readonly string[] = publicExams.catalog.map(e=>e.id);
  const readExamFilter = () => { const raw = new URLSearchParams(window.location.search).get('exam'); const value=raw==='tgt-social-science'?'teacher-recruitment':raw; return value && /^[a-z0-9][a-z0-9-]{0,62}$/.test(value) ? value : DEFAULT_EXAM; };
  const [selectedExam, setSelectedExam] = useState(readExamFilter);
  const readExamTab=(): 'materials'|'syllabus'=>new URLSearchParams(window.location.search).get('section')==='materials'?'materials':'syllabus';
  const [selectedExamTab,setSelectedExamTab]=useState(readExamTab);
  const affairsSections=['daily','weekly','monthly','quarterly','halfyearly','yearly','gk','one','mcq','exam','notes'];
  const readAffairsSection=()=>{const value=new URLSearchParams(window.location.search).get('section');return value&&affairsSections.includes(value)?value:'daily';};
  const [selectedAffairsSection,setSelectedAffairsSection]=useState(readAffairsSection);
  // Include query-only navigation: two shared articles can use the same daily section.
  const [affairsRoute,setAffairsRoute]=useState(()=>window.location.search);


  // Handle browser back/forward navigation for clean page URLs.
  useEffect(() => {
    const handleLocationChange = () => {
      setActivePage(readPageFromLocation());
      setAboutPanel(readAboutPanel());
      setSchoolClass(readSchoolClass());
      setSelectedClassForMaterials(readSchoolClass()||'9');
      setShowPolity(readPolitySection());
      setSelectedClassForTests(readTestClassFilter());
      setSelectedExam(readExamFilter());
      setSelectedExamTab(readExamTab());
      setSelectedAffairsSection(readAffairsSection());
      setAffairsRoute(window.location.search);
    };
    window.addEventListener('popstate', handleLocationChange);
    window.addEventListener('hashchange', handleLocationChange);
    return () => {
      window.removeEventListener('popstate', handleLocationChange);
      window.removeEventListener('hashchange', handleLocationChange);
    };
  }, []);

  const navigateTo = (pageId: string, filterClass?: string) => {
    if (activePage === 'tests' && pageId !== 'tests' && document.body.classList.contains('exam-mode-active')) {
      if (!window.confirm(language === 'en' ? 'Leave this exam? The countdown will continue. Return before the deadline to resume.' : 'परीक्षा छोड़ें? समय चलता रहेगा। निर्धारित समय के भीतर वापस आकर परीक्षा जारी रख सकते हैं।')) return;
    }
    if (filterClass && ['6', '7', '8', '9', '10', '11', '12'].includes(filterClass)) {
      setSelectedClassForMaterials(filterClass as ClassLevel);
    }

    if (pageId === 'notices') {
      setActivePage('home');
      const homePath = `${basePath}/`;
      if (window.location.pathname !== homePath) window.history.pushState(null, '', homePath);
      setTimeout(() => document.getElementById('notices')?.scrollIntoView({ behavior: 'smooth' }), 50);
      return;
    }

    if(pageId==='polity'){pageId='materials';filterClass='polity';}
    const targetPage = VALID_PAGES.includes(pageId as PageId) ? (pageId as PageId) : 'home';
    const targetFaculty=['teacher','teacherRegistration','teacherLogin','teacherDashboard'].includes(targetPage);
    if(targetFaculty&&!isFacultyPage){
      const next=targetPage==='teacherDashboard'&&filterClass&&['overview','profile','settings','id','assignments','materials','tests','review','notifications'].includes(filterClass)?'?panel='+encodeURIComponent(filterClass):'';
      window.open(basePath+pageToPath[targetPage]+next,'_blank','noopener,noreferrer');
      return;
    }
    const classJump=activePage==='home'&&targetPage==='classes'&&Boolean(parseSchoolClass(filterClass));
    if(classJump)classJumpPending.current=true;
    setActivePage(targetPage);
    const targetPath = `${basePath}${pageToPath[targetPage]}`;
    const testClass = targetPage === 'tests' && filterClass && ['6', '7', '8', '9', '10', '11', '12'].includes(filterClass) ? filterClass as ClassLevel : undefined;
    const testExam = targetPage === 'tests' && filterClass && (testExamTargets.includes(filterClass)||isDynamicExamTarget(filterClass)) ? filterClass : undefined;
    if (targetPage === 'tests') setSelectedClassForTests(testExam ? 'Exam: '+testExam : testClass);
    const studentPanel=targetPage==='studentDashboard'&&filterClass&&['overview','study','tests','results','updates','profile','settings'].includes(filterClass)?filterClass:undefined;
    const examMaterials=targetPage==='exams'&&Boolean(filterClass?.endsWith(':materials'));
    const requestedExamId=examMaterials?filterClass?.slice(0,-10):filterClass;
    const requestedExam=requestedExamId==='tgt-social-science'?'teacher-recruitment':requestedExamId;
    const examFilter = targetPage === 'exams' && requestedExam && examIds.includes(requestedExam) ? requestedExam : (examIds[0]||DEFAULT_EXAM);
    if (targetPage === 'exams') {setSelectedExam(examFilter);setSelectedExamTab(examMaterials?'materials':'syllabus');}
    const affairsFilter=targetPage==='affairs'&&filterClass&&affairsSections.includes(filterClass)?filterClass:'daily';
    if(targetPage==='affairs')setSelectedAffairsSection(affairsFilter);
    const nextAboutPanel=targetPage==='about'&&filterClass&&aboutPanels.includes(filterClass)?filterClass:'overview';
    if(targetPage==='about')setAboutPanel(nextAboutPanel);
    if(targetPage==='materials'){
      setShowPolity(filterClass==='polity');
      setSelectedClassForMaterials(parseSchoolClass(filterClass)||'9');
    }
    const requestedSchoolClass=parseSchoolClass(filterClass);
    if(targetPage==='classes')setSchoolClass(requestedSchoolClass);
    const destination = testExam ? targetPath + '?exam=' + encodeURIComponent(testExam) : testClass ? targetPath + '?class=' + encodeURIComponent(testClass) : studentPanel ? targetPath+'?panel='+encodeURIComponent(studentPanel) : targetPage==='exams' ? targetPath+'?exam='+encodeURIComponent(examFilter)+(examMaterials?'&section=materials':'') : targetPage==='affairs'?targetPath+'?section='+encodeURIComponent(affairsFilter):targetPage==='about'?targetPath+'?section='+encodeURIComponent(nextAboutPanel):targetPage==='materials'&&filterClass==='polity'?targetPath+'?section=polity':(targetPage==='classes'||targetPage==='materials')&&requestedSchoolClass?targetPath+'?class='+encodeURIComponent(requestedSchoolClass):targetPath;
    if (targetPage==='classes'||targetPage==='about'||targetPage==='materials'||targetPage==='tests'||targetPage==='studentDashboard'||targetPage==='exams'||targetPage==='affairs' ? window.location.pathname+window.location.search!==destination : window.location.pathname!==targetPath) window.history.pushState(null,'',destination);
    if(targetPage==='affairs')setAffairsRoute(window.location.search);
    if(targetPage==='studentDashboard')window.dispatchEvent(new Event('ksol:student-panel'));
    if(!classJump)window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleClassAction = (classLevel: ClassLevel, action: 'materials' | 'tests') => {
    navigateTo(action, classLevel);
  };

  // Faculty routes intentionally use only the faculty shell, never public/student chrome.
  if(isFacultyPage)return <main data-ksol-page={activePage} className="min-h-screen w-full bg-[#f7f5fc] text-slate-800"><Suspense fallback={<AffairsLoading en={language==='en'}/>}><TeacherSiteWorkspace section={activePage as 'teacher'|'teacherRegistration'|'teacherLogin'|'teacherDashboard'} onNavigate={navigateTo} siteLogo={siteLogo}/></Suspense></main>;
  return (
    <div className="min-h-screen flex flex-col bg-[#f8f5fc] text-[#29233b]">
      {/* Top Header with navigation to all pages */}
      {activePage !== 'admin' && activePage !== 'adminPreview' && <Header
        publishedHeader={publishedConfig?.header??null}
        activeSection={activePage}
        siteLogo={import.meta.env.BASE_URL+'images/ksol-round.png'}
        examCatalog={publicExams.catalog}
        onNavigate={navigateTo}
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenAuth={() => setIsAuthOpen(true)}
      />}

      {activePage !== 'admin' && activePage !== 'adminPreview' && activePage !== 'tests' && !publicInfoPages.some(p=>p.id===activePage) && <FloatingStudentLogin onClick={() => setIsAuthOpen(true)} showTeacherPreview={false} />}

      {activePage === 'home' && !publishedCustomPage && !isAuthOpen && !isSearchOpen && !requiresStudentGoogleVerification && <FloatingSocialRail en={language==='en'} />}

      {activePage === 'home' && <FloatingAdvertisement placement="home" />}
      {activePage === 'studentDashboard' && user && profile && <FloatingAdvertisement placement="dashboard" classLevel={profile?.class_level ? String(profile.class_level) : undefined} />}
      {activePage === 'materials' && <FloatingAdvertisement placement="materials" classLevel={String(selectedClassForMaterials)} />}

      {/* Main Dedicated Page Routing */}
      <main className={'flex-1 '+(activePage!=='home'&&activePage!=='admin'&&activePage!=='adminPreview'&&!publishedCustomPage?'ksol-page-theme':'')} data-ksol-page={activePage}>
        <Suspense fallback={<AffairsLoading en={language==='en'}/>}>
        {activePage === 'studentDashboard' && (user && profile ? <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8"><StudentDashboard /></div> : <div className="mx-auto max-w-3xl px-4 py-16 text-center"><h2 className="text-xl font-extrabold text-slate-900">विद्यार्थी लॉगिन आवश्यक है</h2><p className="mt-2 text-sm text-slate-600">अपना Student Account खोलने के लिए लॉगिन करें।</p><button onClick={() => setIsAuthOpen(true)} className="mt-5 rounded-xl bg-sky-900 px-5 py-3 text-sm font-bold text-white">Student Login</button></div>)}
        {publicInfoPages.some(p=>p.id===activePage) && <PublicInfoPage key={activePage} pageId={activePage as InfoPageId} />}
        {activePage === 'admin' && <AdminDashboard onBackToWebsite={() => navigateTo('home')} />}
        {activePage === 'adminPreview' && <AdminDashboard demoMode onBackToWebsite={() => navigateTo('home')} />}
        {publishedCustomPage && <article data-studio-published-page={publishedCustomPage.slug} className="ksol-page-content ksol-page-stack">
          <h1 className="text-lg font-extrabold leading-snug text-[#4c117e] sm:text-xl">{publishedCustomPage.title}</h1>
          <p className="text-sm leading-6 text-[#29233b] break-words">{publishedCustomPage.description || 'Build this page using floating components.'}</p>
          {studioTemplateSections(publishedCustomPage.template).map((section, index) => {
            const Tag = section.tag;
            return <Tag key={index} className="rounded-lg border border-[#dfd2ef] bg-white p-3 sm:p-4">
              <h2 className="text-base font-bold text-[#4c117e]">{section.title}</h2>
              <p className="mt-1 text-sm leading-6 text-[#29233b]">{section.description}</p>
            </Tag>;
          })}
        </article>}
        {/* ==================== PAGE 1: HOME ==================== */}
        {activePage === 'home' && !publishedCustomPage && (
          <div className="space-y-0">
            <h1 className="sr-only">{language==='en'?'Krishan Sir Online Learning':'कृष्ण सर ऑनलाइन लर्निंग'}</h1>
            <Hero onNavigate={navigateTo} config={publishedConfig} configReady={publishedConfigReady} />
            {homeSections.notices !== false && <div id="notices"><NoticeBoard onNavigate={navigateTo} posterConfig={publishedConfig?.hero?.sliderConfig} /></div>}
            {homePosterFor(publishedConfig?.hero?.sliderConfig,'video')&&<HomeViewerPoster poster={homePosterFor(publishedConfig?.hero?.sliderConfig,'video')!} kind="video" onNavigate={navigateTo}/>}
            {homeSections.learningHubs !== false && <HomeKnowledgeHub en={language==='en'} onOpen={section=>navigateTo('affairs',section)} newsPoster={homePosterFor(publishedConfig?.hero?.sliderConfig,'news')} />}
            {homeSections.quickAccess !== false && <QuickAccessCards onNavigate={navigateTo} />}
            {/* Competitive exam directory: one UGC NET entry on the homepage. */}
            {homeSections.pathways !== false && (
              <section className="relative isolate flex flex-col justify-center overflow-hidden border-b border-sky-200 bg-[#d9eafa] bg-cover bg-no-repeat bg-[position:center_65%] py-4 sm:py-5 lg:min-h-[clamp(390px,31vw,570px)]" style={{backgroundImage:'url("'+import.meta.env.BASE_URL+'images/competitive-career-pathways.webp")'}} aria-labelledby="home-competitive-heading">
                <div className="mx-auto w-full max-w-7xl px-3 sm:px-6 lg:px-12 xl:px-20">
                  <h2 id="home-competitive-heading" className="text-center text-xl font-extrabold tracking-tight text-[#123c67] font-display sm:text-3xl">
                    {language==='en'?<>Explore <span className="text-[#173f85]">Competitive Exams</span></>:<>प्रतियोगी <span className="text-[#173f85]">परीक्षाएँ चुनें</span></>}
                  </h2>
                  <div className="mx-auto mt-3 grid max-w-5xl grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5 lg:gap-3">
                    {publicExams.catalog.filter((exam,index,catalog)=>!exam.id.startsWith('ugc-net')||index===catalog.findIndex(item=>item.id.startsWith('ugc-net'))).map(exam=>{
                      const isNet=exam.id.startsWith('ugc-net');
                      const appearance=exam.id==='htet'?{Icon:GraduationCap,tone:'bg-blue-700',ring:'bg-blue-100',name:'HTET',detail:'PRT / TGT / PGT',detailHi:'PRT / TGT / PGT'}:
                        exam.id==='ctet'?{Icon:BookOpen,tone:'bg-teal-700',ring:'bg-teal-100',name:'CTET',detail:'Paper I & II',detailHi:'पेपर I एवं II'}:
                        isNet?{Icon:Award,tone:'bg-violet-700',ring:'bg-violet-100',name:'UGC NET',detail:'',detailHi:''}:
                        exam.id==='upsc-hpsc'?{Icon:Landmark,tone:'bg-orange-700',ring:'bg-orange-100',name:'UPSC / HPSC',detail:'General Studies',detailHi:'सामान्य अध्ययन'}:
                        exam.id==='teacher-recruitment'?{Icon:UserRound,tone:'bg-sky-700',ring:'bg-sky-100',name:language==='en'?'Teacher Recruitment':'शिक्षक भर्ती',detail:'PRT / TGT / PGT',detailHi:'PRT / TGT / PGT'}:
                        exam.id==='railways'?{Icon:TrainFront,tone:'bg-rose-700',ring:'bg-rose-100',name:language==='en'?'Railways':'रेलवे',detail:'RRB',detailHi:'RRB'}:
                        exam.id==='ssc'?{Icon:ClipboardCheck,tone:'bg-cyan-700',ring:'bg-cyan-100',name:'SSC',detail:'CGL / CHSL / MTS',detailHi:'CGL / CHSL / MTS'}:
                        exam.id==='state-pcs'?{Icon:Landmark,tone:'bg-emerald-700',ring:'bg-emerald-100',name:language==='en'?'State PCS':'राज्य PCS',detail:language==='en'?'State services':'राज्य सेवाएँ',detailHi:'राज्य सेवाएँ'}:
                        exam.id==='banking'?{Icon:Wallet,tone:'bg-fuchsia-700',ring:'bg-fuchsia-100',name:language==='en'?'Banking':'बैंकिंग',detail:'IBPS / SBI',detailHi:'IBPS / SBI'}:
                        exam.id==='haryana-cet'?{Icon:FileText,tone:'bg-amber-700',ring:'bg-amber-100',name:language==='en'?'Haryana CET':'हरियाणा CET',detail:'Group C / D',detailHi:'Group C / D'}:
                        {Icon:BookOpen,tone:'bg-indigo-700',ring:'bg-indigo-100',name:language==='en'?exam.title:exam.hi,detail:'',detailHi:''};
                      const Icon=appearance.Icon;
                      const detail=language==='en'?appearance.detail:appearance.detailHi;
                      return <a key={exam.id} href={basePath+pageToPath.exams+'?exam='+encodeURIComponent(exam.id)} onClick={event=>{if(event.button===0&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey){event.preventDefault();navigateTo('exams',exam.id);}}} className="group flex min-w-0 flex-col items-center rounded-xl border border-white/60 bg-white/[.16] px-2 py-2.5 text-center shadow-[inset_0_1px_1px_rgba(255,255,255,.45)] backdrop-blur-[2px] transition-colors hover:bg-white/[.25] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:px-3">
                        <span className={'grid h-12 w-12 place-items-center rounded-full ring-1 ring-white/90 sm:h-14 sm:w-14 '+appearance.ring}>
                          <span className={'grid h-10 w-10 place-items-center rounded-full text-white shadow-sm ring-1 ring-white/80 sm:h-12 sm:w-12 '+appearance.tone}><Icon className="h-6 w-6" aria-hidden="true"/></span>
                        </span>
                        <span className="mt-1.5 flex min-h-[2.5rem] items-center justify-center break-words text-xs font-extrabold leading-4 text-[#08274e] sm:text-sm sm:leading-5">{appearance.name}</span>
                        <span className="min-h-4 text-[10px] font-medium leading-4 text-[#12304e] sm:text-[11px]">{detail.replace(/ \/ /g,' • ')}</span>
                        <span className={'mt-2 inline-flex min-h-7 w-full max-w-[130px] items-center justify-center gap-1 rounded-full px-2 text-[11px] font-bold text-white shadow-sm group-hover:brightness-110 sm:text-xs '+appearance.tone}>{language==='en'?'Explore':'देखें'}<ArrowRight className="h-3.5 w-3.5" aria-hidden="true"/></span>
                      </a>;
                    })}
                  </div>
                </div>
              </section>
            )}

            {/* Home Showcase: Classes 6 to 12 Quick Jump */}
            {homeSections.classes !== false && (
              <section aria-labelledby="home-classes-heading" className="relative isolate overflow-hidden border-b border-sky-100 py-7 sm:py-10" style={{background:'radial-gradient(ellipse at 50% 40%,#ffffff 0%,#f3f8ff 56%,#dcecff 100%)'}}>
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
                  <GraduationCap className="absolute left-[3%] top-3 h-14 w-14 -rotate-12 text-sky-800/15 sm:h-20 sm:w-20"/>
                  <Atom className="absolute left-[65%] top-4 h-12 w-12 text-indigo-700/15 sm:h-16 sm:w-16"/>
                  <BookOpen className="absolute right-[4%] top-2 h-16 w-16 rotate-12 text-sky-800/15 sm:h-24 sm:w-24"/>
                  <svg className="absolute bottom-0 h-20 w-full sm:h-28" viewBox="0 0 1440 120" preserveAspectRatio="none"><path d="M0 86 Q180 8 380 78 T780 73 T1120 62 T1440 80 V120 H0Z" fill="#d3e6fc" opacity=".7"/><path d="M0 108 Q270 49 460 103 T900 94 T1440 96 V120 H0Z" fill="#bfd8f6" opacity=".5"/></svg>
                </div>
                <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                  <div className="mb-6 flex flex-col justify-between gap-3 md:flex-row md:items-end sm:mb-8">
                    <div>
                      <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-sky-100/90 px-3 py-1 text-xs font-bold text-sky-900"><BookOpen className="h-4 w-4" aria-hidden="true"/>{language==='en'?'Class-wise Portal':'कक्षावार अध्ययन पोर्टल'}</div>
                      <h2 id="home-classes-heading" className="font-display text-2xl font-extrabold tracking-tight text-[#102b5b] sm:text-3xl">{language==='en'?'Explore by Class (6 to 12)':'अपनी कक्षा चुनें (6 से 12)'}</h2>
                      <p className="mt-1 text-sm text-slate-600">{language==='en'?'Jump directly into your syllabus, chapter notes, and online tests.':'सीधे अपने पाठ्यक्रम, अध्यायवार नोट्स और ऑनलाइन टेस्ट तक पहुंचें।'}</p>
                    </div>
                    <button type="button" onClick={()=>navigateTo('classes')} className="inline-flex min-h-10 shrink-0 items-center gap-2 self-start rounded-full bg-gradient-to-r from-[#075678] to-[#0082a6] px-4 py-2 text-xs font-bold text-white shadow-md hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-800 md:self-auto"><span>{language==='en'?'View Full Curriculum Page':'पूरा पाठ्यक्रम पृष्ठ देखें'}</span><ArrowRight className="h-4 w-4" aria-hidden="true"/></button>
                  </div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-6 pb-4 sm:grid-cols-4 lg:grid-cols-7 lg:gap-x-3">
                    {([
                      {lvl:'6',dark:'#034267',light:'#168fc6',accent:'#f8d16b',Icon:Lightbulb},
                      {lvl:'7',dark:'#164d2a',light:'#469947',accent:'#b7df69',Icon:Globe},
                      {lvl:'8',dark:'#492171',light:'#9251c9',accent:'#dfb5ff',Icon:FlaskConical},
                      {lvl:'9',dark:'#a33a09',light:'#f78728',accent:'#ffe09a',Icon:DraftingCompass},
                      {lvl:'10',dark:'#00445c',light:'#1696a9',accent:'#9ce5e0',Icon:Dna},
                      {lvl:'11',dark:'#751b46',light:'#c74880',accent:'#ffb4cf',Icon:Atom},
                      {lvl:'12',dark:'#25215f',light:'#5b58aa',accent:'#c6baff',Icon:Telescope},
                    ] as const).map(({lvl,dark,light,accent,Icon})=>(
                      <div key={lvl} className="group relative min-w-0 pt-1 pb-3" style={{filter:'drop-shadow(0 8px 7px rgba(25,54,90,.18))',perspective:'900px'}}>
                        <a href={basePath+pageToPath.classes+'?class='+encodeURIComponent(lvl)} aria-label={(language==='en'?'Open Class ':'कक्षा खोलें ')+lvl} className="absolute inset-0 z-20 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-800" onClick={event=>{
                          if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
                          event.preventDefault();
                          const cover=event.currentTarget.parentElement?.querySelector<HTMLElement>('[data-class-book-cover]');
                          if(!cover||window.matchMedia('(prefers-reduced-motion: reduce)').matches||typeof cover.animate!=='function'){navigateTo('classes',lvl);return;}
                          if(cover.dataset.opening==='true')return;
                          cover.dataset.opening='true';
                          const book=event.currentTarget.parentElement;
                          cover.style.transformOrigin='left center';
                          if(book)book.style.zIndex='40';
                          const controls=book?.querySelector<HTMLElement>('[data-class-book-actions]');
                          if(controls)controls.style.visibility='hidden';
                          const angle=-180;
                          const animation=cover.animate([{transform:'rotateY(0deg)'},{transform:'rotateY('+angle+'deg)'}],{duration:460,easing:'cubic-bezier(0.22,0.61,0.36,1)',fill:'forwards'});
                          void animation.finished.then(()=>{if(cover.isConnected)navigateTo('classes',lvl);}).catch(()=>{delete cover.dataset.opening;if(book)book.style.zIndex='';if(controls)controls.style.visibility='';});
                        }} />
                        <div aria-hidden="true" className="absolute inset-x-0 bottom-2 h-8 rounded-[8px]" style={{background:dark}}/>
                        <div aria-hidden="true" className="absolute bottom-[11px] left-3 right-1.5 h-[15px] rounded-l-md rounded-r-sm border-y border-[#dbbd8d]" style={{background:'repeating-linear-gradient(0deg,#f4e1bd 0px,#f4e1bd 2px,#d9bc89 3px,#fff1d3 4px)'}}/>
                        <div aria-hidden="true" className="absolute bottom-0 left-[24%] z-10 h-6 w-4" style={{background:accent,clipPath:'polygon(0 0,100% 0,100% 100%,50% 70%,0 100%)'}}/>
                        <div aria-hidden="true" className="pointer-events-none absolute inset-x-1 top-1 bottom-6 rounded-md border border-[#c9b58e] bg-[#fff8e8]" style={{boxShadow:'inset 3px 0 8px #d7c3a0',backgroundImage:'repeating-linear-gradient(0deg,transparent 0px,transparent 13px,rgba(130,100,55,.16) 14px,transparent 15px)'}}/>
                        <div data-class-book-cover className="relative z-[1] origin-left mb-3" style={{transformStyle:'preserve-3d'}}>
                        <div className="relative flex min-h-[210px] flex-col items-center overflow-hidden rounded-l-[10px] rounded-r-md border border-white/20 px-2 pb-4 pl-4 pt-4 text-center sm:min-h-[235px] lg:min-h-[225px]" style={{background:'linear-gradient(140deg,'+light+' 0%,'+dark+' 100%)',boxShadow:'inset 2px 2px 5px rgba(255,255,255,.22), inset -3px -3px 8px rgba(0,0,0,.2)',backfaceVisibility:'hidden'}}>
                          <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-3 rounded-l-[10px]" style={{background:'linear-gradient(90deg,'+dark+',rgba(255,255,255,.18),'+dark+')',boxShadow:'2px 0 3px rgba(0,0,0,.2)'}}/>
                          <div aria-hidden="true" className="pointer-events-none absolute left-0 top-5 h-2.5 w-3 border-y-2" style={{borderColor:accent}}/>
                          <div aria-hidden="true" className="pointer-events-none absolute bottom-5 left-0 h-2.5 w-3 border-y-2" style={{borderColor:accent}}/>
                          <div aria-hidden="true" className="pointer-events-none absolute inset-y-2 left-4 right-2 rounded-sm border border-white/25"/>
                          <div className="relative flex items-center justify-center gap-1 text-white"><span aria-hidden="true" className="text-xl" style={{color:accent}}>❧</span><span aria-hidden="true" className="text-3xl font-black leading-none sm:text-4xl">{lvl}</span><span aria-hidden="true" className="rotate-180 text-xl" style={{color:accent}}>❧</span></div>
                          <h3 className="relative mt-2 rounded-full bg-[#fff0d1] px-3 py-1 text-sm font-extrabold shadow-sm sm:text-base" style={{color:dark}}>{language==='en'?'Class '+lvl:'कक्षा '+lvl}</h3>
                          <div aria-hidden="true" className="relative my-3 grid h-[64px] w-full place-items-center sm:h-[78px]">
                            <div className="absolute h-16 w-16 rounded-full bg-white/10 sm:h-20 sm:w-20"/>
                            <Icon className="relative h-12 w-12 drop-shadow-md sm:h-14 sm:w-14" strokeWidth={1.7} style={{color:accent}}/>
                            <Sparkles className="absolute right-[12%] top-0 h-4 w-4 text-white/80"/>
                          </div>
                          <div aria-hidden="true" className="mt-auto min-h-8 w-full"/>
                        </div>
                        <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-md border border-[#c9b58e] bg-[#fff8e8]" style={{transform:'rotateY(180deg)',backfaceVisibility:'hidden',boxShadow:'inset -4px 0 10px #d7c3a0',backgroundImage:'repeating-linear-gradient(0deg,transparent 0px,transparent 13px,rgba(130,100,55,.16) 14px,transparent 15px)'}}/>
                        </div>
                        <div data-class-book-actions className="absolute inset-x-2 bottom-[40px] left-4 z-30 flex flex-wrap justify-center gap-1">
                            <button type="button" onClick={()=>handleClassAction(lvl,'materials')} aria-label={(language==='en'?'Notes for Class ':'कक्षा के नोट्स ')+lvl} className="inline-flex min-h-8 flex-1 items-center justify-center gap-0.5 rounded-full bg-[#f2f8ff] px-1.5 py-1 text-[10px] font-bold text-sky-950 shadow-sm hover:bg-sky-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"><FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true"/>{language==='en'?'Notes':'नोट्स'}</button>
                            <button type="button" onClick={()=>handleClassAction(lvl,'tests')} aria-label={(language==='en'?'Tests for Class ':'कक्षा के टेस्ट ')+lvl} className="inline-flex min-h-8 flex-1 items-center justify-center gap-0.5 rounded-full bg-[#fff0d1] px-1.5 py-1 text-[10px] font-bold text-amber-950 shadow-sm hover:bg-amber-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"><ClipboardCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true"/>{language==='en'?'Tests':'टेस्ट'}</button>
                          </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            )}



            {/* Original Welcome and teacher profile, independent of poster carousel */}
            {homeSections.teacher !== false ? (
              <OriginalWelcomeFrame onNavigate={navigateTo} config={publishedConfig} secondaryHeading />
            ) : null}

                        
          </div>
        )}

        {/* ==================== PAGE 2: CLASSES (कक्षा 6 से 12) ==================== */}
        {activePage === 'classes' && (
          <div>
            <PageHeaderBanner
              titleEn={schoolClass?'Class '+schoolClass+' – Learning Hub':'Classes 6 to 12 Curriculum & Learning Hub'}
              titleHi={schoolClass?'कक्षा '+schoolClass+' – अध्ययन केंद्र':'कक्षा 6 से 12 – पाठ्यक्रम एवं अध्ययन केंद्र'}
              subtitleEn={schoolClass?'Browse study materials and online tests for Class '+schoolClass+'.':'Choose your class to explore learning resources and online tests.'}
              subtitleHi={schoolClass?'कक्षा '+schoolClass+' की अध्ययन सामग्री एवं ऑनलाइन टेस्ट देखें।':'अध्ययन संसाधन और ऑनलाइन टेस्ट देखने के लिए अपनी कक्षा चुनें।'}
              badgeEn="Curriculum Architecture"
              badgeHi="कक्षावार पाठ्यक्रम"
              icon={BookOpen}
              onBackHome={() => navigateTo('home')}
            />
            {schoolClass?<ClassLearningPage key={schoolClass} level={schoolClass} onNavigate={navigateTo}/>:<ClassSelector onSelectClassAction={handleClassAction} onOpenClass={level=>navigateTo('classes',level)}/>}
          </div>
        )}

        {/* ==================== PAGE 3: ONLINE TESTS (ऑनलाइन टेस्ट) ==================== */}
        {activePage === 'exams' && <>{String(selectedExam).toLowerCase()==='htet'&&<HtetMissionCard en={language==='en'} posterImage={publishedConfig?.hero?.htetMissionPoster} configReady={publishedConfigReady} showTests />}<CompetitiveExamPage key={selectedExam+':'+selectedExamTab} initialTab={selectedExamTab} examId={selectedExam} language={language} onNavigate={navigateTo} catalog={publicExams.catalog} loading={publicExams.loading} error={publicExams.error} /></>}

        {activePage === 'tests' && (
          <div>
            <PageHeaderBanner titleEn="Online Tests" titleHi="ऑनलाइन टेस्ट" subtitleEn="" subtitleHi="" badgeEn="" badgeHi="" icon={ClipboardCheck} onBackHome={()=>navigateTo('home')}/>
            <OnlineTestEngine initialClassFilter={selectedClassForTests} initialTestId={new URLSearchParams(window.location.search).get('testId') || undefined} onRequestLogin={requestTestRegistration} loginOutcome={testLoginOutcome} />
          </div>
        )}

        {/* ==================== PAGE 4: STUDY MATERIALS (अध्ययन सामग्री) ==================== */}
        {activePage === 'materials' && (
          <div>
            <PageHeaderBanner
              titleEn="Study Materials & Notes"
              titleHi="अध्ययन सामग्री एवं नोट्स"
              subtitleEn="Curated NCERT revision notes, summary points, key terms, and printable PDF documents prepared by Krishan Sir."
              subtitleHi="कृष्ण सर द्वारा तैयार संक्षिप्त रिवीजन नोट्स, महत्वपूर्ण बिंदु, शब्दावली और अध्ययन सामग्री।"
              badgeEn="NCERT & HBSE Syllabus"
              badgeHi="एनसीईआरटी व एचबीएसई नोट्स"
              icon={FileText}
              onBackHome={() => navigateTo('home')}
            />
            <StudyMaterialsView key={selectedClassForMaterials} initialClass={selectedClassForMaterials} />
            <section className="mx-auto max-w-7xl px-3 py-4 sm:px-6">
              <details open={showPolity} className="rounded-xl border border-sky-200 bg-white">
                <summary className="cursor-pointer px-4 py-3 text-sm font-bold text-sky-900">{language==='en'?'Social Science & Political Science: Constitution Resources':'सामाजिक विज्ञान एवं राजनीति विज्ञान: संविधान अध्ययन सामग्री'}</summary>
                <ConstitutionCorner onStartQuiz={() => navigateTo('tests')} />
              </details>
            </section>
          </div>
        )}

        {/* ==================== CURRENT AFFAIRS PAGE ==================== */}
        {activePage === 'affairs' && (
          <div>
            <PageHeaderBanner titleEn="Current Affairs & GK Hub" titleHi="करेंट अफेयर्स एवं जीके हब" subtitleEn="" subtitleHi="" badgeEn="" badgeHi="" icon={BookOpen} onBackHome={()=>navigateTo('home')}/>
            <Suspense fallback={<AffairsLoading en={language==='en'}/>}><CurrentAffairsView key={selectedAffairsSection+affairsRoute} section={selectedAffairsSection} siteLogo={siteLogo} publishedHeader={publishedConfig?.header??null} onSectionChange={section=>navigateTo('affairs',section)} /></Suspense>
          </div>
        )}

        {/* ==================== RESULTS PAGE ==================== */}
        {activePage === 'results' && (
          <div>
            <PageHeaderBanner
              titleEn="My Test Results"
              titleHi="मेरे टेस्ट परिणाम"
              subtitleEn="Access verified student assessment results when authorized result data is available."
              subtitleHi="अधिकृत परिणाम डेटा उपलब्ध होने पर विद्यार्थियों के सत्यापित परीक्षा परिणाम देखें।"
              badgeEn="Results & Assessment"
              badgeHi="परिणाम एवं मूल्यांकन"
              icon={Award}
              onBackHome={() => navigateTo('home')}
            />
            <ResultsPortal />
          </div>
        )}

        {/* Independent About and Support hubs. */}
        {activePage === 'about' && (
          <div>
            <PageHeaderBanner titleEn={(aboutTitles[aboutPanel]||aboutTitles.overview)[0]} titleHi={(aboutTitles[aboutPanel]||aboutTitles.overview)[1]} subtitleEn={(aboutSubtitles[aboutPanel]||aboutSubtitles.overview)[0]} subtitleHi={(aboutSubtitles[aboutPanel]||aboutSubtitles.overview)[1]} badgeEn="Krishan Sir Online Learning" badgeHi="कृष्ण सर ऑनलाइन लर्निंग" icon={GraduationCap} onBackHome={() => navigateTo('home')} />
            <nav aria-label={language==='en'?'About sections':'परिचय अनुभाग'} className="mx-auto grid max-w-7xl grid-cols-2 gap-2 px-3 pt-3 sm:grid-cols-3 sm:px-6 lg:grid-cols-6">
              {[{id:'overview',en:'About KSOL',hi:'KSOL परिचय'},{id:'educator',en:'Educator',hi:'शिक्षक परिचय'},{id:'mission',en:'Vision & Mission',hi:'दृष्टि एवं उद्देश्य'},{id:'facilities',en:'Facilities',hi:'सुविधाएँ'},{id:'achievements',en:'Achievements',hi:'उपलब्धियाँ'},{id:'team',en:'Academic Team',hi:'शैक्षणिक टीम'}].map(item=><button key={item.id} type="button" aria-current={aboutPanel===item.id?'page':undefined} onClick={()=>navigateTo('about',item.id)} className={'min-h-10 rounded-lg border px-2 py-2 text-xs font-semibold '+(aboutPanel===item.id?'border-sky-900 bg-sky-900 text-white':'border-slate-200 bg-white text-sky-900 hover:bg-sky-50')}>{language==='en'?item.en:item.hi}</button>)}
            </nav>
            {aboutPanel==='overview'&&<article lang={language==='en'?'en':'hi'} className="mx-auto max-w-7xl space-y-4 px-3 py-4 sm:px-6" aria-labelledby="ksol-overview-heading">
              <KSOLIntroduction lang={language}/>
              <KSOLValuesAndCommitment lang={language}/>
              <section className="rounded-xl bg-gradient-to-r from-[#36075f] to-[#4c117e] p-5 text-center text-white sm:p-7">
                <h2 className="text-xl font-extrabold text-white">{language==='en'?'One Platform • Equal Opportunities • Unlimited Learning':'एक मंच • समान अवसर • असीमित अध्ययन'}</h2>
                <p className="mt-2 font-bold text-[#ffcf9d]">{language==='en'?'Education for Everyone — Anytime, Anywhere.':'सभी के लिए शिक्षा — कभी भी, कहीं भी।'}</p>
                <div className="mt-4 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm"><a href="https://www.krishansir.online" className="text-white underline">www.krishansir.online</a><a href="mailto:krishansir.online@gmail.com" className="break-all text-white underline">krishansir.online@gmail.com</a></div>
                <p className="mt-3 font-bold text-[#ffcf9d]">{language==='en'?'Learn Today. Lead Tomorrow.':'आज सीखें। कल नेतृत्व करें।'}</p><p className="mt-4 text-sm font-semibold text-white">{language==='en'?'KSOL – Empowering Minds, Transforming Lives, Building Futures':'KSOL – ज्ञान से सशक्तिकरण, जीवन में परिवर्तन, भविष्य का निर्माण'}</p>
              </section>
            </article>}
            {aboutPanel==='mission'&&<article className="mx-auto max-w-7xl px-3 py-4 sm:px-6" lang={language}><KSOLVisionMission lang={language}/></article>}
            {(aboutPanel==='facilities'||aboutPanel==='team')&&<section className="mx-auto max-w-7xl space-y-4 px-3 py-4 sm:px-6">
              {aboutPanel==='facilities'&&<section className="rounded-xl border border-[#dfd2ef] bg-white p-5 sm:p-6">
                <h2 className="text-xl font-extrabold text-[#4c117e]">{language==='en'?'Our Learning Facilities':'हमारी शैक्षणिक सुविधाएँ'}</h2>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {[
                    {id:'classes',en:'School Education',hi:'विद्यालयी शिक्षा',desc:'Class-wise learning resources for Classes 6–12.',descHi:'कक्षा 6 से 12 तक कक्षावार अध्ययन संसाधन।'},
                    {id:'exams',en:'Competitive Examinations',hi:'प्रतियोगी परीक्षाएँ',desc:'Preparation resources for HTET, CTET, UGC NET, UPSC, State PCS, SSC, Banking, Railways, Haryana CET and Teacher Recruitment examinations.',descHi:'HTET, CTET, UGC NET, UPSC, राज्य PCS, SSC, बैंकिंग, रेलवे, हरियाणा CET तथा शिक्षक भर्ती परीक्षाओं की तैयारी के संसाधन।'},
                    {id:'materials',en:'Digital Study Materials',hi:'डिजिटल अध्ययन सामग्री',desc:'PPTs, PDFs, notes and NCERT textbooks.',descHi:'PPT, PDF, नोट्स और NCERT पाठ्यपुस्तकें।'},
                    {id:'tests',en:'Online Assessments',hi:'ऑनलाइन मूल्यांकन',desc:'MCQs, practice tests and mock examinations.',descHi:'बहुविकल्पीय प्रश्न, अभ्यास टेस्ट और मॉक परीक्षाएँ।'},
                    {id:'affairs',en:'Current Affairs & General Awareness',hi:'करेंट अफेयर्स एवं सामान्य जागरूकता',desc:'Daily updates, general knowledge and revision resources.',descHi:'दैनिक अपडेट, सामान्य ज्ञान एवं पुनरावृत्ति संसाधन।'},
                    {id:'studentDashboard',en:'Student Dashboard',hi:'विद्यार्थी डैशबोर्ड',desc:'Personalised learning, examination results and performance tracking.',descHi:'व्यक्तिगत अध्ययन, परीक्षा परिणाम और प्रदर्शन की जानकारी।'},
                    {id:'teacher',en:'Teacher Portal',hi:'शिक्षक पोर्टल',desc:'Digital academic participation and teaching support.',descHi:'डिजिटल शैक्षणिक सहभागिता और शिक्षण सहायता।'},
                    {id:'',en:'Bilingual Learning',hi:'द्विभाषी अध्ययन',desc:'Hindi and English educational resources.',descHi:'हिंदी और अंग्रेजी में शैक्षणिक संसाधन।'}
                  ].map(item=><div key={item.en} className="rounded-lg border border-[#dfd2ef] bg-[#faf7ff] p-4"><h3 className="font-bold text-[#4c117e]">{language==='en'?item.en:item.hi}</h3><p className="mt-1 text-sm leading-6 text-[#29233b]">{language==='en'?item.desc:item.descHi}</p>{item.id&&<button type="button" onClick={()=>navigateTo(item.id)} className="mt-2 text-xs font-bold text-[#a93a05] underline-offset-4 hover:underline">{language==='en'?'Explore →':'देखें →'}</button>}</div>)}
                </div>
                <p className="mt-4 text-xs leading-5 text-slate-600">{language==='en'?'Resources and features are expanded progressively; availability may vary by subject, examination and account eligibility.':'संसाधनों और सुविधाओं का विस्तार चरणबद्ध रूप से किया जाता है; उपलब्धता विषय, परीक्षा एवं खाते की पात्रता के अनुसार अलग हो सकती है।'}</p>
              </section>}
              {aboutPanel==='team'&&<div className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="text-lg font-bold text-sky-900">{language==='en'?'Academic Team':'शैक्षणिक टीम'}</h2><p className="mt-2 text-sm text-slate-700">{(language==='en'?publishedConfig?.header?.aboutTeamEn:publishedConfig?.header?.aboutTeamHi)||TEACHER_INFO.name+' · '+TEACHER_INFO.designation}</p><button type="button" onClick={()=>navigateTo('about','educator')} className="mt-3 rounded-lg bg-sky-900 px-3 py-2 text-xs font-bold text-white">{language==='en'?'View educator profile':'शिक्षक परिचय देखें'}</button></div>}
            </section>}
            {aboutPanel==='educator'&&<AboutTeacher />}
          </div>
        )}
        {activePage === 'contact' && (
          <div>
            <PageHeaderBanner titleEn="Support Centre" titleHi="सहायता केंद्र" subtitleEn={publishedConfig?.header?.supportIntroEn||"Contact us for academic questions, account help, exam issues and feedback."} subtitleHi={publishedConfig?.header?.supportIntroHi||"शैक्षणिक प्रश्न, खाता सहायता, परीक्षा समस्या एवं सुझाव के लिए संपर्क करें।"} badgeEn="Student & Teacher Support" badgeHi="विद्यार्थी एवं शिक्षक सहायता" icon={HelpCircle} onBackHome={()=>navigateTo('home')} />
            <nav aria-label={language==='en'?'Support services':'सहायता सेवाएँ'} className="mx-auto grid max-w-7xl grid-cols-2 gap-2 px-3 py-3 sm:grid-cols-3 sm:px-6">
              {[{id:'help',en:'Technical Help & FAQ',hi:'तकनीकी सहायता व प्रश्नोत्तर'},{id:'examPolicy',en:'Exam & Result Support',hi:'परीक्षा एवं परिणाम सहायता'},{id:'feedback',en:'Feedback & Suggestions',hi:'सुझाव एवं प्रतिक्रिया'},{id:'grievance',en:'Complaint / Grievance',hi:'शिकायत निवारण'},{id:'accessibility',en:'Accessibility Support',hi:'सुगम्यता सहायता'}].map(item=><button key={item.id} type="button" onClick={()=>navigateTo(item.id)} className="min-h-10 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-sky-900 hover:bg-sky-100 sm:text-sm">{language==='en'?item.en:item.hi}</button>)}
            </nav>
            <ContactSection publishedHeader={publishedConfig?.header??null} />
          </div>
        )}

        {/* Explore Other Pages Bottom Ribbon (shown on all dedicated subpages) */}
        {activePage !== 'home' && activePage !== 'admin' && activePage !== 'adminPreview' && (
          <div className="py-8 bg-[#f1e9fb] border-t border-[#dfd2ef]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                <span className="text-xs font-semibold text-slate-600">
                  {language === 'en' ? 'Quick Switch to Other Portal Pages:' : 'अन्य पृष्ठों पर त्वरित जाएं:'}
                </span>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    onClick={() => navigateTo('home')}
                    className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-200 text-slate-800 text-xs font-semibold border border-slate-200 transition-colors"
                  >
                    {t('nav.home')}
                  </button>
                  <button
                    onClick={() => navigateTo('exams')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      activePage === 'exams' ? 'bg-[#c44708] text-white border-[#c44708]' : 'bg-[#4c117e] hover:bg-[#602496] text-white border-[#4c117e]'
                    }`}
                  >
                    {language === 'en' ? 'Competitive Exams' : 'प्रतियोगी परीक्षाएँ'}
                  </button>
                  <button
                    onClick={() => navigateTo('classes')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      activePage === 'classes' ? 'bg-sky-900 text-white border-sky-900' : 'bg-white hover:bg-slate-200 text-slate-800 border-slate-200'
                    }`}
                  >
                    {t('nav.classes')}
                  </button>
                  <button
                    onClick={() => navigateTo('tests')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      activePage === 'tests' ? 'bg-sky-900 text-white border-sky-900' : 'bg-white hover:bg-slate-200 text-slate-800 border-slate-200'
                    }`}
                  >
                    {t('nav.tests')}
                  </button>
                  <button
                    onClick={() => navigateTo('materials')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      activePage === 'materials' ? 'bg-sky-900 text-white border-sky-900' : 'bg-white hover:bg-slate-200 text-slate-800 border-slate-200'
                    }`}
                  >
                    {t('nav.materials')}
                  </button>
                  <button
                    onClick={() => navigateTo('affairs')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${activePage === 'affairs' ? 'bg-sky-900 text-white border-sky-900' : 'bg-white hover:bg-slate-200 text-slate-800 border-slate-200'}`}
                  >
                    {language === 'en' ? 'Current Affairs' : 'करेंट अफेयर्स'}
                  </button>

                  <button
                    onClick={() => navigateTo('about')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${activePage === 'about' ? 'bg-sky-900 text-white border-sky-900' : 'bg-white hover:bg-slate-200 text-slate-800 border-slate-200'}`}
                  >
                    {language === 'en' ? 'About' : 'परिचय'}
                  </button>
                  <button onClick={()=>navigateTo('contact')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${activePage==='contact'?'bg-sky-900 text-white border-sky-900':'bg-white hover:bg-slate-200 text-slate-800 border-slate-200'}`}>{language==='en'?'Support':'सहायता'}</button>
                </div>
              </div>
            </div>
          </div>
        )}
        </Suspense>
        <PublishedStudioRuntime config={publishedConfig}
          pageId={publishedCustomPage ? publishedCustomPage.id : activePage} />
      </main>


      {activePage === 'home' && !publishedCustomPage && homeSections.appStore !== false && <KSOLAppStore en={language==='en'} logo={siteLogo} />}
      {/* Footer */}
      {activePage !== 'admin' && activePage !== 'adminPreview' && <Footer onNavigate={navigateTo} publishedHeader={publishedConfig?.header??null} />}

      {/* Global Search Modal */}
      {isSearchOpen && <Suspense fallback={<div role="status" className="sr-only">{language==='en'?'Opening search…':'खोज खुल रही है…'}</div>}><SearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onNavigate={navigateTo}
      /></Suspense>}
      <AuthModal isOpen={isAuthOpen||requiresStudentGoogleVerification} initialMode={authInitialMode} onClose={(outcome = 'cancel') => { if(requiresStudentGoogleVerification&&outcome==='cancel')return;setIsAuthOpen(false);setAuthInitialMode('login'); setTestLoginOutcome(previous => ({ sequence: previous.sequence + 1, outcome })); try { const report = sessionStorage.getItem('ksol.pending-private-report'); sessionStorage.removeItem('ksol.pending-private-report'); if(outcome==='success'&&report){const saved=JSON.parse(report);if(typeof saved.token==='string'&&/^[a-f0-9]{64}$/.test(saved.token)&&Number.isFinite(saved.expires)&&saved.expires>Date.now()&&saved.expires<=Date.now()+15*60*1000){window.location.replace('/results/#report-'+saved.token);return;}} }catch{/* Preserve ordinary sign-in. */} try { const pending = sessionStorage.getItem('ksol.pending-test-return'); sessionStorage.removeItem('ksol.pending-test-return'); if (outcome==='success' && activePage==='studentDashboard' && pending) { const target = new URL(pending, window.location.origin); if (target.origin===window.location.origin && /\/online-tests\/?$/.test(target.pathname) && target.searchParams.get('testId')) window.location.replace(target.pathname + target.search); } } catch { /* Do not interrupt a successful sign-in. */ } }} />
    </div>
  );
};

export default function App() {
  return (
    <LanguageProvider>
      <MainApp />
    </LanguageProvider>
  );
}