import { resolvePublicContact } from '../data/publicContact';
import { getPublishedWebsiteConfig, resolveSiteLogo } from '../services/siteConfigService';
import automationStatus from '../data/currentAffairsStatus.json';
import React, { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { DAILY_AFFAIRS, type DailyAffair } from '../data/dailyCurrentAffairs';
import { AUTOMATIC_AFFAIRS } from '../data/automaticAffairsArchive';
import { GK_ENTRIES, type GKEntry } from '../data/generalAwareness';
import { AUTOMATIC_QUESTIONS, officialReleaseLink, type AutomaticQuestion } from '../data/automaticAwareness';
import { OBSERVANCE_GK } from '../data/observanceGK';
import { capsuleStart, selectCapsule, linkedGK, examTags, type CapsuleEdition } from '../data/refinedCurrentAffairs';
import { Calendar, Globe, Search, ExternalLink, Bookmark, CheckCircle2, Share2, RefreshCw, SlidersHorizontal, Languages, Landmark, GraduationCap, TrendingUp, Leaf, Trophy, Palette, Award, MapPin, FileText, Users, Newspaper, LayoutGrid, List, BookOpen, X } from 'lucide-react';

const formatAutomationTime=(value:string|null,locale:string='en-IN')=>value?new Intl.DateTimeFormat(locale,{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'}).format(new Date(value)):'—';
const categories = [
  ['all','All Updates','सभी'],
  ['National','National','राष्ट्रीय'],
  ['Haryana State','Haryana','हरियाणा'],
  ['International','International','अंतरराष्ट्रीय'],
  ['Constitution & Polity','Polity','राजव्यवस्था'],
  ['Education & Science','Education & Science','शिक्षा एवं विज्ञान'],
  ['Economy','Economy','अर्थव्यवस्था'],
  ['Environment','Environment','पर्यावरण'],
  ['Sports','Sports','खेल'],
  ['Culture','Culture','संस्कृति'],
  ['Important Days','Important Days','महत्वपूर्ण दिवस'],
  ['Awards & Honours','Awards & Honours','पुरस्कार एवं सम्मान'],
  ['Appointments & Obituaries','Appointments & Obituaries','नियुक्तियाँ एवं निधन'],
  ['Government Schemes','Government Schemes','सरकारी योजनाएँ'],
  ['Reports & Indices','Reports & Indices','रिपोर्ट एवं सूचकांक'],
];
const topicVisuals = {
  'National': [Landmark,'bg-blue-50 text-blue-800'],
  'Haryana State': [MapPin,'bg-orange-50 text-orange-800'],
  'International': [Globe,'bg-indigo-50 text-indigo-800'],
  'Constitution & Polity': [Landmark,'bg-sky-50 text-sky-900'],
  'Education & Science': [GraduationCap,'bg-violet-50 text-violet-800'],
  'Economy': [TrendingUp,'bg-emerald-50 text-emerald-800'],
  'Environment': [Leaf,'bg-green-50 text-green-800'],
  'Sports': [Trophy,'bg-amber-50 text-amber-800'],
  'Culture': [Palette,'bg-pink-50 text-pink-800'],
  'Important Days': [Calendar,'bg-cyan-50 text-cyan-800'],
  'Awards & Honours': [Award,'bg-yellow-50 text-yellow-800'],
  'Appointments & Obituaries': [Users,'bg-slate-100 text-slate-700'],
  'Government Schemes': [FileText,'bg-teal-50 text-teal-800'],
  'Reports & Indices': [TrendingUp,'bg-indigo-50 text-indigo-800'],
} as const;
type Edition = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'halfyearly' | 'yearly';
const editions: {key: Edition; en: string; hi: string}[] = [
  {key:'daily',en:'Daily',hi:'दैनिक'},
  {key:'weekly',en:'Weekly',hi:'साप्ताहिक'},
  {key:'monthly',en:'Monthly',hi:'मासिक'},
  {key:'quarterly',en:'Quarterly',hi:'त्रैमासिक'},
  {key:'halfyearly',en:'Half-yearly',hi:'अर्धवार्षिक'},
  {key:'yearly',en:'Yearly',hi:'वार्षिक'},
];
const shiftDate = (iso: string, days: number) => {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0,10);
};
const periodKey = (iso: string, edition: Edition) => {
  if (edition === 'yearly') return iso.slice(0,4);
  if (edition === 'quarterly' || edition === 'halfyearly') {
    const span = edition === 'quarterly' ? 3 : 6;
    const month = Number(iso.slice(5,7));
    const start = Math.floor((month-1)/span)*span+1;
    return iso.slice(0,4)+'-'+String(start).padStart(2,'0');
  }
  if (edition === 'monthly') return iso.slice(0,7);
  if (edition === 'weekly') {
    const weekday = new Date(iso + 'T00:00:00Z').getUTCDay();
    return shiftDate(iso, -((weekday + 6) % 7));
  }
  return iso;
};
const periodLabel = (key: string, edition: Edition, en: boolean) => {
  if (edition === 'yearly') return key;
  const locale = en ? 'en-IN' : 'hi-IN';
  const format = (iso: string) => new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(iso+'T00:00:00Z'));
  if (edition === 'quarterly' || edition === 'halfyearly') {
    const span = edition === 'quarterly' ? 3 : 6;
    const year = Number(key.slice(0,4));
    const start = Number(key.slice(5,7));
    const monthFormat = new Intl.DateTimeFormat(locale,{month:'long',timeZone:'UTC'});
    return monthFormat.format(new Date(Date.UTC(year,start-1,1)))+' – '+monthFormat.format(new Date(Date.UTC(year,start+span-2,1)))+' '+year;
  }
  if (edition === 'monthly') return new Intl.DateTimeFormat(locale,{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(key+'-01T00:00:00Z'));
  if (edition === 'weekly') return format(key)+' – '+format(shiftDate(key,6));
  return format(key);
};
type StudyMode = 'news'|'gk'|'one'|'mcq'|'exam'|'notes';
// Device-local study state; no identity, contact information or server writes.
type StudyProgress={savedNews:string[];savedQuestions:string[];readNews:string[];attempts:Record<string,boolean>;dailyTarget:number;dailyDate:string;dailyQuestions:string[]};
const studyDay=()=>new Date(Date.now()+330*60000).toISOString().slice(0,10);
const dailyTargets=[10,20,30,50,100];
const STUDY_KEY='ksol-current-affairs-study-v1';
const emptyProgress=():StudyProgress=>({savedNews:[],savedQuestions:[],readNews:[],attempts:{},dailyTarget:20,dailyDate:studyDay(),dailyQuestions:[]});
function loadStudyProgress():StudyProgress{
  try{
    const raw=JSON.parse(window.localStorage.getItem(STUDY_KEY)||'null');
    if(!raw||typeof raw!=='object')return emptyProgress();
    const ids=(value:unknown):string[]=>Array.isArray(value)?[...new Set(value.filter((v):v is string=>typeof v==='string'&&v.length<=250))].slice(0,20000):[];
    const attempts=raw.attempts&&typeof raw.attempts==='object'&&!Array.isArray(raw.attempts)?Object.fromEntries(Object.entries(raw.attempts).filter(([key,value])=>key.length<=250&&typeof value==='boolean').slice(0,20000)) as Record<string,boolean>:{};
    return {savedNews:ids(raw.savedNews),savedQuestions:ids(raw.savedQuestions),readNews:ids(raw.readNews),attempts,dailyTarget:dailyTargets.includes(raw.dailyTarget)?raw.dailyTarget:20,dailyDate:raw.dailyDate===studyDay()?raw.dailyDate:studyDay(),dailyQuestions:raw.dailyDate===studyDay()?ids(raw.dailyQuestions):[]};
  }catch{return emptyProgress();}
}

interface CurrentAffairsProps { section?:string; siteLogo?:string|null; publishedHeader?:Record<string,string>|null; onSectionChange?:(section:string)=>void }
export const CurrentAffairsView: React.FC<CurrentAffairsProps> = ({section,siteLogo,publishedHeader,onSectionChange}) => {
  const { language } = useLanguage();
  const en = language === 'en';
  const [progress,setProgress]=useState<StudyProgress>(loadStudyProgress);
  const [storageUnavailable,setStorageUnavailable]=useState(false);
  const [savedOnly,setSavedOnly]=useState(false);
  const [unreadOnly,setUnreadOnly]=useState(false);
  const [reviewedOnly,setReviewedOnly]=useState(false);
  const [searchArchive,setSearchArchive]=useState(false);
  const [viewMode,setViewMode]=useState<'grid'|'list'>('list');
  const [filtersOpen,setFiltersOpen]=useState(false);
  const [readingId,setReadingId]=useState<string|null>(null);
  const [readingIds,setReadingIds]=useState<string[]>([]);
  const [dailyQuizActive,setDailyQuizActive]=useState(false);
  const [newEditionAvailable,setNewEditionAvailable]=useState(false);
  const [mistakeSession,setMistakeSession]=useState<Set<string>|null>(null);
  const [today,setToday]=useState(studyDay);
  useEffect(()=>{const timer=window.setInterval(()=>setToday(studyDay()),30000);return()=>window.clearInterval(timer);},[]);
  useEffect(()=>{
    try{window.localStorage.setItem(STUDY_KEY,JSON.stringify(progress));setStorageUnavailable(false);}
    catch{setStorageUnavailable(true);}
  },[progress]);
  useEffect(()=>{
    let active=true;
    let controller:AbortController|undefined;
    const check=async()=>{
      controller?.abort();controller=new AbortController();
      try{
        const url=new URL('current-affairs-edition.json',new URL(import.meta.env.BASE_URL,window.location.origin));
        const response=await fetch(url,{cache:'no-store',signal:controller.signal});
        if(!response.ok)return;
        const status=await response.json();
        if(active&&Number.isInteger(status.automaticCount)&&Number.isInteger(status.reviewedCount)){
          setNewEditionAvailable(status.automaticCount>AUTOMATIC_AFFAIRS.length||status.reviewedCount>DAILY_AFFAIRS.length);
        }
      }catch{/* A temporary network error must not interrupt reading. */}
    };
    const visible=()=>{if(document.visibilityState==='visible')void check();};
    void check();
    const timer=window.setInterval(visible,180000);
    document.addEventListener('visibilitychange',visible);
    return()=>{active=false;controller?.abort();window.clearInterval(timer);document.removeEventListener('visibilitychange',visible);};
  },[]);
  const savedNewsIds=useMemo(()=>new Set(progress.savedNews),[progress.savedNews]);
  const savedQuestionIds=useMemo(()=>new Set(progress.savedQuestions),[progress.savedQuestions]);
  const readIds=useMemo(()=>new Set(progress.readNews),[progress.readNews]);
  const toggleSaved=(kind:'savedNews'|'savedQuestions',id:string)=>setProgress(prev=>({...prev,[kind]:prev[kind].includes(id)?prev[kind].filter(value=>value!==id):[...prev[kind],id]}));
  const toggleRead=(id:string)=>setProgress(prev=>({...prev,readNews:prev.readNews.includes(id)?prev.readNews.filter(value=>value!==id):[...prev.readNews,id]}));
  const recordAttempts=(completed:Record<string,boolean>)=>{
    const day=studyDay();setToday(day);
    setProgress(prev=>({...prev,attempts:{...prev.attempts,...completed},dailyDate:day,dailyQuestions:[...new Set([...(prev.dailyDate===day?prev.dailyQuestions:[]),...Object.keys(completed)])]}));
  };
  const recordAttempt=(id:string,correct:boolean)=>recordAttempts({[id]:correct});
  const [category, setCategory] = useState('all');
  const [mode,setMode] = useState<StudyMode>(()=>section&&(['gk','one','mcq','exam','notes'] as string[]).includes(section)?section as StudyMode:'news');
  const [exam,setExam] = useState('all');
  const [includeGeneralCurrent,setIncludeGeneralCurrent] = useState(false);
  const interactivePractice=mode==='mcq'||mode==='exam';
  const [practiceKind,setPracticeKind] = useState<'all'|'static'|'current'>('all');
  const [practiceEdition,setPracticeEdition] = useState<Edition>('weekly');
  const [practiceDate,setPracticeDate] = useState('all');
  const [answers,setAnswers] = useState<Record<string,number>>({});
  const [quizSize,setQuizSize] = useState(20);
  const [quiz,setQuiz] = useState<{questions:(GKEntry|AutomaticQuestion)[];language:string;index:number;responses:Record<string,number>;finished:boolean}|null>(null);
  const modes = [
    {key:'news',en:'Current Affairs',hi:'करेंट अफेयर्स'},
    {key:'gk',en:'Static GK',hi:'सामान्य ज्ञान'},
    {key:'one',en:'One Liner',hi:'एक पंक्ति'},
    {key:'mcq',en:'MCQ Practice',hi:'अभ्यास प्रश्न'},
    {key:'exam',en:'Exam-wise GK',hi:'परीक्षावार GK'},
    {key:'notes',en:'Revision / PDF',hi:'रिवीजन / PDF'},
  ] as const;
  const [edition, setEdition] = useState<Edition>(()=>editions.some(e=>e.key===section)?section as Edition:'daily');
  const [pdfIncludeMCQ,setPdfIncludeMCQ]=useState(true);
  const [pdfIncludeGK,setPdfIncludeGK]=useState(false);
  const [pdfQuestionLimit,setPdfQuestionLimit]=useState(50);
  const [capsuleTab,setCapsuleTab]=useState<'notes'|'one'|'mcq'>('notes');
  const refined=edition!=='daily'&&(mode==='news'||mode==='notes');
  const sharedParams=()=>new URLSearchParams(window.location.search);
  const [calendarDate,setCalendarDate]=useState(()=>{const value=section?sharedParams().get('date')||'':'';return /^\d{4}-\d{2}-\d{2}$/.test(value)?value:'';});
  const [sharedNews,setSharedNews]=useState(()=>section?sharedParams().get('news')?.slice(0,250)||'':'');
  const [date, setDate] = useState(()=>calendarDate?'all':'latest');
  const clearShared=()=>{
    setSharedNews('');
    if(section){const url=new URL(window.location.href);url.searchParams.delete('news');url.searchParams.delete('date');window.history.replaceState(null,'',url.pathname+url.search+url.hash);}
  };
  const chooseCalendarDate=(value:string)=>{
    clearShared();setSearchArchive(false);setCalendarDate(value);setDate(value?'all':'latest');setLimit(30);
  };
  const chooseMode=(next:StudyMode)=>{
    setReadingId(null);setDailyQuizActive(false);setMode(next);setQuiz(null);
    if(onSectionChange){onSectionChange(next==='news'?edition:next);return;}
    setMode(next);setQuiz(null);setSavedOnly(false);setMistakeSession(null);setCategory('all');setSearch('');setLimit(30);
  };
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(30);
  type DisplayAffair = DailyAffair & {automatic?: true;languages?: ('en'|'hi')[];sourceLinks?: {en?: string;hi?: string}};
  const [allSourceLanguages,setAllSourceLanguages] = useState(true);
  const [detailOnly,setDetailOnly] = useState(false);
  const [bilingual,setBilingual]=useState(false);
  // PIB uses different release IDs for different language versions. Prefer the selected
  // official language; do not claim unverified cross-language matches or translations.
  const currentSourceLanguage = en?'en':'hi';
  const items = useMemo<DisplayAffair[]>(()=>{
    const curatedIds = new Set(DAILY_AFFAIRS.map(item=>item.id));
    const curatedLinks = new Set(DAILY_AFFAIRS.map(item=>item.sourceUrl.replace(/\/$/,'')));
    const seenOfficialLinks = new Set<string>();
    const automaticItems = AUTOMATIC_AFFAIRS.filter(item=>{
    if(curatedIds.has(item.id)||(!allSourceLanguages&&!item.languages?.includes(currentSourceLanguage)))return false;
    const key = item.sourceLinks?.en || item.sourceLinks?.hi || item.sourceUrl;
    if(seenOfficialLinks.has(key)||Object.values(item.sourceLinks||{}).some(url=>curatedLinks.has(url.replace(/\/$/,'')))||curatedLinks.has(item.sourceUrl.replace(/\/$/,'')))return false;
    seenOfficialLinks.add(key);
    return true;
  });
    return [...DAILY_AFFAIRS,...automaticItems].sort((a,b)=>b.date.localeCompare(a.date));
  },[currentSourceLanguage,allSourceLanguages]);
  const dates = useMemo(()=>[...new Set(items.map(item=>item.date))],[items]);
  const todayVisibleCount = useMemo(()=>items.filter(item=>item.date===today).length,[items,today]);
  const recentStart=shiftDate(today,-6);
  // Publication dates are available, not precise timestamps: use today and yesterday.
  const dailyStart=shiftDate(today,-1);
  const morningEdition=date==='latest'&&edition==='daily'&&!calendarDate;
  const morningCount=useMemo(()=>items.filter(item=>item.date>=dailyStart&&item.date<=today).length,[items,dailyStart,today]);
  const newsPeriods = useMemo(()=>new Map(dates.map(d=>[d,periodKey(d,edition)])),[dates,edition]);
  const periods = useMemo(()=>[...new Set(newsPeriods.values())],[newsPeriods]);
  const activePeriod = date === 'latest' || (date!=='all'&&date!=='recent'&&!periods.includes(date)) ? periods[0] : date;
  const sourceLanguage=(item:DisplayAffair): 'en'|'hi'=>item.automatic&&!item.languages?.includes(currentSourceLanguage)?(item.languages?.[0]||currentSourceLanguage):currentSourceLanguage;
  const hasLanguage=(item:DisplayAffair,lang:'en'|'hi')=>!item.automatic||Boolean(item.languages?.includes(lang)&&item.sourceLinks?.[lang]);
  const sourceLink=(item:DisplayAffair,lang:'en'|'hi'=sourceLanguage(item))=>item.automatic?officialReleaseLink(item.sourceLinks?.[lang]||item.sourceUrl,lang):item.sourceUrl;
  const hasDetails=(item:DisplayAffair,lang:'en'|'hi'=sourceLanguage(item))=>!item.automatic||item.summary[lang].startsWith(lang==='en'?'Official source excerpt: ':'मूल सरकारी विज्ञप्ति का अंश: ');
  const capsuleRows=useMemo(()=>refined?selectCapsule(items,edition as CapsuleEdition,today,currentSourceLanguage):[],[items,refined,edition,today,currentSourceLanguage]);
  const editionItems = useMemo(()=>refined?capsuleRows:items.filter(item=>(searchArchive&&search.trim()?true:calendarDate?item.date===calendarDate:date==='all'||(date==='recent'?item.date>=recentStart&&item.date<=today:morningEdition?item.date>=dailyStart&&item.date<=today:newsPeriods.get(item.date)===activePeriod))&&(!detailOnly||hasDetails(item))),[items,date,newsPeriods,activePeriod,detailOnly,currentSourceLanguage,calendarDate,recentStart,today,morningEdition,dailyStart,searchArchive,search,refined,capsuleRows]);
  // Count deduplicated news and actual represented dates rather than claiming complete archive coverage.
  const archiveCoverage=useMemo(()=>{
    const history=items.filter(item=>item.date>='2026-06-05'&&item.date<='2026-12-05');
    const months=new Map<string,{days:Set<string>;updates:number;details:number}>();
    for(const item of history){
      const key=item.date.slice(0,7);
      let month=months.get(key);
      if(!month){month={days:new Set<string>(),updates:0,details:0};months.set(key,month);}
      month.days.add(item.date);month.updates++;
      if(hasDetails(item))month.details++;
    }
    return Array.from({length:7},(_,i)=>{
      const key='2026-'+String(i+6).padStart(2,'0');
      const expected=i===0?26:i===6?5:new Date(Date.UTC(2026,i+6,0)).getUTCDate();
      const month=months.get(key);
      return {key,expected,days:month?.days.size||0,updates:month?.updates||0,details:month?.details||0};
    });
  },[items,currentSourceLanguage]);
  const categoryCounts = useMemo(()=>{
    const counts=new Map<string,number>();
    for(const item of editionItems)counts.set(item.category,(counts.get(item.category)||0)+1);
    return counts;
  },[editionItems]);
  const query = search.trim().toLowerCase();
  const isGK = mode==='gk'||mode==='one'||mode==='mcq'||mode==='exam';
  const sourcePractice=useMemo(()=>{
    const seenPracticeLinks=new Set<string>();
    return AUTOMATIC_QUESTIONS.filter(item=>{
    if(item.language!==currentSourceLanguage||seenPracticeLinks.has(item.sourceUrl))return false;
    seenPracticeLinks.add(item.sourceUrl);
    return true;
  });
  },[currentSourceLanguage]);
  const dailyQuizQuestions=useMemo(()=>sourcePractice.filter(q=>q.date>=dailyStart&&q.date<=today),[sourcePractice,dailyStart,today]);
  const launchDailyQuiz=()=>{
    if(!dailyQuizQuestions.length)return;
    setReadingId(null);setDailyQuizActive(true);setMode('mcq');setSavedOnly(false);setMistakeSession(null);setCategory('all');setSearch('');setExam('all');setPracticeKind('current');setPracticeEdition('daily');setPracticeDate('all');
    setQuiz({questions:dailyQuizQuestions.slice(0,20),language,index:0,responses:{},finished:false});
  };
  const practicePeriodMap=useMemo(()=>new Map([...new Set(sourcePractice.map(item=>item.date))].map(d=>[d,periodKey(d,practiceEdition)])),[sourcePractice,practiceEdition]);
  const practicePeriods=useMemo(()=>[...new Set(practicePeriodMap.values())],[practicePeriodMap]);
  const practiceActive=practiceDate==='latest'||(practiceDate!=='all'&&!practicePeriods.includes(practiceDate))?practicePeriods[0]:practiceDate;
  const periodPractice=useMemo(()=>sourcePractice.filter(item=>practiceDate==='all'||practicePeriodMap.get(item.date)===practiceActive),[sourcePractice,practiceDate,practicePeriodMap,practiceActive]);
  const staticBank = useMemo(()=>[...GK_ENTRIES,...OBSERVANCE_GK],[]);
  const practiceBank=useMemo<(GKEntry|AutomaticQuestion)[]>(()=>interactivePractice
    ? [...(practiceKind!=='current'?staticBank:[]),...(practiceKind!=='static'?periodPractice:[])]
    : staticBank,[interactivePractice,practiceKind,staticBank,periodPractice]);
  const gkItems=useMemo(()=>practiceBank.filter(item=>!interactivePractice||exam==='all'||('automatic' in item?includeGeneralCurrent:item.exams.includes(exam))),[practiceBank,interactivePractice,exam,includeGeneralCurrent]);
  const visibleGK=useMemo(()=>gkItems.filter(item=>(!savedOnly||savedQuestionIds.has(item.id))&&(!mistakeSession||mistakeSession.has(item.id))&&(category==='all'||item.category===category)&&(!query||[item.question.en,item.question.hi,item.explanation.en,item.explanation.hi,item.category].join(' ').toLowerCase().includes(query))),[gkItems,category,query,savedOnly,savedQuestionIds,mistakeSession]);
  const startQuiz = () => {
    if(!visibleGK.length)return;
    const candidates=[...visibleGK];
    // Sample without replacement from the selected source, category and period.
    for(let i=candidates.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [candidates[i],candidates[j]]=[candidates[j],candidates[i]];
    }
    setQuiz({questions:candidates.slice(0,quizSize),language,index:0,responses:{},finished:false});
  };
  const activeQuiz=interactivePractice&&quiz?.language===language?quiz:null;
  const exitQuiz=()=>{if(dailyQuizActive){chooseMode('news');}else{setQuiz(null);}};
  const quizQuestion=activeQuiz?.questions[activeQuiz.index];
  const quizCorrect=activeQuiz?.questions.filter(q=>activeQuiz.responses[q.id]===q.correct).length||0;
  const activeCount = isGK ? gkItems.length : editionItems.length;
  const gkCounts=useMemo(()=>{
    const counts=new Map<string,number>();
    for(const item of gkItems)counts.set(item.category,(counts.get(item.category)||0)+1);
    return counts;
  },[gkItems]);
  const counts=isGK?gkCounts:categoryCounts;
  const filtered=useMemo(()=>editionItems.filter(item=>
    (!refined||exam==='all'||examTags(item).includes(exam))&&(!sharedNews||item.id===sharedNews||Object.values(item.sourceLinks||{}).some(url=>{try{return sharedNews==='pib-'+new URL(url).searchParams.get('PRID');}catch{return false;}}))&&(!savedOnly||savedNewsIds.has(item.id))&&(!unreadOnly||!readIds.has(item.id))&&(!reviewedOnly||!item.automatic)&&(category==='all'||item.category===category)&&
    (!query||[item.title.en,item.title.hi,item.summary.en,item.summary.hi,item.category].join(' ').toLowerCase().includes(query))
  ),[editionItems,category,query,savedOnly,savedNewsIds,sharedNews,unreadOnly,readIds,reviewedOnly,refined,exam]);
  // Photo metadata is regenerated with every scheduled news deployment.
  // Match only the exact source record and publication date; never reuse another story's photo.
  const [newsPhotos,setNewsPhotos]=useState<Record<string,{url:string;credit:string;rank:number;date:string}>>({});
  const [failedNewsPhotos,setFailedNewsPhotos]=useState<Record<string,string>>({});
  useEffect(()=>{
    let active=true;
    let busy=false;
    const controller=new AbortController();
    const refresh=async()=>{
      if(busy||!active)return;
      busy=true;
      try{
        const response=await fetch(new URL('current-affairs-highlights.json',new URL(import.meta.env.BASE_URL,window.location.origin)),{signal:controller.signal,cache:'no-store'});
        if(!response.ok)return;
        const feed=await response.json();
        if(!Array.isArray(feed.items))return;
        const photos:Record<string,{url:string;credit:string;rank:number;date:string}>={};
        const records=[...feed.items.slice(0,5),...(Array.isArray(feed.photoItems)?feed.photoItems.slice(0,40):[])];
        records.forEach((item:{id?:unknown;date?:unknown;imageUrl?:unknown;imageCredit?:unknown;source?:unknown},rank:number)=>{
          if(typeof item.id!=='string'||typeof item.date!=='string'||typeof item.imageUrl!=='string'||photos[item.id])return;
          try{const url=new URL(item.imageUrl,window.location.origin);if(url.protocol!=='https:'&&url.origin!==window.location.origin)return;
            photos[item.id]={url:url.href,credit:typeof item.imageCredit==='string'?item.imageCredit:String(item.source||''),rank,date:item.date};}catch{/* Invalid photo URL */}
        });
        if(active)setNewsPhotos(photos);
      }catch{/* Keep existing photos if a temporary network failure occurs. */}
      finally{busy=false;}
    };
    const visible=()=>{if(document.visibilityState==='visible')void refresh();};
    void refresh();
    const timer=window.setInterval(visible,180000);
    document.addEventListener('visibilitychange',visible);
    return()=>{active=false;controller.abort();window.clearInterval(timer);document.removeEventListener('visibilitychange',visible);};
  },[]);
  const photoFor=(item:DisplayAffair)=>{const photo=newsPhotos[item.id];return photo?.date===item.date&&failedNewsPhotos[item.id]!==photo.url?photo:undefined;};
  const newsroom=!refined&&mode==='news'&&category==='all'&&!query&&!sharedNews&&!savedOnly&&!unreadOnly&&!reviewedOnly&&!calendarDate&&!readingId;
  const featured=newsroom?[...filtered].sort((a,b)=>b.date.localeCompare(a.date)||Number(Boolean(photoFor(b)))-Number(Boolean(photoFor(a)))||Number(hasDetails(b))-Number(hasDetails(a))||(photoFor(a)?.rank??999)-(photoFor(b)?.rank??999)).slice(0,5):[];
  const featuredIds=new Set(featured.map(item=>item.id));
  const feedItems=newsroom?filtered.filter(item=>!featuredIds.has(item.id)):filtered;
  const newsSummary=(item:DisplayAffair)=>hasDetails(item)?item.summary[sourceLanguage(item)].replace(/^(Official source excerpt: |मूल सरकारी विज्ञप्ति का अंश: )/,''):(en?'Full details are available from the linked official source.':'विस्तृत जानकारी के लिए मूल सरकारी स्रोत पढ़ें।');
  const storyVisual=(item:DisplayAffair,large=false)=>{
    const [Icon,tone]=topicVisuals[item.category as keyof typeof topicVisuals]||[Newspaper,'bg-slate-100 text-slate-700'];
    const photo=photoFor(item);
    return <div className={`relative overflow-hidden rounded-lg bg-gradient-to-br from-[#351054] to-[#7547a7] ${large?'min-h-[160px] sm:min-h-[200px]':'h-24 sm:h-28'}`}>
      <div aria-hidden="true" className="absolute inset-0 grid place-items-center"><Globe className="absolute h-40 w-40 text-white/10"/><Icon className="h-14 w-14 text-white/80"/><span className="absolute bottom-2 left-2 text-[10px] text-white/80">{en?'Topic illustration':'विषय चित्र'}</span></div>
      {photo&&<><img src={photo.url} alt={item.title[sourceLanguage(item)]} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={()=>setFailedNewsPhotos(old=>({...old,[item.id]:photo.url}))} className="absolute inset-0 h-full w-full object-cover"/><span className="absolute bottom-1 right-1 max-w-[95%] truncate rounded bg-black/70 px-1.5 text-[10px] text-white">{photo.credit}</span></>}
      <span className={`absolute left-2 top-2 rounded px-2 py-1 text-[10px] font-bold ${tone}`}>{categories.find(c=>c[0]===item.category)?.[en?1:2]||item.category}</span>
    </div>;
  };
  const readingIndex=readingId?readingIds.indexOf(readingId):-1;
  const readingItem=readingId?items.find(item=>item.id===readingId)||null:null;
  const openReader=(id:string)=>{setReadingIds(filtered.map(item=>item.id));setReadingId(id);};
  useEffect(()=>{if(readingId){document.getElementById('affairs-reading-panel')?.focus({preventScroll:true});document.getElementById('affairs-reading-panel')?.scrollIntoView({block:'start'});}},[readingId]);
  useEffect(()=>{if(!readingId)return;const close=(event:KeyboardEvent)=>{if(event.key==='Escape')setReadingId(null);};window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close);},[readingId]);
  const personalTopics=useMemo(()=>{const counts=new Map<string,number>();for(const item of items){if(readIds.has(item.id))counts.set(item.category,(counts.get(item.category)||0)+1);}return [...counts].sort((a,b)=>b[1]-a[1]).slice(0,3);},[items,readIds]);
  const showSaved=()=>{
    setSavedOnly(value=>!value);setMistakeSession(null);setCategory('all');setSearch('');setLimit(30);setQuiz(null);
    if(!savedOnly){clearShared();setCalendarDate('');setDate('all');setDetailOnly(false);setPracticeKind('all');setPracticeDate('all');setExam('all');}
  };
  const showMistakes=()=>{
    const wrong=new Set(Object.entries(progress.attempts).filter(([,correct])=>!correct).map(([id])=>id));
    setMistakeSession(mistakeSession?null:wrong);setSavedOnly(false);setCategory('all');setSearch('');setLimit(30);setQuiz(null);setAnswers({});
    setPracticeKind('all');setPracticeDate('all');setExam('all');
  };
  const answerPractice=(item:GKEntry|AutomaticQuestion,index:number)=>{
    if(answers[item.id]!==undefined)return;
    setAnswers(prev=>({...prev,[item.id]:index}));recordAttempt(item.id,index===item.correct);
  };
  const nextQuiz=()=>{
    if(!activeQuiz||activeQuiz.finished)return;
    const last=activeQuiz.index===activeQuiz.questions.length-1;
    if(last){
      const completed:Record<string,boolean>={};
      for(const question of activeQuiz.questions)if(activeQuiz.responses[question.id]!==undefined)completed[question.id]=activeQuiz.responses[question.id]===question.correct;
      recordAttempts(completed);
    }
    setQuiz(prev=>prev?{...prev,index:Math.min(prev.index+1,prev.questions.length-1),finished:last}:prev);
  };
  const attemptCount=Object.keys(progress.attempts).length;
  const correctCount=Object.values(progress.attempts).filter(Boolean).length;
  const dailyCount=progress.dailyDate===today?progress.dailyQuestions.length:0;
  const availableMistakes=[...staticBank,...sourcePractice].filter(q=>progress.attempts[q.id]===false).length;
  const shareNewsUrl=(item:DisplayAffair)=>{
    const page=new URL('current-affairs/',new URL(import.meta.env.BASE_URL,window.location.origin));
    page.searchParams.set('section','daily');page.searchParams.set('date',item.date);page.searchParams.set('news',item.id);
    const lang=sourceLanguage(item);
    const message=[item.title[lang],item.date,'Krishan Sir Online Learning — Current Affairs & GK Hub',page.href,'',lang==='en'?'Free online education':'निःशुल्क ऑनलाइन शिक्षा'].join('\n');
    return 'https://wa.me/?text='+encodeURIComponent(message);
  };
  const revisionQuestions=useMemo(()=>{
    // Current affairs questions must relate to the actual selected news.
    const links=new Set(filtered.map(item=>sourceLink(item)));
    const current=sourcePractice.filter(q=>links.has(q.sourceUrl));
    const related=refined?Array.from(new Map(filtered.flatMap(linkedGK).map(q=>[q.id,q])).values()):[];
    return Array.from(new Map([...current,...related].map(q=>[q.id,q])).values());
  },[filtered,sourcePractice,currentSourceLanguage,refined]);
  const bookletQuestions=useMemo(()=>Array.from(new Map([...revisionQuestions,...(pdfIncludeGK?staticBank.filter(q=>(category==='all'||q.category===category)&&(!savedOnly||savedQuestionIds.has(q.id))&&(!query||[q.question.en,q.question.hi,q.explanation.en,q.explanation.hi,q.category].join(' ').toLowerCase().includes(query))):[])].map(q=>[q.id,q])).values()),[revisionQuestions,pdfIncludeGK,staticBank,category,savedOnly,savedQuestionIds,query]);
  const pdfQuestions=pdfIncludeMCQ?bookletQuestions.slice(0,pdfQuestionLimit):[];
  const printBooklet = () => {
    if(!filtered.length&&!pdfQuestions.length)return;
    if(filtered.length>300&&!window.confirm(en?'This selection contains '+filtered.length+' news items and may create a very large PDF. Continue?':'इस चयन में '+filtered.length+' समाचार हैं। PDF बहुत बड़ी हो सकती है। जारी रखें?'))return;
    const win = window.open('', '_blank');
    if (!win) { window.alert(en?'Allow pop-ups to print or save notes.':'नोट्स के लिए पॉप-अप की अनुमति दें।'); return; }
    const doc=win.document;doc.open();doc.write('<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>');doc.close();
    doc.title='KSOL Current Affairs & General Awareness — Revision';
    doc.documentElement.lang=en?'en':'hi';
    const style=doc.createElement('style');
    style.textContent=`
      @page{size:A4;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0}
      body{font-family:Arial,"Nirmala UI","Noto Sans Devanagari",Mangal,sans-serif;font-size:11pt;line-height:1.36;color:#211c2a;background:#e8e3ef}
      .book-sheet,.cover,.back-cover{width:210mm;height:296mm;overflow:hidden;position:relative;margin:6mm auto;isolation:isolate}
      .book-sheet{display:flex;flex-direction:column;padding:7mm 8mm;background:white}
      .book-header,.book-footer,.book-content{position:relative;z-index:1}
      .book-header{flex:none;display:flex;align-items:center;gap:3mm;min-height:14mm;border-radius:2mm;overflow:hidden;background:linear-gradient(155deg,#8b47b8 0%,#481477 38%,#26053f 100%);border-bottom:1.2mm solid #f58a22;box-shadow:0 1mm 1.5mm #39125433;color:white;padding:1mm 2mm;margin-bottom:2mm}
      .book-header img{height:11mm;width:11mm;object-fit:contain;background:white;border-radius:50%;flex:none}
      .book-header strong{font-size:11pt;line-height:1.15;flex:1;min-width:0}
      .book-header span{font-size:9pt;text-align:right;background:linear-gradient(#ffdb83,#f49319);color:#3f1261;font-weight:bold;padding:1mm 2mm;border-radius:1.5mm}
      .book-footer{flex:none;display:flex;gap:2mm;align-items:center;justify-content:space-between;min-height:9mm;border-radius:1.5mm;background:linear-gradient(160deg,#7431aa,#39105c 60%,#270641);border-top:.8mm solid #ff9b32;color:white;font-size:8.5pt;padding:1.2mm 2mm;margin-top:2mm;box-shadow:0 .7mm 1mm #39125433}
      .book-footer a{color:white;font-weight:bold;font-size:9pt}.page-number{white-space:nowrap;background:#ffc362;color:#381058;padding:.7mm 2mm;border-radius:1mm;font-weight:bold}
      .book-content{flex:1;min-height:0;overflow:hidden;display:flow-root}.book-watermark{position:absolute;left:50%;top:50%;width:190mm;height:270mm;object-fit:contain;transform:translate(-50%,-50%);opacity:.055;z-index:0;pointer-events:none}
      h1,h2,h3,p{overflow-wrap:anywhere}h2,h3{line-height:1.3;margin:0}h2{font-size:13pt;background:linear-gradient(100deg,#491378,#7938aa);color:white;border-left:2mm solid #f58a22;border-radius:1mm;padding:1.3mm 2mm;margin:1.4mm 0 .8mm}h2:first-child{margin-top:0}
      h3{font-size:11.5pt;color:#38105d;margin:.3mm 0 .5mm}p{margin:.35mm 0}a{font-size:8.5pt;color:#4c117e;overflow-wrap:anywhere}
      article{display:flow-root;padding:1mm 0 1.2mm;border-bottom:.5pt solid #d7cde1;margin:0}article .meta{color:#666;font-size:8.5pt}.option{padding-left:3mm}.answer{font-weight:bold;color:#12664d}
      table{width:100%;border-collapse:collapse;font-size:10.5pt}th,td{padding:1.7mm 2mm;text-align:left;border-bottom:.4pt solid #d7cde1}th{background:#eee2f7;color:#42116c}.index-note{font-size:9pt;color:#555;margin-top:2mm}
      .cover,.back-cover{display:flex;flex-direction:column;align-items:center;justify-content:space-between;text-align:center;padding:13mm 12mm;background:radial-gradient(ellipse at 85% 12%,#a54fe4 0%,transparent 38%),linear-gradient(145deg,#26043f,#4c117e 55%,#220435);color:white;border:3mm solid #f4a025}
      .cover:before,.back-cover:before{content:"";position:absolute;inset:0;z-index:-1;background:repeating-linear-gradient(135deg,transparent 0 13mm,#ffffff08 13mm 13.3mm);pointer-events:none}
      .cover-logo{width:35mm;height:35mm;object-fit:contain;border-radius:50%;background:white;border:1mm solid #ffb74d;box-shadow:0 2mm 3mm #17012b88}
      .cover .brand,.back-cover .brand{font-weight:900;font-size:20pt;line-height:1.18;text-shadow:0 1mm 1mm #1f0339}
      .cover h1{font-size:34pt;line-height:1.15;margin:0;font-weight:900;color:#fff;text-shadow:0 1mm 0 #b8a1d2,0 2mm 0 #411164,0 3mm 3mm #180126}
      .cover .subtitle{font-size:20pt;font-weight:900;background:linear-gradient(#ffdb82,#f99213);color:#35104f;padding:3mm 5mm;border-radius:3mm;box-shadow:0 2mm 0 #a34a04,0 3mm 3mm #1d022e}
      .cover .meta{font-size:12pt;color:#fff}.cover .period{font-size:14pt;font-weight:bold;border:1px solid #ffb54e;border-radius:2mm;padding:2mm 5mm;background:#ffffff15}
      .cover a,.back-cover a{font-size:16pt;color:#ffe2a5;text-decoration:none;font-weight:bold}
      .cover .rule{width:75%;height:1mm;background:#ffb54e}
      .cover-features{width:100%;display:flex;flex-wrap:wrap;justify-content:center;gap:2mm}
      .cover-features span{padding:2mm 3mm;border:1px solid #b77be9;border-radius:2mm;background:linear-gradient(#7533aa,#43136d);font-weight:bold;font-size:10pt;box-shadow:0 1mm 0 #26053f}
      .edition-year{color:#ffbc60;font-size:28pt;font-weight:900;text-shadow:0 1mm 1mm #25053d}
      .ad-grid{display:grid;grid-template-columns:1fr 1fr;gap:4mm;width:100%}.ad-tile{display:flex;align-items:center;gap:3mm;background:linear-gradient(155deg,#fff,#eee1fb);padding:4mm 3mm;border-radius:3mm;color:#42116c;text-align:left;min-height:19mm;box-shadow:0 1.5mm 0 #b386d8,0 3mm 3mm #17012566;font-weight:bold;font-size:13pt}.ad-icon{background:linear-gradient(#ffd170,#f38611);border-radius:2mm;padding:2mm;font-size:18pt;line-height:1;box-shadow:0 .8mm 0 #ba5400}
      .ad-headline{font-size:24pt;font-weight:900;line-height:1.15;color:#ffca74}
      .back-contact{width:100%;border-top:1px solid #ffb54e;padding-top:3mm;font-size:12pt;line-height:1.4}
      .inline-ad{display:flex;align-items:center;gap:4mm;background:linear-gradient(120deg,#43106e,#7038a4);border:1px solid #f4a025;border-radius:2mm;color:white;padding:3mm;min-height:24mm;margin-top:3mm;box-shadow:0 1mm 0 #9d6dc7}.inline-ad img{width:16mm;height:16mm;object-fit:contain;background:white;border-radius:50%}.inline-ad strong{display:block;font-size:12pt}.inline-ad a{color:#ffca74;font-size:12pt;font-weight:bold}.inline-ad p{font-size:9pt}
      .approved-art{position:absolute;inset:0;overflow:hidden;isolation:isolate}.approved-art .art-source{position:absolute!important;max-width:none!important;max-height:none!important;object-fit:fill!important;border:0!important;border-radius:0!important;box-shadow:none!important;background:none!important;flex:none!important}.approved-art .art-logo{position:absolute!important;object-fit:contain!important;border-radius:50%!important;background:white!important;border:.35mm solid #ffbc51!important;box-shadow:0 .5mm 1mm #35115455!important;max-width:none!important;max-height:none!important}.art-text{position:absolute;display:flex;align-items:center;justify-content:center;overflow:hidden;text-align:center;font-weight:800;line-height:1.12;color:#fff;padding:.6mm 1mm;box-sizing:border-box;overflow-wrap:anywhere}
      .art-cover,.art-back{padding:0!important;border:0!important;background:white!important}.art-cover .art-text,.art-back .art-text{font-size:12pt}.art-cover .art-year{font-size:24pt;font-style:italic;background:linear-gradient(#da481b,#9c1003);border-radius:2mm}.art-cover .art-edition{background:linear-gradient(#7020a0,#35084e);font-size:12pt}.art-cover .art-period{background:linear-gradient(#fdfbff,#e5d7f5);color:#25053c;font-size:10pt}.art-cover .art-count{background:linear-gradient(#9c3be0,#4a086b);border-radius:2mm;font-size:10pt}.art-back .art-contact{background:linear-gradient(#4e096d,#330549);font-size:10pt}.art-header{height:15mm;min-height:15mm;padding:0!important;border:0!important;background:transparent!important}.art-footer{height:12mm;min-height:12mm;padding:0!important;border:0!important;background:transparent!important}.art-footer .art-phone{background:linear-gradient(#911bb4,#50066d);font-size:9pt}.art-footer .art-page{background:linear-gradient(#fff,#f6e8fb);color:#301046;font-size:8.5pt;border-radius:2mm}.art-ad{position:relative;height:49mm;min-height:49mm;padding:0!important;border:0!important;background:none!important;overflow:hidden}.art-ad .art-link{background:#4c117e;color:#fff;font-size:9pt;border-radius:1mm;text-decoration:none}
      .book-template{display:none}.toolbar{position:sticky;top:0;z-index:10;background:white;padding:10px;text-align:center;display:flex;gap:12px;align-items:center;justify-content:center}.toolbar button{background:#42116c;color:white;border:0;border-radius:6px;padding:10px 16px;font-weight:bold;cursor:pointer}.toolbar button:disabled{opacity:.5}
      @media print{html,body{background:white}.toolbar,.book-template{display:none!important}.book-sheet,.cover,.back-cover{margin:0;break-inside:avoid;page-break-inside:avoid;break-after:page;page-break-after:always}.back-cover{break-after:auto;page-break-after:auto}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
    `;
    doc.head.appendChild(style);
    const add=(tag:string,value:string,parent:HTMLElement=doc.body,cls='')=>{const el=doc.createElement(tag);el.textContent=value;if(cls)el.className=cls;parent.appendChild(el);return el;};
    const source=(url:string,label:string,parent:HTMLElement)=>{const link=doc.createElement('a');link.href=url;link.textContent=label;parent.appendChild(link);};
    const period=refined?capsuleStart(today,edition as CapsuleEdition)+' – '+today:calendarDate||(morningEdition?periodLabel(today,'daily',en):date==='recent'?(en?'Last 7 days':'पिछले 7 दिन'):date==='all'?(en?'Full selected archive':'पूरा चयनित संग्रह'):activePeriod?periodLabel(activePeriod,edition,en):'');
    const topic=categories.find(c=>c[0]===category)?.[en?1:2]||category;
    const groups=categories.filter(c=>c[0]!=='all').map(c=>({label:c[en?1:2],items:filtered.filter(item=>item.category===c[0])})).filter(g=>g.items.length);
    const cover=add('section','',doc.body,'cover');
    const logoUrl=new URL(siteLogo||resolveSiteLogo(null),window.location.origin).href;
    const logo=doc.createElement('img');logo.src=logoUrl;logo.alt='KSOL';logo.className='cover-logo';cover.appendChild(logo);
    add('div','Krishan Sir Online Learning',cover,'brand');
    add('div','',cover,'rule');
    add('h1',en?'Current Affairs & General Awareness':'करेंट अफेयर्स एवं सामान्य जागरूकता',cover);
    add('p',en?'Revision Booklet':'रिवीजन अध्ययन-पुस्तिका',cover,'subtitle');
    add('p',period,cover,'period');add('p',topic,cover,'meta');
    add('div',today.slice(0,4),cover,'edition-year');
    add('p',(en?'News: ':'समाचार: ')+filtered.length+'  •  MCQ: '+pdfQuestions.length,cover,'meta');
    if(filtered.length){const ordered=filtered.map(x=>x.date).sort();add('p',(en?'Actual news coverage: ':'वास्तविक समाचार अवधि: ')+ordered[0]+' – '+ordered[ordered.length-1],cover,'meta');}
    const features=add('div','',cover,'cover-features');
    for(const label of (en?['Exam-oriented notes','Important facts','Quick revision',...(pdfQuestions.length?['MCQ practice & answers']:[])]:['परीक्षा आधारित नोट्स','महत्वपूर्ण तथ्य','त्वरित पुनरावृत्ति',...(pdfQuestions.length?['अभ्यास प्रश्न एवं उत्तर']:[])]))add('span',label,features);
    add('p',en?'Free online education · Learn • Practice • Revise':'निःशुल्क ऑनलाइन शिक्षा · पढ़ें • अभ्यास करें • दोहराएँ',cover);
    source('https://krishansir.online/','krishansir.online',cover);
    const template=add('div','',doc.body,'book-template');
    const index=add('section','',template,'index');
    add('h2',en?'Contents':'अनुक्रमणिका',index);
    const table=doc.createElement('table');index.appendChild(table);
    const header=table.insertRow();for(const value of [en?'Section':'खंड',en?'Items':'सामग्री']){const th=doc.createElement('th');th.textContent=value;header.appendChild(th);}
    const pageCells=new Map<string,HTMLTableCellElement>();header.appendChild(doc.createElement('th')).textContent=en?'Page':'पृष्ठ';
    for(const group of groups){const row=table.insertRow();row.insertCell().textContent=group.label;row.insertCell().textContent=String(group.items.length);pageCells.set(group.label,row.insertCell());}
    if(pdfQuestions.length)for(const label of [en?'Practice MCQ':'अभ्यास प्रश्न',en?'Answer key & explanations':'उत्तरमाला एवं व्याख्या']){const row=table.insertRow();row.insertCell().textContent=label;row.insertCell().textContent=String(pdfQuestions.length);pageCells.set(label,row.insertCell());}
    add('p',en?'Source-linked compilation of available records only; headline-only items are clearly marked. Questions reflect the selected news and optional static GK, not an official examination.':'केवल उपलब्ध स्रोत-सहित रिकॉर्ड का संकलन। केवल शीर्षक वाले समाचार स्पष्ट चिह्नित हैं। प्रश्न चयनित समाचार एवं वैकल्पिक स्थायी GK पर आधारित हैं, आधिकारिक परीक्षा नहीं।',index,'meta');
    for(const group of groups){
      const chapter=add('section','',template,'chapter');add('h2',group.label,chapter);
      for(const item of group.items){
        const lang=sourceLanguage(item),el=add('article','',chapter);el.lang=lang;
        add('p',item.date+' · '+(item.automatic?(hasDetails(item)?(en?'Official excerpt':'मूल सरकारी अंश'):(en?'Headline only':'केवल शीर्षक')):(en?'Reviewed note':'समीक्षित नोट')),el,'meta');
        add('h3',item.title[lang],el);
        if(!item.automatic||hasDetails(item))add('p',item.summary[lang].replace(/^(Official source excerpt: |मूल सरकारी विज्ञप्ति का अंश: )/,''),el);
        if(item.eventDate&&item.eventDate!==item.date)add('p',(en?'Event date: ':'घटना की तिथि: ')+item.eventDate,el,'meta');
        if(!item.automatic)add('p',(en?'Exam relevance: ':'परीक्षा उपयोगिता: ')+item.relevance[lang],el);
        if(refined){add('p',(en?'Exam focus: ':'परीक्षा फोकस: ')+examTags(item).join(' · '),el,'meta');for(const fact of linkedGK(item)){add('p',fact.explanation[currentSourceLanguage],el);source(fact.sourceUrl,fact.source,el);}}
        source(sourceLink(item),(en?'Source: ':'स्रोत: ')+item.source,el);
        if(bilingual){
          const otherLang=lang==='en'?'hi':'en';
          const translation=add('div','',el);translation.lang=otherLang;
          add('p',otherLang==='en'?'English':'हिंदी',translation,'meta');
          if(hasLanguage(item,otherLang)){
            add('h3',item.title[otherLang],translation);
            if(hasDetails(item,otherLang))add('p',item.summary[otherLang].replace(/^(Official source excerpt: |मूल सरकारी विज्ञप्ति का अंश: )/,''),translation);
            else add('p',otherLang==='en'?'Official headline only':'केवल आधिकारिक शीर्षक',translation,'meta');
            source(sourceLink(item,otherLang),otherLang==='en'?'Original source':'मूल स्रोत',translation);
          }else add('p',otherLang==='en'?'Verified English version unavailable':'सत्यापित हिंदी संस्करण उपलब्ध नहीं',translation,'meta');
        }
      }
    }
    if(pdfQuestions.length){
      const quiz=add('section','',template,'quiz');add('h2',en?'Practice MCQ':'अभ्यास प्रश्न',quiz);
      pdfQuestions.forEach((q,i)=>{const el=add('article','',quiz);add('h3',(i+1)+'. '+q.question[en?'en':'hi'],el);q.options.forEach((o,j)=>add('p',String.fromCharCode(65+j)+'. '+o[en?'en':'hi'],el,'option'));});
      const answersSection=add('section','',template,'answers');add('h2',en?'Answer key & explanations':'उत्तरमाला एवं व्याख्या',answersSection);
      pdfQuestions.forEach((q,i)=>{const el=add('article','',answersSection);add('p',(i+1)+'. '+String.fromCharCode(65+q.correct)+' — '+q.options[q.correct][en?'en':'hi'],el,'answer');add('p',q.explanation[en?'en':'hi'],el);source(q.sourceUrl,q.source,el);});
    }
    const toolbar=add('div','',doc.body,'toolbar');const status=add('span',en?'Preparing booklet…':'बुकलेट तैयार हो रही है…',toolbar);const btn=doc.createElement('button');btn.textContent=en?'Print / Save as PDF':'प्रिंट / PDF सहेजें';btn.onclick=()=>win.print();btn.disabled=true;toolbar.appendChild(btn);doc.body.prepend(toolbar);
    const featuresList=en?['Competitive exams','Online mock tests','Study material','Current affairs & GK','Previous year papers','Exam updates']:['प्रतियोगी परीक्षाएँ','ऑनलाइन मॉक टेस्ट','अध्ययन सामग्री','करेंट अफेयर्स एवं GK','पूर्व वर्ष के प्रश्नपत्र','परीक्षा अपडेट'];
    const glyphs=['◈','✓','▤','◎','▥','✦'];
    let contact=resolvePublicContact(publishedHeader),brandUrl=logoUrl;
    // Optional approved source artwork, used directly rather than redrawn. Keep fallback
    // layout until the actual artwork file has been published on the website.
    const artUrl=new URL(import.meta.env.BASE_URL+'images/revision-booklet-art.webp',window.location.origin).href;
    let approvedArt=false;
    type Crop=[number,number,number,number];
    const artFrame=(host:HTMLElement,crop:Crop,cls:string)=>{
      host.classList.add(cls);host.replaceChildren();const frame=add('div','',host,'approved-art');
      const [x,y,w,h]=crop,img=doc.createElement('img');img.src=artUrl;img.alt='';img.className='art-source';img.setAttribute('aria-hidden','true');
      Object.assign(img.style,{width:1536/w*100+'%',height:1024/h*100+'%',left:-x/w*100+'%',top:-y/h*100+'%'});frame.appendChild(img);return frame;
    };
    const place=(el:HTMLElement,crop:Crop,region:Crop)=>{const [x,y,w,h]=crop,[rx,ry,rw,rh]=region;Object.assign(el.style,{position:'absolute',left:(rx-x)/w*100+'%',top:(ry-y)/h*100+'%',width:rw/w*100+'%',height:rh/h*100+'%'});return el;};
    const artLogo=(frame:HTMLElement,crop:Crop,region:Crop)=>{const img=doc.createElement('img');img.src=brandUrl;img.alt='KSOL';img.className='art-logo';frame.appendChild(img);place(img,crop,region);};
    const artText=(frame:HTMLElement,crop:Crop,region:Crop,value:string,cls:string)=>place(add('span',value,frame,'art-text '+cls),crop,region);
    const artFront=()=>{
      const crop:Crop=[15,9,487,725],frame=artFrame(cover,crop,'art-cover');artLogo(frame,crop,[69,18,111,109]);
      const names:Record<string,string>={daily:'DAILY EDITION',weekly:'WEEKLY EDITION',monthly:'MONTHLY EDITION',quarterly:'QUARTERLY EDITION',halfyearly:'HALF-YEARLY EDITION',yearly:'ANNUAL EDITION'};
      artText(frame,crop,[132,399,207,33],names[edition]||'REVISION EDITION','art-edition');
      artText(frame,crop,[135,432,198,29],period,'art-period');
      artText(frame,crop,[345,392,117,53],today.slice(0,4),'art-year');
      if(!pdfQuestions.length)artText(frame,crop,[65,566,255,29],en?'Topic-wise revision':'विषयवार पुनरावृत्ति','art-count');
      artText(frame,crop,[65,603,266,28],filtered.length+' '+(en?'topics':'विषय')+' • '+pdfQuestions.length+' MCQs','art-count');
    };
    const picture=(parent:HTMLElement,cls:string,decorative=false)=>{const img=doc.createElement('img');img.src=brandUrl;img.alt=decorative?'':'KSOL';img.className=cls;if(decorative)img.setAttribute('aria-hidden','true');parent.appendChild(img);return img;};
    const website=(parent:HTMLElement)=>source('https://krishansir.online/','www.krishansir.online',parent);
    const paginate=()=>{
      const pages:{sheet:HTMLElement;body:HTMLElement;number:HTMLElement}[]=[];
      const newPage=()=>{
        const sheet=add('section','',doc.body,'book-sheet');picture(sheet,'book-watermark',true);
        const head=add('header','',sheet,'book-header');
        if(approvedArt){const crop:Crop=[19,815,576,58],frame=artFrame(head,crop,'art-header');artLogo(frame,crop,[42,818,61,52]);}
        else{picture(head,'');add('strong','KRISHAN SIR ONLINE LEARNING',head);add('span',en?'Current Affairs • Revision':'करेंट अफेयर्स • रिवीजन',head);}
        const body=add('main','',sheet,'book-content');
        const foot=add('footer','',sheet,'book-footer');let number:HTMLElement;
        if(approvedArt){const crop:Crop=[25,947,570,50],frame=artFrame(foot,crop,'art-footer');artText(frame,crop,[315,957,143,29],contact.contactPhone,'art-phone');number=artText(frame,crop,[474,959,99,25],'000 / 000','art-page');}
        else{website(foot);add('span',contact.contactPhone,foot);number=add('span','000 / 000',foot,'page-number');}
        const p={sheet,body,number};pages.push(p);return p;
      };
      const fits=(p:ReturnType<typeof newPage>)=>p.body.scrollHeight<=p.body.clientHeight;
      const remaining=(p:ReturnType<typeof newPage>)=>p.body.getBoundingClientRect().bottom-(p.body.lastElementChild?.getBoundingClientRect().bottom??p.body.getBoundingClientRect().top);
      let lastAd=-4;
      const tryAd=(p:ReturnType<typeof newPage>)=>{
        if(!p.body.children.length||pages.length-lastAd<3||remaining(p)<110)return;
        const ad=add('aside','',p.body,'inline-ad');
        if(approvedArt){const crop:Crop=[919,808,602,197],frame=artFrame(ad,crop,'art-ad');artLogo(frame,crop,[1188,811,91,78]);const link=doc.createElement('a');link.href='https://krishansir.online/';link.textContent='www.krishansir.online';link.className='art-text art-link';frame.appendChild(link);place(link,crop,[1196,984,302,19]);}
        else{picture(ad,'');const copy=add('div','',ad);add('strong',en?'FREE ONLINE EDUCATION':'निःशुल्क ऑनलाइन शिक्षा',copy);website(copy);add('p',en?'Mock Tests • Study Material • Current Affairs • Exam Updates':'मॉक टेस्ट • अध्ययन सामग्री • करेंट अफेयर्स • परीक्षा अपडेट',copy);}
        if(!fits(p))ad.remove();else lastAd=pages.length;
      };
      // Index stays on a physical sheet; copy actual section page numbers after pagination.
      const indexPage=newPage();const indexCopy=index.cloneNode(true) as HTMLElement;indexPage.body.appendChild(indexCopy);
      if(!fits(indexPage))throw new Error(en?'Contents page is too long.':'अनुक्रमणिका पृष्ठ से बड़ी है।');
      let page:ReturnType<typeof newPage>|null=null;
      for(const section of Array.from(template.children).filter(el=>el!==index)){
        const title=section.querySelector('h2');if(!title)continue;
        if((section.classList.contains('quiz')||section.classList.contains('answers'))&&page){tryAd(page);page=null;}
        let first=true;
        for(const article of Array.from(section.querySelectorAll('article'))){
          if(!page)page=newPage();
          const block=article.cloneNode(true) as HTMLElement;
          let head=first?title.cloneNode(true):null;
          if(head)page.body.appendChild(head);page.body.appendChild(block);
          if(!fits(page)){
            block.remove();if(head)head.parentNode?.removeChild(head);
            if(page.body.children.length){tryAd(page);page=newPage();}
            head=title.cloneNode(true);page.body.appendChild(head);page.body.appendChild(block);
            if(!fits(page))throw new Error(en?'A booklet entry exceeds one page. Select a smaller language or question set.':'एक प्रविष्टि पृष्ठ से बड़ी है। एक भाषा या छोटा चयन चुनें।');
          }
          if(first){const cell=pageCells.get(title.textContent||'');if(cell)cell.textContent=String(pages.length+1);}
          first=false;
        }
      }
      if(page)tryAd(page);
      const copiedCells=indexCopy.querySelectorAll('tr');const originalRows=index.querySelectorAll('tr');originalRows.forEach((row,i)=>{const val=row.lastElementChild?.textContent;if(i&&copiedCells[i]?.lastElementChild)copiedCells[i].lastElementChild!.textContent=val||'—';});
      const back=add('section','',doc.body,'back-cover');picture(back,'cover-logo');add('div','KRISHAN SIR ONLINE LEARNING',back,'brand');
      add('div',en?'YOUR SUCCESS. OUR MISSION.':'आपकी सफलता, हमारा उद्देश्य',back,'ad-headline');add('p',en?'Free online education for every learner':'हर विद्यार्थी के लिए निःशुल्क ऑनलाइन शिक्षा',back);
      const tiles=add('div','',back,'ad-grid');featuresList.forEach((label,i)=>{const tile=add('div','',tiles,'ad-tile');add('span',glyphs[i],tile,'ad-icon');add('span',label,tile);});
      website(back);const details=add('div','',back,'back-contact');add('p',contact.contactPhone+' | '+contact.contactEmail,details);add('p',en?contact.contactAddressEn:contact.contactAddressHi,details);
      if(approvedArt){const crop:Crop=[1039,7,489,724],frame=artFrame(back,crop,'art-back');artLogo(frame,crop,[1117,17,100,90]);artText(frame,crop,[1082,658,437,33],contact.contactPhone+' | '+contact.contactEmail,'art-contact');artText(frame,crop,[1082,691,437,34],en?contact.contactAddressEn:contact.contactAddressHi,'art-contact');}
      pages.forEach((p,i)=>p.number.textContent=(en?'Page ':'पृष्ठ ')+(i+2)+' / '+(pages.length+2));
      status.textContent=(pages.length+2)+(en?' pages ready':' पृष्ठ तैयार');btn.disabled=false;
    };
    void(async()=>{
      try{const config=await Promise.race([getPublishedWebsiteConfig(),new Promise<null>(resolve=>window.setTimeout(()=>resolve(null),4000))]);if(config){contact=resolvePublicContact(config.header);brandUrl=new URL(resolveSiteLogo(config),window.location.origin).href;logo.src=brandUrl;}}catch{/* use loaded public settings */}
      const imageReady=logo.complete?Promise.resolve():new Promise<void>(resolve=>{logo.addEventListener('load',()=>resolve(),{once:true});logo.addEventListener('error',()=>resolve(),{once:true});});
      await Promise.race([Promise.all([imageReady,doc.fonts.ready]),new Promise(resolve=>window.setTimeout(resolve,4000))]);
      const artProbe=doc.createElement('img');
      approvedArt=await Promise.race([new Promise<boolean>(resolve=>{artProbe.onload=()=>resolve(artProbe.naturalWidth===1536&&artProbe.naturalHeight===1024);artProbe.onerror=()=>resolve(false);artProbe.src=artUrl;}),new Promise<boolean>(resolve=>window.setTimeout(()=>resolve(false),3500))]);
      if(!win.closed){if(approvedArt)artFront();paginate();}
    })().catch(error=>{status.textContent=error instanceof Error?error.message:String(error);btn.disabled=true;});
    win.focus();
  };

  // Print only current affairs study notes; source links remain on the website.
  const printableNotes=filtered.filter(item=>hasDetails(item));
  const printNotes = () => {
    if(!printableNotes.length)return;
    const win=window.open('','_blank');
    if(!win){window.alert(en?'Allow pop-ups to print or save notes.':'नोट्स के लिए पॉप-अप की अनुमति दें।');return;}
    const doc=win.document;doc.open();doc.write('<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>');doc.close();
    doc.title=en?'Current Affairs – Study Notes':'करेंट अफेयर्स – अध्ययन नोट्स';
    doc.documentElement.lang=en?'en':'hi';
    const style=doc.createElement('style');
    style.textContent=`
      @page{size:A4;margin:0}
      *{box-sizing:border-box}
      html,body{margin:0;padding:0}
      body{font-family:Arial,"Nirmala UI","Noto Sans Devanagari",Mangal,sans-serif;color:#171717;line-height:1.36;font-size:11pt;background:#e5e7eb}
      .notes-sheet{position:relative;display:flex;flex-direction:column;width:210mm;height:296mm;padding:6mm 8mm 6mm;margin:8mm auto;background:white;overflow:hidden;isolation:isolate}
      .notes-watermark{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:190mm;height:270mm;object-fit:contain;opacity:.075;pointer-events:none;z-index:0}
      .notes-brand,.notes-content,.notes-footer{position:relative;z-index:1}
      .notes-brand{flex:none;display:flex;align-items:center;gap:5mm;padding:0 0 2mm;border-bottom:2pt solid #c44708;background:white;margin-bottom:1.5mm}
      .notes-brand img{width:25mm;height:25mm;object-fit:contain;flex:none}
      .notes-brand-copy{text-align:center;flex:1;min-width:0}
      .notes-brand strong{font-size:19pt;color:#42116c}
      h1,h2,h3{overflow-wrap:anywhere;line-height:1.3;margin:0}
      .notes-brand h1{font-size:15pt;color:#42116c;margin:1mm 0}
      .period{font-size:10pt;color:#444;margin:0}
      .notes-content{flex:1;min-height:0;overflow:hidden;display:flow-root}
      h2{font-size:13pt;color:#42116c;border-bottom:.6pt solid #a89bb8;padding:.5mm 0;margin:1.4mm 0 .7mm}
      h3{font-size:11.5pt;line-height:1.32;margin:0 0 .5mm}
      article{display:flow-root;margin:0;padding:.9mm 0 1mm;border-bottom:.5pt solid #e3e3e3;break-inside:avoid}
      p{margin:.35mm 0;overflow-wrap:anywhere;orphans:3;widows:3}.notes-content article p:last-child{margin-bottom:0}
      .date{display:inline-block;font-size:9pt;line-height:1.2;font-weight:500;color:#555;margin-inline-start:1.5mm;white-space:nowrap;vertical-align:baseline}.notes-content h2:first-child{margin-top:0}.notes-content article div h3{margin-top:.6mm}
      .notes-footer{flex:none;margin-top:2mm;padding:1.5mm 0 0;border-top:1.5pt solid #42116c;text-align:center;font-size:10pt;line-height:1.25;color:#352045;background:white;overflow-wrap:anywhere}
      .notes-footer p{margin:.6mm 0}
      .notes-footer strong{color:#42116c;font-size:12pt}
      .notes-footer a{color:#42116c;text-decoration:none;font-weight:bold}
      .page-number{font-size:8pt;color:#555;text-align:right}
      .toolbar{display:flex;justify-content:center;gap:10px;align-items:center;padding:10px;background:white;position:sticky;top:0;z-index:10}
      .toolbar button{background:#42116c;color:white;border:0;border-radius:6px;padding:10px 16px;cursor:pointer}
      .toolbar button:disabled{opacity:.5;cursor:wait}
      .notes-template{display:none}
      @media print{html,body{background:white}.toolbar,.notes-template{display:none!important}.notes-sheet{margin:0;break-inside:avoid;page-break-inside:avoid;break-after:page;page-break-after:always}.notes-sheet:last-child{break-after:auto;page-break-after:auto}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
    `;
    doc.head.appendChild(style);
    const add=(tag:string,value:string,parent:HTMLElement=doc.body,cls='')=>{const el=doc.createElement(tag);el.textContent=value;if(cls)el.className=cls;parent.appendChild(el);return el;};
    const period=refined?capsuleStart(today,edition as CapsuleEdition)+' – '+today:calendarDate||(morningEdition?periodLabel(today,'daily',en):date==='recent'?(en?'Last 7 days':'पिछले 7 दिन'):date==='all'?(en?'Selected archive':'चयनित अवधि'):activePeriod?periodLabel(activePeriod,edition,en):'');
    const toolbar=add('div','',doc.body,'toolbar');const status=add('span',en?'Preparing pages…':'पृष्ठ तैयार हो रहे हैं…',toolbar);const button=doc.createElement('button');button.textContent=en?'Print / Save PDF':'प्रिंट / PDF सहेजें';button.onclick=()=>win.print();toolbar.appendChild(button);
    const asset=(path:string)=>new URL(import.meta.env.BASE_URL+path,window.location.origin).href;
    const watermark=doc.createElement('img');watermark.className='notes-watermark';watermark.src=siteLogo||asset(import.meta.env.PROD?'images/ksol-logo-optimized.webp':'images/file_0000000037ec8208af2a0ed280e2faf8.png');watermark.alt='';watermark.setAttribute('aria-hidden','true');watermark.onerror=()=>{watermark.src=asset('images/file_0000000037ec8208af2a0ed280e2faf8.png');watermark.onerror=null;};const template=add('div','',doc.body,'notes-template');template.appendChild(watermark);
    const content=add('main','',template,'notes-content');
    const brand=add('header','',template,'notes-brand');template.insertBefore(brand,content);
    const logo=doc.createElement('img');logo.alt='KSOL';logo.src=siteLogo||asset(import.meta.env.PROD?'images/ksol-logo-optimized.webp':'images/file_0000000037ec8208af2a0ed280e2faf8.png');logo.onerror=()=>{logo.src=asset('images/file_0000000037ec8208af2a0ed280e2faf8.png');logo.onerror=null;};brand.appendChild(logo);
    const brandCopy=add('div','',brand,'notes-brand-copy');
    add('strong','KRISHAN SIR ONLINE LEARNING',brandCopy);
    add('h1',en?'Current Affairs – Study Notes':'करेंट अफेयर्स – अध्ययन नोट्स',brandCopy);
    add('p',period,brandCopy,'period');
    const groups=categories.filter(c=>c[0]!=='all').map(c=>({label:c[en?1:2],items:printableNotes.filter(item=>item.category===c[0]).sort((a,b)=>b.date.localeCompare(a.date))})).filter(g=>g.items.length);
    let number=0;
    for(const group of groups){
      const chapter=add('section','',content);add('h2',group.label,chapter);
      for(const item of group.items){
        const lang=sourceLanguage(item),el=add('article','',chapter);el.lang=lang;
        const title=add('h3',String(++number)+'. '+item.title[lang],el);
        // Keep the date inline with the heading, using the last available title line.
        title.appendChild(doc.createTextNode(' '));
        add('span','('+periodLabel(item.eventDate||item.date,'daily',en)+')',title,'date');
        add('p',item.summary[lang].replace(/^(Official source excerpt: |मूल सरकारी विज्ञप्ति का अंश: )/,''),el);

        if(bilingual){
          const otherLang=lang==='en'?'hi':'en';
          if(hasLanguage(item,otherLang)&&hasDetails(item,otherLang)){
            const translation=add('div','',el);translation.lang=otherLang;
            add('h3',item.title[otherLang],translation);
            add('p',item.summary[otherLang].replace(/^(Official source excerpt: |मूल सरकारी विज्ञप्ति का अंश: )/,''),translation);
          }
        }
      }
    }
    const footer=add('footer','',template,'notes-footer');
    add('strong','KRISHAN SIR ONLINE LEARNING',footer);
    const siteLine=add('p','',footer);const site=doc.createElement('a');site.href='https://krishansir.online/';site.textContent='www.krishansir.online';siteLine.appendChild(site);
    add('p',en?'Free online education · Competitive exams · Mock tests · Study material · Current affairs':'निःशुल्क ऑनलाइन शिक्षा · प्रतियोगी परीक्षाएँ · मॉक टेस्ट · अध्ययन सामग्री · करेंट अफेयर्स',footer);
    const contactLine=add('p','',footer),addressLine=add('p','',footer);
    const setContact=(header?:Record<string,string>|null)=>{const c=resolvePublicContact(header);contactLine.textContent='Krishan Sir  |  '+c.contactPhone+'  |  '+c.contactEmail;addressLine.textContent=(en?'Institutional address: ':'संस्थागत पता: ')+(en?c.contactAddressEn:c.contactAddressHi);};
    setContact(publishedHeader);
    // Each physical sheet has its own in-flow header, measured content area and footer.
    // No print-fixed elements or negative offsets: they can overlay flowing text in Chromium.
    button.disabled=true;
    const ready=(img:HTMLImageElement)=>img.complete?Promise.resolve():new Promise<void>(resolve=>{img.addEventListener('load',()=>resolve(),{once:true});img.addEventListener('error',()=>resolve(),{once:true});});
    const paginate=()=>{
      doc.querySelectorAll('.notes-sheet').forEach(page=>page.remove());
      const pages:{sheet:HTMLElement;body:HTMLElement;number:HTMLElement}[]=[];
      const newPage=()=>{
        const sheet=add('section','',doc.body,'notes-sheet');
        sheet.appendChild(watermark.cloneNode(true));sheet.appendChild(brand.cloneNode(true));
        const body=add('main','',sheet,'notes-content');
        const foot=footer.cloneNode(true) as HTMLElement;sheet.appendChild(foot);
        const pageNumber=add('div','',foot,'page-number');pageNumber.textContent='000 / 000';
        const page={sheet,body,number:pageNumber};pages.push(page);return page;
      };
      const fits=(page:ReturnType<typeof newPage>)=>page.body.scrollHeight<=page.body.clientHeight;
      let page=newPage();
      for(const chapter of Array.from(content.children)){
        const heading=chapter.querySelector('h2');let first=true;
        for(const article of Array.from(chapter.querySelectorAll('article'))){
          const block=article.cloneNode(true) as HTMLElement;
          let headingCopy:Node|null=first&&heading?heading.cloneNode(true):null;
          if(headingCopy)page.body.appendChild(headingCopy);page.body.appendChild(block);
          if(!fits(page)){
            block.remove();if(headingCopy)headingCopy.parentNode?.removeChild(headingCopy);
            if(page.body.children.length){page=newPage();}
            headingCopy=heading?heading.cloneNode(true):null;if(headingCopy)page.body.appendChild(headingCopy);page.body.appendChild(block);
            // Unusually long bilingual records must never be silently clipped.
            if(!fits(page))throw new Error(en?'A study note exceeds the printable page area. Choose a single language or smaller selection.':'एक अध्ययन नोट पृष्ठ से बड़ा है। एक भाषा या छोटा चयन चुनें।');
          }
          first=false;
        }
      }
      pages.forEach((p,index)=>{p.number.textContent=String(index+1)+' / '+pages.length;});
      status.textContent=pages.length+(en?' pages ready':' पृष्ठ तैयार');button.disabled=false;
    };
    void (async()=>{
      try{const config=await Promise.race([getPublishedWebsiteConfig(),new Promise<null>(resolve=>window.setTimeout(()=>resolve(null),4000))]);if(config){setContact(config.header);const latestLogo=new URL(resolveSiteLogo(config),window.location.origin).href;logo.src=latestLogo;watermark.src=latestLogo;}}catch{/* Keep loaded public settings. */}
      await Promise.race([Promise.all([ready(logo),ready(watermark),doc.fonts.ready]),new Promise(resolve=>window.setTimeout(resolve,4000))]);
      if(!win.closed)paginate();
    })().catch(error=>{status.textContent=error instanceof Error?error.message:String(error);button.disabled=true;});
    win.focus();
  };

  if(refined){
    const names:Record<CapsuleEdition,[string,string]>={weekly:['7 Days','7 दिन'],monthly:['30 Days','30 दिन'],quarterly:['3 Months','3 महीने'],halfyearly:['6 Months','6 महीने'],yearly:['1 Year','1 वर्ष']};
    const label=names[edition as CapsuleEdition][en?0:1];
    const start=capsuleStart(today,edition as CapsuleEdition);
    const revisionFacts=Array.from(new Map(filtered.flatMap(linkedGK).map(q=>[q.id,q])).values());
    const chooseEdition=(next:Edition)=>{setExam('all');setCategory('all');setSearch('');setLimit(30);setCapsuleTab('notes');setSavedOnly(false);setSharedNews('');setCalendarDate('');setDate('latest');setMode('news');setEdition(next);if(onSectionChange)onSectionChange(next);};
    return <section id="affairs" className="bg-slate-50 py-3"><div className="mx-auto max-w-7xl space-y-3 px-3 sm:px-5">
      <header className="rounded-xl bg-gradient-to-r from-[#290943] via-[#4c117e] to-[#7136a1] p-4 text-white shadow-md sm:p-5">
        <p className="text-xs font-bold tracking-wider text-orange-200">KRISHAN SIR ONLINE LEARNING</p><h2 className="text-2xl font-extrabold sm:text-3xl">{en?'Current Affairs Study Centre':'करेंट अफेयर्स अध्ययन केंद्र'}</h2><p className="mt-1 text-sm text-purple-100">{label} · {start} – {today} · {en?'Competitive exam capsule':'प्रतियोगी परीक्षा कैप्सूल'}</p>
        <nav className="mt-3 flex flex-wrap gap-1.5" aria-label={en?'Study periods':'अध्ययन अवधि'}>{editions.map(e=><button key={e.key} type="button" aria-pressed={edition===e.key} onClick={()=>chooseEdition(e.key)} className={'rounded-md px-3 py-2 text-xs font-bold '+(edition===e.key?'bg-[#b94708] text-white':'bg-white/15 text-white hover:bg-white/25')}>{e.key==='daily'?(en?'Daily News':'दैनिक समाचार'):names[e.key as CapsuleEdition][en?0:1]}</button>)}</nav>
      </header>
      <div className="grid grid-cols-3 gap-2">{[[capsuleRows.length,en?'Selected topics':'चयनित विषय'],[new Set(filtered.flatMap(linkedGK).map(q=>q.id)).size,en?'Linked GK facts':'संबंधित GK तथ्य'],[revisionQuestions.length,en?'Practice questions':'अभ्यास प्रश्न']].map(([n,t])=><div key={String(t)} className="rounded-lg border border-purple-100 bg-white p-3"><strong className="text-xl text-purple-900">{n}</strong><p className="text-xs text-slate-600">{t}</p></div>)}</div>
      {newEditionAvailable&&<button type="button" onClick={()=>window.location.reload()} className="rounded-md bg-purple-100 px-3 py-2 text-sm font-bold text-purple-950">{en?'New published edition available · Refresh':'नया प्रकाशित संस्करण उपलब्ध · रीफ्रेश करें'}</button>}
      <div className="flex flex-wrap gap-1.5 rounded-lg border bg-white p-2">{(['notes','one','mcq'] as const).map((tab,i)=><button key={tab} type="button" aria-pressed={capsuleTab===tab} onClick={()=>{setCapsuleTab(tab);setLimit(30);}} className={'rounded-md px-3 py-2 text-sm font-bold '+(capsuleTab===tab?'bg-[#4c117e] text-white':'text-purple-900 hover:bg-purple-50')}>{(en?['Study Notes','One Liners','MCQs']:['अध्ययन नोट्स','एक पंक्ति','अभ्यास प्रश्न'])[i]}</button>)}<button type="button" disabled={!printableNotes.length} onClick={printNotes} className="ml-auto rounded-md border border-purple-200 px-3 py-2 text-sm font-bold text-purple-900 disabled:opacity-50">{en?'Notes PDF':'नोट्स PDF'}</button><button type="button" disabled={!filtered.length&&!pdfQuestions.length} onClick={printBooklet} className="rounded-md border border-purple-200 px-3 py-2 text-sm font-bold text-purple-900 disabled:opacity-50">{en?'Revision Booklet':'रिवीजन बुकलेट'}</button></div>
      <details className="rounded-lg border bg-white p-2 text-xs"><summary className="cursor-pointer font-bold text-purple-900">{en?'Booklet options':'बुकलेट विकल्प'}</summary><div className="mt-2 flex flex-wrap items-center gap-3"><label className="flex items-center gap-1"><input type="checkbox" checked={pdfIncludeMCQ} onChange={e=>setPdfIncludeMCQ(e.target.checked)}/>{en?'Include MCQ':'MCQ शामिल करें'}</label>{pdfIncludeMCQ&&<><label className="flex items-center gap-1"><input type="checkbox" checked={pdfIncludeGK} onChange={e=>setPdfIncludeGK(e.target.checked)}/>{en?'Add static GK':'स्थायी GK जोड़ें'}</label><label>{en?'Max questions':'अधिकतम प्रश्न'} <select className="rounded border p-1" value={pdfQuestionLimit} onChange={e=>setPdfQuestionLimit(Number(e.target.value))}>{[10,20,50,100,150,200,300].map(n=><option key={n}>{n}</option>)}</select></label></>}</div></details>
      <div className="flex flex-wrap gap-2 rounded-lg border bg-white p-2">
       <input type="search" value={search} onChange={e=>{setSearch(e.target.value);setLimit(30);}} placeholder={en?'Search study topics':'अध्ययन विषय खोजें'} className="min-w-[150px] flex-1 rounded-md border p-2 text-sm"/>
       <select aria-label={en?'Subject':'विषय'} value={category} onChange={e=>{setCategory(e.target.value);setLimit(30);}} className="rounded-md border p-2 text-sm">{categories.map(c=><option key={c[0]} value={c[0]}>{c[en?1:2]}</option>)}</select>
       <select aria-label={en?'Competitive exam':'प्रतियोगी परीक्षा'} value={exam} onChange={e=>{setExam(e.target.value);setLimit(30);}} className="rounded-md border p-2 text-sm">{['all','Teacher Recruitment','Railways','SSC','State PCS','UGC NET','Haryana CET'].map(x=><option key={x} value={x}>{x==='all'?(en?'All exams':'सभी परीक्षाएँ'):x}</option>)}</select>
      </div>
      <p className="text-xs text-slate-600">{en?'Automatically selected from available official records and linked verified GK. Exam tags are topic-based; source languages are preserved.':'उपलब्ध आधिकारिक रिकॉर्ड और सत्यापित GK से स्वतः चयन। परीक्षा टैग विषय आधारित हैं; स्रोत की मूल भाषा सुरक्षित है।'} · {filtered.length} {en?'topics':'विषय'}</p>
      {capsuleTab==='mcq'?<div className="grid gap-2 md:grid-cols-2">{revisionQuestions.slice(0,limit).map(q=><article key={q.id} className="space-y-2 rounded-lg border bg-white p-3"><h3 className="font-bold text-purple-950">{q.question[currentSourceLanguage]}</h3>{q.options.map((o,i)=><button key={i} type="button" disabled={answers[q.id]!==undefined} onClick={()=>answerPractice(q,i)} className={'block w-full rounded border p-2 text-left text-sm '+(answers[q.id]!==undefined&&i===q.correct?'border-emerald-500 bg-emerald-50':answers[q.id]===i?'border-red-400 bg-red-50':'bg-slate-50')}>{String.fromCharCode(65+i)}. {o[currentSourceLanguage]}</button>)}{answers[q.id]!==undefined&&<p className="text-sm text-slate-700">{q.explanation[currentSourceLanguage]}</p>}<a href={q.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-purple-800 underline">{q.source}</a></article>)}{!revisionQuestions.length&&<p className="text-sm">{en?'No verified linked questions yet.':'अभी संबंधित सत्यापित प्रश्न उपलब्ध नहीं हैं।'}</p>}</div>:capsuleTab==='one'?<div className="space-y-2 rounded-lg border bg-white p-3"><h3 className="font-extrabold text-purple-950">{en?'Quick revision · current events':'त्वरित पुनरावृत्ति · समसामयिक घटनाएँ'}</h3>{filtered.slice(0,limit).map(item=><div key={item.id} className="border-b border-slate-100 pb-2 text-sm"><p className="font-semibold">{item.title[sourceLanguage(item)]}</p>{hasDetails(item)&&<p className="text-slate-600">{newsSummary(item)}</p>}<a className="text-xs text-purple-800 underline" href={sourceLink(item)} target="_blank" rel="noopener noreferrer">{item.date} · {en?'Source':'स्रोत'}</a></div>)}{revisionFacts.length>0&&<><h3 className="pt-2 font-extrabold text-purple-950">{en?'Related static GK · unique facts':'संबंधित स्थायी GK · बिना दोहराव'}</h3>{revisionFacts.slice(0,limit).map(q=><p key={q.id} className="border-b border-slate-100 pb-2 text-sm">{q.explanation[currentSourceLanguage]} <a href={q.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-purple-800 underline">{en?'Source':'स्रोत'}</a></p>)}</>}</div>:<div className="space-y-2">{filtered.slice(0,limit).map((item,index)=>{
       const lang=sourceLanguage(item),facts=linkedGK(item),showChapter=index===0||filtered[index-1].category!==item.category;
       return <React.Fragment key={item.id}>{showChapter&&<h3 className="border-b border-purple-200 pb-1 pt-2 font-extrabold text-purple-950">{categories.find(c=>c[0]===item.category)?.[en?1:2]||item.category}</h3>}<article lang={lang} className="space-y-2 rounded-lg border border-purple-100 bg-white p-3 shadow-sm"><div className="flex flex-wrap items-center justify-between gap-1 text-xs text-slate-500"><span>{item.date} · {item.source}</span><button type="button" aria-label={en?'Save topic':'विषय सहेजें'} onClick={()=>toggleSaved('savedNews',item.id)} className="text-purple-900"><Bookmark className="h-4 w-4" fill={savedNewsIds.has(item.id)?'currentColor':'none'}/></button></div><h4 className="font-extrabold text-[#42116c]">{item.title[lang]}</h4>
       {capsuleTab==='notes'&&hasDetails(item)&&<><h5 className="text-xs font-bold text-orange-800">{en?'Current context':'समसामयिक संदर्भ'}</h5><p className="text-sm leading-relaxed text-slate-700">{newsSummary(item)}</p></>}
       {facts.length>0&&<><h5 className="text-xs font-bold text-purple-900">{en?'Related verified GK':'संबंधित सत्यापित GK'}</h5><ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">{facts.map(q=><li key={q.id}>{q.explanation[currentSourceLanguage]} <a href={q.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-purple-800 underline">{en?'Source':'स्रोत'}</a></li>)}</ul></>}
       {capsuleTab==='notes'&&!item.automatic&&<p className="rounded bg-purple-50 p-2 text-sm text-purple-950">{item.relevance[lang]}</p>}
       <div className="flex flex-wrap items-center gap-2 text-xs"><span className="text-slate-600">{examTags(item).join(' · ')}</span><a className="ml-auto font-bold text-purple-900 underline" href={sourceLink(item)} target="_blank" rel="noopener noreferrer">{en?'Official source':'मूल स्रोत'}</a></div></article></React.Fragment>;
      })}{!filtered.length&&<p className="rounded border bg-white p-4 text-sm">{en?'No qualifying verified study topics in this selection.':'इस चयन में योग्य सत्यापित अध्ययन विषय उपलब्ध नहीं हैं।'}</p>}</div>}
      {(capsuleTab==='mcq'?revisionQuestions.length:capsuleTab==='one'?Math.max(filtered.length,revisionFacts.length):filtered.length)>limit&&<button type="button" onClick={()=>setLimit(v=>v+30)} className="mx-auto block rounded-md bg-[#b94708] px-4 py-2 text-sm font-bold text-white">{en?'Load more':'और देखें'}</button>}
    </div></section>;
  }

  return (
    <section id="affairs" className="py-2 sm:py-3 scroll-mt-24 bg-slate-50 border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-3 sm:px-5 lg:px-6">
        {newEditionAvailable&&<div role="status" className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-900"><span>{en?'New news records are available. Refresh to load the latest published edition.':'नए समाचार उपलब्ध हैं। नवीनतम प्रकाशित संस्करण देखने के लिए रीफ्रेश करें।'}</span><button type="button" onClick={()=>window.location.reload()} className="rounded-md bg-sky-900 px-3 py-2 font-bold text-white">{en?'Load latest':'नवीनतम देखें'}</button></div>}
        {mode==='news'&&<div className="relative mb-3 overflow-hidden rounded-xl bg-gradient-to-r from-[#290943] via-[#4c117e] to-[#7136a1] p-4 text-white shadow-md sm:p-6">
          <Globe aria-hidden="true" className="pointer-events-none absolute -right-5 -top-12 h-56 w-56 text-white/10"/>
          <div className="relative"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-orange-200">Krishan Sir Online Learning</p><h2 className="mt-1 text-2xl font-extrabold sm:text-4xl">{en?'Current Affairs':'करेंट अफेयर्स'} <span className="text-orange-300">360°</span></h2><p className="mt-1 text-xs text-purple-100 sm:text-sm">{en?'Daily News • General Awareness • Exam Preparation':'दैनिक समाचार • सामान्य ज्ञान • प्रतियोगी परीक्षा तैयारी'}</p></div>
        </div>}
        {!isGK&&<div className="mb-2 rounded-lg border border-[#dfd2ef] bg-[#4c117e] px-3 py-2">
            {!isGK&&<div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-sky-100"><strong className="text-white">{periodLabel(today,'daily',en)}</strong><span>{en?'Daily edition':'दैनिक संस्करण'}: <b className="text-white">{morningCount}</b></span><span>{en?'Today':'आज'}: <b className="text-white">{todayVisibleCount}</b></span><span className={automationStatus.status==='failure'?'text-amber-200':'text-sky-100'}>{automationStatus.status==='failure'?(en?'Latest attempt failed':'अंतिम प्रयास विफल'):(en?'Last successful collection':'अंतिम सफल संग्रह')}: {formatAutomationTime(automationStatus.lastSuccessfulAt,en?'en-IN':'hi-IN')} IST</span></div>}</div>}
        <div className="mb-2 grid grid-cols-2 gap-1 rounded-lg border border-sky-100 bg-white p-1 sm:grid-cols-3 lg:grid-cols-6" role="group" aria-label={en?'Study mode':'अध्ययन विकल्प'}>
          {modes.map(m=><button key={m.key} type="button" aria-pressed={mode===m.key} onClick={()=>chooseMode(m.key)} className={`min-h-11 min-w-0 rounded-md px-2 text-xs sm:text-sm font-bold ${mode===m.key?'bg-[#4c117e] text-white':'text-slate-700 hover:bg-sky-50'}`}>{en?m.en:m.hi}</button>)}
        </div>
        {mode==='news'&&edition==='daily'&&<nav aria-label={en?'Exam study periods':'परीक्षा अध्ययन अवधि'} className="mb-2 flex flex-wrap items-center gap-1.5 rounded-lg border border-purple-100 bg-white p-2"><strong className="mr-1 text-xs text-purple-950">{en?'Exam Study Capsules':'परीक्षा अध्ययन कैप्सूल'}</strong>{editions.filter(e=>e.key!=='daily').map((e,i)=><button key={e.key} type="button" onClick={()=>{setEdition(e.key);setDate('latest');setCategory('all');setSearch('');setSharedNews('');setCalendarDate('');setLimit(30);if(onSectionChange)onSectionChange(e.key);}} className="rounded-md bg-purple-50 px-3 py-2 text-xs font-bold text-purple-950 hover:bg-purple-100">{(en?['7 Days','30 Days','3 Months','6 Months','1 Year']:['7 दिन','30 दिन','3 महीने','6 महीने','1 वर्ष'])[i]}</button>)}</nav>}
        {dailyQuizActive&&<div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-sky-200 bg-white p-2 text-sm"><strong className="text-sky-900">{en?'Daily edition quiz · Today and yesterday':'दैनिक संस्करण क्विज · आज और कल'}</strong><button type="button" onClick={()=>chooseMode('news')} className="rounded-md border px-3 py-2 text-xs font-bold">{en?'Back to news':'समाचार पर लौटें'}</button></div>}
        {isGK&&!activeQuiz&&<div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
          <button type="button" aria-pressed={savedOnly} onClick={showSaved} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 font-bold ${savedOnly?'bg-sky-900 text-white':'bg-sky-50 text-sky-900'}`}><Bookmark aria-hidden="true" className="h-4 w-4" fill={savedOnly?'currentColor':'none'}/>{en?'Saved':'सहेजे हुए'} ({isGK?progress.savedQuestions.length:progress.savedNews.length})</button>
          {interactivePractice&&<button type="button" aria-pressed={!!mistakeSession} onClick={showMistakes} className={`inline-flex min-h-9 items-center rounded-lg px-3 font-bold ${mistakeSession?'bg-rose-800 text-white':'bg-rose-50 text-rose-800'}`}>{en?'Mistake notebook':'गलत प्रश्नों की कॉपी'} ({availableMistakes})</button>}
          {interactivePractice&&<details className="min-w-0 flex-1"><summary className="cursor-pointer font-semibold text-sky-900">{en?'My study progress':'मेरी अध्ययन प्रगति'}</summary><div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-slate-600"><span>{en?'Read':'पढ़े'}: {progress.readNews.length}</span><span>{en?'Practised':'अभ्यास'}: {attemptCount}</span><span>{en?'Latest correct':'अंतिम सही'}: {correctCount}/{attemptCount}</span><span>{en?'Latest accuracy':'अंतिम शुद्धता'}: {attemptCount?Math.round(correctCount*100/attemptCount):0}%</span></div><p className="mt-1 text-slate-500">{en?'Saved on this browser only; shared-device users share this record. No account sync.':'केवल इस ब्राउज़र में सुरक्षित; साझा डिवाइस पर रिकॉर्ड भी साझा है। खाते से सिंक नहीं होता।'}</p></details>}
          {interactivePractice&&<div className="w-full rounded-lg border border-sky-100 bg-white p-2"><div className="flex flex-wrap items-center justify-between gap-2"><span className="font-bold text-sky-900">{en?'Daily question target':'दैनिक प्रश्न लक्ष्य'} · {dailyCount}/{progress.dailyTarget}</span><label className="flex items-center gap-1 text-slate-600">{en?'Target':'लक्ष्य'} <select value={progress.dailyTarget} onChange={e=>setProgress(prev=>({...prev,dailyTarget:Number(e.target.value)}))} className="rounded border border-slate-300 bg-white px-2 py-1.5">{dailyTargets.map(n=><option key={n} value={n}>{n}</option>)}</select></label></div><progress aria-label={en?'Daily question target progress':'दैनिक प्रश्न लक्ष्य प्रगति'} value={Math.min(dailyCount,progress.dailyTarget)} max={progress.dailyTarget} className="mt-2 h-2 w-full accent-sky-900"/><p className="mt-1 text-slate-600">{dailyCount>=progress.dailyTarget?(en?'Daily target completed!':'दैनिक लक्ष्य पूरा हुआ!'):(en?'Unique questions answered today · India time':'आज हल किए अलग-अलग प्रश्न · भारतीय समय')}</p></div>}
          {mistakeSession&&<p className="w-full text-rose-800">{en?'Review the questions that were wrong when you opened this notebook. Correct answers clear them from the next review.':'इस कॉपी को खोलते समय गलत रहे प्रश्नों का अभ्यास करें। सही उत्तर देने पर अगली समीक्षा से हटेंगे।'}</p>}
          {savedOnly&&<p className="w-full text-slate-500">{en?'Saved items matching this study mode, language and filters.':'इस अध्ययन विकल्प, भाषा और फ़िल्टर में उपलब्ध सहेजी सामग्री।'}</p>}
          {storageUnavailable&&<p role="status" className="w-full text-amber-800">{en?'Browser storage unavailable; changes may be lost after leaving this page.':'ब्राउज़र स्टोरेज उपलब्ध नहीं; पेज छोड़ने पर बदलाव खो सकते हैं।'}</p>}
        </div>}
        {isGK&&!activeQuiz && <p className="text-xs font-bold text-slate-600 mb-3">{activeCount} {en?'available study questions':'उपलब्ध अध्ययन प्रश्न'}</p>}
        {!activeQuiz&&<div className="bg-white rounded-xl border border-slate-200 p-2 sm:p-2.5 mb-3 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {!isGK&&<select aria-label={en?'Edition':'संस्करण'} value={edition} onChange={e=>{const next=e.target.value as Edition;if(onSectionChange&&mode==='news'){onSectionChange(next);return;}clearShared();setCalendarDate('');setEdition(next);setDate('latest');setCategory('all');setLimit(30);}} className="h-11 min-w-0 rounded-md border border-slate-300 bg-white px-2 text-sm font-semibold text-sky-900">{editions.map(e=><option key={e.key} value={e.key}>{e.key==='daily'?(en?'Daily News':'दैनिक समाचार'):({weekly:en?'7 Days':'7 दिन',monthly:en?'30 Days':'30 दिन',quarterly:en?'3 Months':'3 महीने',halfyearly:en?'6 Months':'6 महीने',yearly:en?'1 Year':'1 वर्ष'}[e.key])}</option>)}</select>}
            <label className="relative min-w-[130px] flex-1"><Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"/><input type="search" aria-label={isGK?(en?'Search questions':'प्रश्न खोजें'):(en?'Search current affairs':'समाचार खोजें')} value={search} onChange={e=>{setSearch(e.target.value);setLimit(30);}} placeholder={isGK?(en?'Search questions…':'प्रश्न खोजें…'):(en?'Search selected period…':'चुनी अवधि में खोजें…')} className="h-11 w-full rounded-md border border-slate-300 pl-9 pr-3 text-sm"/></label>
            {!isGK && <select aria-label={en ? 'Select period' : 'अवधि चुनें'} value={date!=='latest'&&date!=='all'&&date!=='recent'&&!periods.includes(date)?'latest':date} onChange={e => {clearShared();setSearchArchive(false);setCalendarDate('');setDate(e.target.value);setCategory('all');setLimit(30);}} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="latest">{edition==='daily'?(en?'Today’s daily edition':'आज का दैनिक संस्करण'):(en?'Latest available edition':'नवीनतम उपलब्ध संस्करण')}</option>
              <option value="recent">{en?'Last 7 days':'पिछले 7 दिन'}</option>
              <option value="all">{en?'Full archive':'पूरा संग्रह'}</option>
              {periods.map(p => <option key={p} value={p}>{periodLabel(p,edition,en)}</option>)}
            </select>}
            {interactivePractice && <select aria-label={en?'Select exam':'परीक्षा चुनें'} value={exam} onChange={e=>{setExam(e.target.value);setQuiz(null);setLimit(30);}} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">{['all','HSSC','HPSC','CET','HTET','SSC','UPSC'].map(x=><option key={x} value={x}>{x==='all'?(en?'All exams':'सभी परीक्षाएँ'):x}</option>)}</select>}
            {!isGK&&<><button type="button" title={en?'Saved news':'सहेजे समाचार'} aria-label={en?'Saved news':'सहेजे समाचार'} aria-pressed={savedOnly} onClick={()=>{setUnreadOnly(false);showSaved();}} className={`inline-flex h-11 items-center gap-1 rounded-md border px-2 text-xs font-semibold ${savedOnly?'bg-sky-900 text-white':'border-slate-300 text-sky-900'}`}><Bookmark className="h-4 w-4" fill={savedOnly?'currentColor':'none'}/>{progress.savedNews.length}</button><button type="button" aria-label={en?'More filters':'अधिक फ़िल्टर'} aria-expanded={filtersOpen} onClick={()=>setFiltersOpen(v=>!v)} className="grid h-11 w-11 place-items-center rounded-md border border-slate-300 text-sky-900"><SlidersHorizontal className="h-4 w-4"/></button><button type="button" aria-label={en?'Refresh':'रीफ्रेश'} onClick={()=>window.location.reload()} className="grid h-11 w-11 place-items-center rounded-md border border-slate-300 text-sky-900"><RefreshCw className="h-4 w-4"/></button></>}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {categories.filter(([key])=>key==='all'||key===category||(counts.get(key)||0)>0).slice(0,8).map(([key,english,hindi])=><button key={key} type="button" aria-pressed={category===key} onClick={()=>{setCategory(key);setLimit(30);}} className={`rounded-md px-2.5 min-h-9 text-xs font-semibold ${category===key?'bg-[#b94708] text-white':'bg-slate-100 text-slate-700 hover:bg-sky-100'}`}>{en?english:hindi} ({key==='all'?activeCount:counts.get(key)||0})</button>)}
            <select aria-label={en?'All topics':'सभी विषय'} value={category} onChange={e=>{setCategory(e.target.value);setLimit(30);}} className="h-9 max-w-full rounded-md border border-slate-300 bg-white px-2 text-xs text-sky-900">{categories.filter(([key])=>key==='all'||key===category||(counts.get(key)||0)>0).map(([key,english,hindi])=><option key={key} value={key}>{key==='all'?(en?'All topics / More':'सभी विषय / अधिक'):en?english:hindi} ({key==='all'?activeCount:counts.get(key)||0})</option>)}</select>
          </div>
          {!isGK&&(filtersOpen||!!calendarDate||!!sharedNews)&&<div className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs">
            <div className="flex flex-wrap items-center gap-3"><button type="button" onClick={()=>{chooseCalendarDate(today);setSearchArchive(false);}} className="font-semibold text-sky-800 underline">{en?'Today only':'केवल आज'}</button><label className="flex items-center gap-1.5"><input type="checkbox" checked={searchArchive} onChange={e=>{setSearchArchive(e.target.checked);if(e.target.checked){clearShared();setCalendarDate('');setCategory('all');}setLimit(30);}}/>{en?'Search full archive':'पूरे संग्रह में खोजें'}</label><label className="flex items-center gap-1.5"><input type="checkbox" checked={unreadOnly} onChange={e=>{setUnreadOnly(e.target.checked);setLimit(30);}}/>{en?'Unread only':'केवल अपठित'}</label><label className="flex items-center gap-1.5"><input type="checkbox" checked={reviewedOnly} onChange={e=>{setReviewedOnly(e.target.checked);setLimit(30);}}/>{en?'Reviewed summaries only':'केवल समीक्षित सारांश'}</label></div>
            <div className="mt-2 flex flex-wrap items-center gap-2"><Languages aria-hidden="true" className="h-4 w-4 text-sky-800"/><select aria-label={en?'News language display':'समाचार भाषा प्रदर्शन'} value={bilingual?'both':allSourceLanguages?'all':'preferred'} onChange={e=>{setBilingual(e.target.value==='both');setAllSourceLanguages(e.target.value!=='preferred');setLimit(30);}} className="min-h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm"><option value="all">{en?'All official languages':'सभी आधिकारिक भाषाएँ'}</option><option value="preferred">{en?'Selected website language':'वेबसाइट की चयनित भाषा'}</option><option value="both">{en?'Verified bilingual':'सत्यापित द्विभाषी'}</option></select><label className="flex items-center gap-2"><input type="checkbox" checked={detailOnly} onChange={e=>{setDetailOnly(e.target.checked);setLimit(30);}}/>{en?'With details only':'केवल विवरण सहित'}</label></div>
            <div className="mt-2 flex flex-wrap items-center gap-2"><label className="flex min-w-0 flex-wrap items-center gap-2 font-semibold text-sky-900"><Calendar aria-hidden="true" className="h-4 w-4"/>{en?'Exact news date':'समाचार की तारीख'}<input type="date" value={calendarDate} min={dates[dates.length-1]} max={today} onChange={e=>chooseCalendarDate(e.target.value)} className="min-h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-800"/></label>{calendarDate&&<button type="button" onClick={()=>chooseCalendarDate('')} className="font-semibold text-sky-800 underline">{en?'Clear date':'तारीख हटाएँ'}</button>}{sharedNews&&<button type="button" onClick={()=>{clearShared();setLimit(30);}} className="font-semibold text-sky-800 underline">{en?'Show all news on this date':'इस तारीख के सभी समाचार'}</button>}</div></div>}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600"><span aria-live="polite">{isGK?visibleGK.length:filtered.length} {en?(isGK?'matching questions':'matching updates'):(isGK?'मिलते प्रश्न':'मिलते समाचार')}</span><button type="button" className="font-semibold text-sky-800 underline" onClick={()=>{setSavedOnly(false);setUnreadOnly(false);setReviewedOnly(false);setSearchArchive(false);setFiltersOpen(false);setMistakeSession(null);clearShared();setCalendarDate('');setCategory('all');setSearch('');setDate('latest');setDetailOnly(false);setExam('all');setPracticeKind('all');setPracticeDate('all');setQuiz(null);setLimit(30);}}>{en?'Reset filters':'फ़िल्टर रीसेट'}</button></div>
        </div>}
        {isGK ? <div className="space-y-3">
          {interactivePractice&&!activeQuiz && <div className="flex flex-wrap gap-2 items-center bg-white border rounded-lg p-3 text-xs">
            <label htmlFor="ksol-practice-kind" className="font-bold">{en?'Question bank':'प्रश्न संग्रह'}</label>
            <select id="ksol-practice-kind" value={practiceKind} onChange={e=>{setPracticeKind(e.target.value as 'all'|'static'|'current');setLimit(30);}} className="rounded border p-1.5">
              <option value="all">{en?'All practice':'सभी अभ्यास'}</option>
              <option value="static">{en?'Static GK':'स्थायी सामान्य ज्ञान'}</option>
              <option value="current">{en?'Current affairs — source practice':'करेंट अफेयर्स — स्रोत आधारित अभ्यास'}</option>
            </select>
            {exam!=='all'&&practiceKind!=='static'&&<label className="w-full flex items-start gap-2 text-slate-600"><input type="checkbox" checked={includeGeneralCurrent} onChange={e=>{setIncludeGeneralCurrent(e.target.checked);setQuiz(null);setLimit(30);}}/>{en?'Include general current affairs practice (not individually mapped to this exam)':'सामान्य करेंट अफेयर्स अभ्यास भी शामिल करें (इस परीक्षा के लिए अलग से सत्यापित वर्गीकरण नहीं)'}</label>}
            <span>{periodPractice.length} / {sourcePractice.length} {en?'source questions':'स्रोत आधारित प्रश्न'}</span>
            {practiceKind!=='static'&&<div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="flex flex-col gap-1"><span className="font-semibold">{en?'Current affairs practice edition':'करेंट अफेयर्स अभ्यास संस्करण'}</span>
              <select value={practiceEdition} onChange={e=>{setPracticeEdition(e.target.value as Edition);setPracticeDate('latest');setLimit(30);}} className="rounded border bg-white p-2">{editions.map(e=><option key={e.key} value={e.key}>{en?e.en:e.hi}</option>)}</select></label>
              <label className="flex flex-col gap-1"><span className="font-semibold">{en?'Practice period':'अभ्यास अवधि'}</span>
              <select value={practiceDate!=='latest'&&practiceDate!=='all'&&!practicePeriods.includes(practiceDate)?'latest':practiceDate} onChange={e=>{setPracticeDate(e.target.value);setLimit(30);}} className="rounded border bg-white p-2"><option value="latest">{en?'Latest available':'नवीनतम उपलब्ध'}</option><option value="all">{en?'All periods':'सभी अवधियाँ'}</option>{practicePeriods.map(p=><option key={p} value={p}>{periodLabel(p,practiceEdition,en)}</option>)}</select></label>
              <p className="sm:col-span-2 text-slate-500">{en?'Period filter applies to dated current affairs questions only. Static GK is not date-bound.':'अवधि केवल दिनांकित करेंट अफेयर्स प्रश्नों पर लागू होती है। स्थायी सामान्य ज्ञान पर नहीं।'}</p>
            </div>}
          </div>}
          {interactivePractice&&!activeQuiz&&<div className="flex flex-wrap items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3">
            <div className="flex-1 min-w-[160px]"><h3 className="font-bold text-sky-900">{en?'Quick revision quiz':'त्वरित रिवीजन क्विज'}</h3><p className="text-xs text-slate-600">{en?'One question at a time from your current filters. No official exam result is recorded.':'चुने गए प्रश्न संग्रह से एक-एक प्रश्न। कोई आधिकारिक परीक्षा परिणाम दर्ज नहीं होगा।'}</p></div>
            <label className="text-sm">{en?'Questions':'प्रश्न'} <select className="border rounded p-2 bg-white" value={quizSize} onChange={e=>setQuizSize(Number(e.target.value))}>{[10,20,40,50].map(n=><option key={n} value={n}>{n}</option>)}</select></label>
            <button type="button" disabled={!visibleGK.length} onClick={startQuiz} className="rounded-lg bg-sky-900 text-white px-4 py-2 font-bold text-sm disabled:opacity-50">{en?'Start quiz':'क्विज शुरू करें'} ({Math.min(visibleGK.length,quizSize)})</button>
          </div>}
          {activeQuiz&&quizQuestion&&<section className="rounded-xl border border-sky-200 bg-white p-4 space-y-3" aria-label={en?'Revision quiz':'रिवीजन क्विज'}>
            <div className="flex justify-between items-center"><span className="font-bold text-sky-900">{en?'Revision quiz':'रिवीजन क्विज'}</span><button className="text-xs underline text-slate-600" type="button" onClick={exitQuiz}>{en?'Exit quiz':'क्विज बंद करें'}</button></div>
            {activeQuiz.finished?<div className="space-y-3">
              <h3 className="text-2xl font-extrabold text-sky-900">{quizCorrect} / {activeQuiz.questions.length}</h3>
              <p className="text-sm">{en?'Correct answers':'सही उत्तर'} · {Math.round(100*quizCorrect/activeQuiz.questions.length)}% · {en?'Unanswered: ':'अनुत्तरित: '}{activeQuiz.questions.filter(q=>activeQuiz.responses[q.id]===undefined).length}</p>
              <button type="button" className="bg-sky-900 text-white rounded-lg px-4 py-2 text-sm font-bold" onClick={exitQuiz}>{en?'Return to practice':'अभ्यास पर लौटें'}</button>
              <details className="border rounded-lg p-3"><summary className="font-bold text-sm cursor-pointer">{en?'Review answers':'उत्तर समीक्षा'}</summary>{activeQuiz.questions.map((q,i)=><article key={q.id} className="border-t pt-3 mt-3 text-sm"><p className="font-bold">{i+1}. {en?q.question.en:q.question.hi}</p><p>{en?'Your answer: ':'आपका उत्तर: '}{activeQuiz.responses[q.id]===undefined?(en?'Not answered':'अनुत्तरित'):(en?q.options[activeQuiz.responses[q.id]].en:q.options[activeQuiz.responses[q.id]].hi)}</p><p className="text-emerald-800">{en?'Correct: ':'सही: '}{en?q.options[q.correct].en:q.options[q.correct].hi}</p><p>{en?q.explanation.en:q.explanation.hi}</p><a className="underline text-sky-800 text-xs" href={q.sourceUrl} target="_blank" rel="noopener noreferrer">{q.source}</a></article>)}</details>
            </div>:<>
              <p className="text-xs font-bold text-slate-600">{en?'Question':'प्रश्न'} {activeQuiz.index+1} / {activeQuiz.questions.length} · {Object.keys(activeQuiz.responses).length} {en?'answered':'उत्तर दिए'}</p>
              <progress className="w-full h-2 accent-sky-900" value={activeQuiz.index+1} max={activeQuiz.questions.length}/>
              <h3 className="font-bold">{en?quizQuestion.question.en:quizQuestion.question.hi}</h3>
              <div className="space-y-2">{quizQuestion.options.map((o,i)=><button type="button" key={i} aria-pressed={activeQuiz.responses[quizQuestion.id]===i} onClick={()=>setQuiz(prev=>prev?{...prev,responses:{...prev.responses,[quizQuestion.id]:i}}:prev)} className={`w-full text-left text-sm p-3 border rounded-lg ${activeQuiz.responses[quizQuestion.id]===i?'bg-sky-100 border-sky-600':'bg-white border-slate-200'}`}>{String.fromCharCode(65+i)}. {en?o.en:o.hi}</button>)}</div>
              <div className="flex justify-between gap-2"><button type="button" disabled={activeQuiz.index===0} onClick={()=>setQuiz(prev=>prev?{...prev,index:Math.max(0,prev.index-1)}:prev)} className="border rounded-lg px-3 py-2 text-sm disabled:opacity-40">{en?'Previous':'पिछला'}</button><button type="button" onClick={nextQuiz} className="bg-sky-900 text-white rounded-lg px-4 py-2 text-sm font-bold">{activeQuiz.index===activeQuiz.questions.length-1?(en?'Finish quiz':'क्विज समाप्त करें'):(en?'Next':'अगला')}</button></div>
            </>}
          </section>}
          {!activeQuiz&&<>
          {interactivePractice && <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-white border rounded-lg p-3"><span>{en?'Correct / answered':'सही / उत्तर दिए'}: {visibleGK.filter(x=>answers[x.id]===x.correct).length} / {visibleGK.filter(x=>answers[x.id]!==undefined).length}</span><button type="button" className="text-sky-800 font-bold underline" onClick={()=>setAnswers({})}>{en?'Reset practice':'फिर अभ्यास करें'}</button></div>}
          {!visibleGK.length && <p className="text-sm text-slate-600 bg-white p-4 rounded-lg border">{en?'No questions in this selection yet.':'इस चयन में अभी प्रश्न उपलब्ध नहीं हैं।'}</p>}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {visibleGK.slice(0,limit).map(item=><article key={item.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between gap-2"><span className="text-xs font-bold text-sky-800">{categories.find(c=>c[0]===item.category)?.[en?1:2]||item.category}</span><button type="button" aria-label={savedQuestionIds.has(item.id)?(en?'Remove saved question':'सहेजा प्रश्न हटाएँ'):(en?'Save question':'प्रश्न सहेजें')} aria-pressed={savedQuestionIds.has(item.id)} onClick={()=>toggleSaved('savedQuestions',item.id)} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sky-800 hover:bg-sky-50"><Bookmark aria-hidden="true" className="h-4 w-4" fill={savedQuestionIds.has(item.id)?'currentColor':'none'}/></button></div>
            {'automatic' in item && <p className="text-[11px] text-sky-800 font-semibold">{en?'Official source practice · ':'सरकारी स्रोत अभ्यास · '}{item.date}</p>}
            {mode!=='one' && <h3 className="font-bold text-sm">{en?item.question.en:item.question.hi}</h3>}
            {interactivePractice ? <div className="space-y-1.5">{item.options.map((o,i)=><button type="button" key={i} disabled={answers[item.id]!==undefined} onClick={()=>answerPractice(item,i)} className={`block w-full text-left text-sm rounded-lg border p-2 ${answers[item.id]!==undefined&&i===item.correct?'bg-emerald-50 border-emerald-500':answers[item.id]===i?'bg-rose-50 border-rose-400':'bg-slate-50 border-slate-200'}`}>{String.fromCharCode(65+i)}. {en?o.en:o.hi}</button>)}{answers[item.id]!==undefined&&<p className="text-xs font-bold">{answers[item.id]===item.correct?(en?'Correct':'सही उत्तर'):(en?'Incorrect':'गलत उत्तर')}</p>}</div>:null}
            {(!interactivePractice||answers[item.id]!==undefined)&&<><p className="text-sm text-slate-700">{en?item.explanation.en:item.explanation.hi}</p><a className="text-xs text-sky-800 underline" href={item.sourceUrl} target="_blank" rel="noopener noreferrer">{item.source}</a></>}
            {interactivePractice&&<p className="text-xs text-slate-500">{'automatic' in item?(en?'General current affairs practice':'सामान्य करेंट अफेयर्स अभ्यास'):item.exams.join(' · ')}</p>}
          </article>)}
          </div>
          {visibleGK.length>limit&&<button type="button" onClick={()=>setLimit(v=>v+30)} className="block mx-auto bg-sky-900 text-white text-sm font-bold rounded-lg px-4 py-2">{en?'Load more':'और देखें'}</button>}
          </>}
        </div> : <>
        {mode==='news'&&personalTopics.length>0&&<details className="mb-2 text-xs text-slate-600"><summary className="cursor-pointer font-semibold text-sky-900">{en?'Your most-read topics (this browser)':'आपके सर्वाधिक पढ़े विषय (इस ब्राउज़र में)'}</summary><div className="mt-1 flex flex-wrap gap-2">{personalTopics.map(([key,count])=><button key={key} type="button" onClick={()=>{setCategory(key);setLimit(30);}} className="rounded-md border bg-white px-2 py-1.5">{categories.find(c=>c[0]===key)?.[en?1:2]||key} · {count}</button>)}</div></details>}
        {mode==='notes' && <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 mb-3 space-y-2"><h3 className="font-bold text-sky-900">{en?'Smart Revision PDF':'स्मार्ट रिवीजन PDF'}</h3><p className="text-xs text-slate-600">{en?'A4 cover, contents, topic-wise notes, source links and optional MCQ with a separate answer key. Uses all matching news, not only visible cards.':'A4 कवर, अनुक्रमणिका, विषयवार नोट्स, स्रोत लिंक और वैकल्पिक MCQ की अलग उत्तरमाला। सभी चयनित समाचार शामिल होंगे।'}</p><div className="flex flex-wrap items-center gap-3 text-xs"><label className="flex items-center gap-1.5"><input type="checkbox" checked={pdfIncludeMCQ} onChange={e=>setPdfIncludeMCQ(e.target.checked)}/>{en?'Include MCQ':'MCQ शामिल करें'}</label>{pdfIncludeMCQ&&<><label className="flex items-center gap-1.5"><input type="checkbox" checked={pdfIncludeGK} onChange={e=>setPdfIncludeGK(e.target.checked)}/>{en?'Add static GK':'स्थायी GK जोड़ें'}</label><label className="flex items-center gap-1.5">{en?'Max questions':'अधिकतम प्रश्न'} <select value={pdfQuestionLimit} onChange={e=>setPdfQuestionLimit(Number(e.target.value))} className="rounded border bg-white p-1.5">{[10,20,50,100,150,200,300].map(n=><option key={n} value={n}>{n}</option>)}</select></label></>}</div><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-semibold">{filtered.length} {en?'news':'समाचार'} · {pdfQuestions.length} MCQ{pdfIncludeMCQ?' / '+bookletQuestions.length:''}</span><button type="button" disabled={!filtered.length&&!pdfQuestions.length} onClick={printBooklet} className="bg-sky-900 text-white font-bold text-xs px-3 py-2 rounded-lg disabled:opacity-50">{en?'Print / Save PDF':'प्रिंट / PDF'}</button></div></div>}
        {mode==='notes' && <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 mb-3 space-y-2"><h3 className="font-bold text-sky-900">{en?'Current Affairs Notes PDF':'करेंट अफेयर्स नोट्स PDF'}</h3><p className="text-xs text-slate-600">{en?'Clean A4 topic-wise study notes only. Includes selected current affairs with verified details, without references, MCQs or unrelated static GK.':'साफ A4 विषयवार अध्ययन नोट्स। केवल सत्यापित विवरण वाली चयनित समसामयिक घटनाएँ; संदर्भ, MCQ या असंबंधित स्थायी GK नहीं।'}</p><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-semibold">{printableNotes.length} {en?'study notes':'अध्ययन नोट्स'}</span><button type="button" disabled={!printableNotes.length} onClick={printNotes} className="bg-sky-900 text-white font-bold text-xs px-3 py-2 rounded-lg disabled:opacity-50">{en?'Print / Save PDF':'प्रिंट / PDF'}</button></div></div>}
        {(['quarterly','halfyearly','yearly'] as Edition[]).includes(edition) && <p className="text-xs text-slate-600 mb-2">{en ? 'Calendar-period compilation within the rolling one-year archive. Earlier dates without archived news are not yet covered.' : 'पिछले एक वर्ष के संग्रह में उपलब्ध कैलेंडर अवधि के समाचार। जिन तारीखों का संग्रह नहीं है, वे अभी शामिल नहीं हैं।'}</p>}
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-lg font-extrabold text-[#12396f]">{en?'Current affairs':'करेंट अफेयर्स'}</h3><p className="text-xs text-slate-600">{searchArchive&&search.trim()?(en?'Full archive search':'पूरे संग्रह में खोज'):calendarDate?periodLabel(calendarDate,'daily',en):morningEdition?periodLabel(today,'daily',en):date==='recent'?(en?'Last 7 days':'पिछले 7 दिन'):date==='all'?(en?'Full archive':'पूरा संग्रह'):activePeriod?periodLabel(activePeriod,edition,en):''} · {filtered.length} {en?'updates':'समाचार'}</p></div><div className="flex flex-wrap items-center gap-2">{mode==='news'&&!newsroom&&<button type="button" disabled={!dailyQuizQuestions.length} title={en?'Questions from the daily edition':'दैनिक संस्करण के प्रश्न'} onClick={launchDailyQuiz} className="min-h-10 rounded-md bg-[#087f8c] px-3 text-xs font-bold text-white disabled:opacity-50">{en?'Daily quiz':'दैनिक क्विज'} ({Math.min(20,dailyQuizQuestions.length)})</button>}<div className="flex rounded-md border border-slate-200 bg-white p-0.5"><button type="button" aria-label={en?'Grid view':'ग्रिड दृश्य'} aria-pressed={viewMode==='grid'} onClick={()=>setViewMode('grid')} className={`grid h-10 w-10 place-items-center rounded ${viewMode==='grid'?'bg-sky-900 text-white':'text-sky-900'}`}><LayoutGrid className="h-4 w-4"/></button><button type="button" aria-label={en?'List view':'सूची दृश्य'} aria-pressed={viewMode==='list'} onClick={()=>setViewMode('list')} className={`grid h-10 w-10 place-items-center rounded ${viewMode==='list'?'bg-sky-900 text-white':'text-sky-900'}`}><List className="h-4 w-4"/></button></div></div></div>
        {featured.length>0&&<div className="mb-4 space-y-2">
          <article className="grid gap-3 rounded-xl border border-purple-100 bg-white p-2 shadow-md sm:grid-cols-[1fr_1.1fr] sm:p-3">
            {storyVisual(featured[0],true)}
            <div className="flex min-w-0 flex-col justify-start gap-2 p-2 sm:p-3" lang={sourceLanguage(featured[0])}><p className="text-[10px] font-extrabold uppercase tracking-wider text-orange-800">{en?'Featured story':'प्रमुख समाचार'} · {periodLabel(featured[0].date,'daily',en)}</p><h3 className="text-xl font-extrabold leading-snug text-[#42116c] sm:text-2xl"><button type="button" onClick={()=>openReader(featured[0].id)} className="text-left hover:underline">{featured[0].title[sourceLanguage(featured[0])]}</button></h3><p className="text-sm leading-7 text-slate-700 sm:text-base">{newsSummary(featured[0])}</p>{!featured[0].automatic&&<p className="rounded-md bg-purple-50 px-3 py-2 text-sm leading-relaxed text-purple-950"><strong>{en?'Exam relevance: ':'परीक्षा उपयोगिता: '}</strong>{featured[0].relevance[sourceLanguage(featured[0])]}</p>}{featured[0].automatic&&hasDetails(featured[0])&&<p className="text-xs font-medium text-slate-500">{en?'Official source excerpt · Read the full story for context.':'मूल स्रोत का अंश · पूरी जानकारी के लिए मूल समाचार पढ़ें।'}</p>}<p className="text-xs text-slate-500">{featured[0].source}</p><div className="flex flex-wrap gap-2"><button type="button" onClick={()=>openReader(featured[0].id)} className="rounded-md bg-[#4c117e] px-3 py-2 text-xs font-bold text-white">{en?'Read full story →':'पूरी खबर पढ़ें →'}</button><button type="button" aria-pressed={savedNewsIds.has(featured[0].id)} onClick={()=>toggleSaved('savedNews',featured[0].id)} className="inline-flex items-center gap-1 rounded-md border border-purple-200 px-3 py-2 text-xs text-purple-900"><Bookmark className="h-4 w-4" fill={savedNewsIds.has(featured[0].id)?'currentColor':'none'}/>{en?'Save':'सहेजें'}</button></div></div>
          </article>
          {featured.length>1&&<div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">{featured.slice(1).map(item=><article key={item.id} className="flex min-w-0 flex-col gap-2 rounded-lg border border-purple-100 bg-white p-2 shadow-sm" lang={sourceLanguage(item)}>{storyVisual(item)}<p className="text-[11px] text-slate-500">{periodLabel(item.date,'daily',en)} · {item.source}</p><h3 className="text-sm font-extrabold leading-snug text-[#42116c]"><button type="button" onClick={()=>openReader(item.id)} className="text-left hover:underline">{item.title[sourceLanguage(item)]}</button></h3><p className="line-clamp-3 text-xs leading-relaxed text-slate-700">{newsSummary(item)}</p><div className="mt-auto flex items-center justify-between"><button type="button" onClick={()=>openReader(item.id)} className="text-xs font-bold text-purple-900">{en?'Read more →':'और पढ़ें →'}</button><button type="button" aria-label={en?'Save news':'समाचार सहेजें'} aria-pressed={savedNewsIds.has(item.id)} onClick={()=>toggleSaved('savedNews',item.id)} className="p-2 text-purple-800"><Bookmark className="h-4 w-4" fill={savedNewsIds.has(item.id)?'currentColor':'none'}/></button></div></article>)}</div>}
        </div>}
        {!filtered.length && <p className="text-sm text-slate-600 p-4 bg-white rounded-xl border">{en ? 'No matching updates yet.' : 'इस चयन में अभी कोई समाचार उपलब्ध नहीं है।'}</p>}
        {readingItem&&<section id="affairs-reading-panel" tabIndex={-1} role="region" aria-label={en?'Reading mode':'पठन मोड'} className="mb-3 scroll-mt-28 rounded-xl border border-sky-200 bg-white p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600"><strong className="text-sky-900">{en?'Reading mode':'पठन मोड'} · {readingIndex+1}/{readingIds.length}</strong><button type="button" aria-label={en?'Close reading mode':'पठन मोड बंद करें'} onClick={()=>setReadingId(null)} className="grid h-11 w-11 place-items-center rounded-md border"><X className="h-5 w-5"/></button></div>
          <div className="mx-auto max-w-3xl space-y-3 py-3" lang={sourceLanguage(readingItem)}>
            <p className="text-sm text-slate-500">{periodLabel(readingItem.date,'daily',en)} · {readingItem.source}</p>
            <h3 className="text-xl font-extrabold leading-snug text-sky-950 sm:text-2xl">{readingItem.title[sourceLanguage(readingItem)]}</h3>
            <p className="text-base leading-relaxed text-slate-700">{readingItem.summary[sourceLanguage(readingItem)].replace(/^(Official source excerpt: |मूल सरकारी विज्ञप्ति का अंश: )/,'')}</p>
            {!readingItem.automatic&&<p className="rounded-md bg-sky-50 p-3 text-sm text-sky-900">{readingItem.relevance[sourceLanguage(readingItem)]}</p>}
            <a href={sourceLink(readingItem)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm font-bold text-sky-800 underline">{en?'Read original source':'मूल स्रोत पढ़ें'}<ExternalLink className="h-4 w-4"/></a>
            <div className="flex flex-wrap gap-2"><button type="button" aria-pressed={readIds.has(readingItem.id)} onClick={()=>toggleRead(readingItem.id)} className="rounded-md border px-3 py-2 text-sm">{readIds.has(readingItem.id)?(en?'Read ✓':'पढ़ लिया ✓'):(en?'Mark read':'पढ़ा चिह्नित करें')}</button><button type="button" aria-pressed={savedNewsIds.has(readingItem.id)} onClick={()=>toggleSaved('savedNews',readingItem.id)} className="rounded-md border px-3 py-2 text-sm">{savedNewsIds.has(readingItem.id)?(en?'Saved ✓':'सहेजा ✓'):(en?'Save':'सहेजें')}</button></div>
          </div>
          <div className="flex justify-between gap-2 border-t border-slate-100 pt-3"><button type="button" disabled={readingIndex<=0} onClick={()=>setReadingId(readingIds[readingIndex-1])} className="rounded-md border px-3 py-2 text-sm disabled:opacity-40">{en?'Previous':'पिछला'}</button><button type="button" disabled={readingIndex>=readingIds.length-1} onClick={()=>setReadingId(readingIds[readingIndex+1])} className="rounded-md bg-sky-900 px-3 py-2 text-sm font-bold text-white disabled:opacity-40">{en?'Next news':'अगला समाचार'}</button></div>
        </section>}
        <div className={newsroom?'grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_270px]':''}>
        <div className="min-w-0">
        {newsroom&&<h3 className="mb-2 flex items-center gap-2 border-b border-purple-200 pb-2 text-lg font-extrabold text-[#42116c]"><Newspaper className="h-5 w-5"/>{en?'Latest News':'नवीनतम समाचार'}</h3>}
        <div className={readingItem?'hidden':viewMode==='grid'?'grid grid-cols-1 sm:grid-cols-2 gap-2':'grid grid-cols-1 gap-2'}>
          {feedItems.slice(0,limit).map(item => {
            const label = categories.find(c=>c[0]===item.category);
            const [TopicIcon,topicTone]=topicVisuals[item.category as keyof typeof topicVisuals]||[Newspaper,'bg-slate-100 text-slate-700'];
            const lang=sourceLanguage(item);
            const otherLang=lang==='en'?'hi':'en';
            return <article lang={lang} key={item.id} className="min-w-0 rounded-lg border border-purple-100 bg-white p-2.5 flex flex-col gap-1.5 shadow-sm hover:border-purple-300">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-slate-500">
                <span className={`inline-flex min-w-0 items-center gap-1.5 rounded-md px-2 py-1 font-semibold ${topicTone}`}><TopicIcon aria-hidden="true" className="h-4 w-4 shrink-0"/>{label ? label[en ? 1 : 2] : item.category}</span>
                <div className="flex items-center gap-1">{item.date===today&&<span className="font-extrabold text-red-700 text-[10px]">NEW</span>}<span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5"/>{periodLabel(item.date,'daily',en)}</span><button type="button" aria-label={savedNewsIds.has(item.id)?(en?'Remove saved news':'सहेजा समाचार हटाएँ'):(en?'Save news':'समाचार सहेजें')} aria-pressed={savedNewsIds.has(item.id)} onClick={()=>toggleSaved('savedNews',item.id)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-sky-800 hover:bg-sky-50"><Bookmark aria-hidden="true" className="h-4 w-4" fill={savedNewsIds.has(item.id)?'currentColor':'none'}/></button></div>
              </div>
              {item.automatic && <div className="text-[11px] font-semibold text-sky-800">{hasDetails(item)?(en?'Official source excerpt':'मूल सरकारी विज्ञप्ति का अंश'):(en?'Official source · headline only':'सरकारी स्रोत · केवल शीर्षक')}{item.languages?.includes(en?'en':'hi')?'':(en?' · Original language':' · मूल भाषा')}</div>}
              {mode==='news'&&photoFor(item)&&<div className="relative mb-1 h-28 w-full overflow-hidden rounded-md bg-purple-50 sm:h-24 sm:w-40 sm:self-start"><img src={photoFor(item)!.url} alt={item.title[lang]} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={()=>setFailedNewsPhotos(old=>({...old,[item.id]:newsPhotos[item.id].url}))} className="h-full w-full object-cover"/><span className="absolute bottom-0 right-0 max-w-full truncate bg-black/70 px-1 text-[10px] text-white">{photoFor(item)!.credit}</span></div>}
              <h3 className="text-[15px] font-extrabold text-[#42116c] leading-snug break-words"><button type="button" className="text-left hover:underline focus-visible:ring-2 focus-visible:ring-sky-700" onClick={()=>{openReader(item.id);}}>{item.title[lang]}</button></h3>
              <p className={`text-sm leading-relaxed break-words ${hasDetails(item)?'text-slate-700':'text-slate-500 italic'}`}>{newsSummary(item)}</p>
              {bilingual&&<div className="rounded-lg border border-sky-100 bg-sky-50/60 p-2.5 space-y-1" lang={otherLang}>
                <p className="text-[11px] font-bold text-sky-800">{otherLang==='en'?'English':'हिंदी'}</p>
                {hasLanguage(item,otherLang)?<><h4 className="text-sm font-bold text-slate-900 break-words">{item.title[otherLang]}</h4>{hasDetails(item,otherLang)?<p className="text-sm leading-relaxed text-slate-700 break-words">{item.summary[otherLang].replace(/^(Official source excerpt: |मूल सरकारी विज्ञप्ति का अंश: )/,'')}</p>:<p className="text-xs text-slate-500">{otherLang==='en'?'Official headline only':'केवल आधिकारिक शीर्षक'}</p>}<a href={sourceLink(item,otherLang)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-sky-900 underline">{otherLang==='en'?'Original source':'मूल स्रोत'} <ExternalLink aria-hidden="true" className="h-3.5 w-3.5"/></a></>:<p className="text-xs text-slate-500">{otherLang==='en'?'Verified English version unavailable':'सत्यापित हिंदी संस्करण उपलब्ध नहीं'}</p>}
              </div>}
              {item.eventDate && item.eventDate !== item.date && <p className="text-xs text-slate-500">{en ? 'Event date: ' : 'घटना की तारीख: '}{item.eventDate}</p>}
              {!item.automatic&&<details className="rounded-lg bg-amber-50 px-2.5 py-2 text-xs text-amber-950"><summary className="cursor-pointer font-bold">{en?'Exam relevance':'परीक्षा उपयोगिता'}</summary><p className="mt-1">{en?item.relevance.en:item.relevance.hi}</p></details>}
              <div className="mt-auto flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2">
                <button type="button" aria-pressed={readIds.has(item.id)} onClick={()=>toggleRead(item.id)} className={`inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-semibold ${readIds.has(item.id)?'bg-emerald-50 text-emerald-800':'text-slate-600 hover:bg-slate-100'}`}><CheckCircle2 aria-hidden="true" className="h-4 w-4"/>{readIds.has(item.id)?(en?'Read':'पढ़ लिया'):(en?'Mark read':'पढ़ा चिह्नित करें')}</button>
                <a href={shareNewsUrl(item)} target="_blank" rel="noopener noreferrer" aria-label={en?'Share news on WhatsApp':'WhatsApp पर समाचार साझा करें'} className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-emerald-50 px-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"><Share2 aria-hidden="true" className="h-4 w-4"/>WhatsApp</a>
                <span className="order-last w-full text-xs text-slate-500 break-words">{item.source}</span>
                <button type="button" aria-label={en?'Reading mode':'पठन मोड'} title={en?'Reading mode':'पठन मोड'} onClick={()=>{openReader(item.id);}} className="grid h-9 w-9 place-items-center rounded-md text-sky-900 hover:bg-sky-50"><BookOpen className="h-4 w-4"/></button><a className="ml-auto inline-flex min-h-9 items-center gap-1 rounded-lg bg-sky-50 px-2.5 text-xs text-sky-900 font-bold hover:bg-sky-100" href={sourceLink(item)} target="_blank" rel="noopener noreferrer">{en?'Read original':'मूल समाचार पढ़ें'} <ExternalLink aria-hidden="true" className="h-3.5 w-3.5"/></a>
              </div>
            </article>;
          })}
        </div>
        {!readingItem&&feedItems.length > limit && <button type="button" onClick={() => setLimit(v=>v+30)} className="block mx-auto mt-4 rounded-lg bg-[#b94708] px-5 py-2 text-white text-sm font-bold">{en ? 'Load older updates' : 'पुराने समाचार देखें'}</button>}
        </div>
        {newsroom&&<aside className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1" aria-label={en?'Exam focus':'परीक्षा फोकस'}>
          <div className="rounded-xl bg-gradient-to-br from-[#43106e] to-[#7136a1] p-3 text-white shadow-md"><GraduationCap className="h-7 w-7 text-orange-200"/><h3 className="mt-1 text-lg font-extrabold">{en?'Daily Quiz':'दैनिक क्विज'} ({Math.min(20,dailyQuizQuestions.length)})</h3><p className="mt-1 text-xs text-purple-100">{en?'Practice questions from the daily edition.':'दैनिक संस्करण के प्रश्नों का अभ्यास करें।'}</p><button type="button" disabled={!dailyQuizQuestions.length} onClick={launchDailyQuiz} className="mt-3 w-full rounded-md bg-[#b94708] px-3 py-2 text-sm font-bold text-white disabled:opacity-50">{en?'Start Daily Quiz →':'क्विज शुरू करें →'}</button></div>
          <button type="button" onClick={()=>chooseMode('one')} className="flex items-center gap-3 rounded-lg border border-purple-100 bg-white p-3 text-left shadow-sm hover:bg-purple-50"><BookOpen className="h-6 w-6 shrink-0 text-purple-800"/><span><strong className="block text-sm text-purple-950">{en?'Quick Revision':'त्वरित रिवीजन'}</strong><span className="text-xs text-slate-600">{en?'One-line study notes':'एक पंक्ति के अध्ययन नोट्स'}</span></span></button>
          <button type="button" onClick={()=>chooseMode('gk')} className="flex items-center gap-3 rounded-lg border border-purple-100 bg-white p-3 text-left shadow-sm hover:bg-purple-50"><Landmark className="h-6 w-6 shrink-0 text-orange-800"/><span><strong className="block text-sm text-purple-950">{en?'Important Facts':'महत्वपूर्ण तथ्य'}</strong><span className="text-xs text-slate-600">{en?'Static general awareness':'सामान्य ज्ञान'}</span></span></button>
          <button type="button" onClick={()=>{setCategory('Haryana State');setLimit(30);}} className="flex items-center gap-3 rounded-lg border border-purple-100 bg-white p-3 text-left shadow-sm hover:bg-purple-50"><MapPin className="h-6 w-6 shrink-0 text-orange-800"/><span><strong className="block text-sm text-purple-950">{en?'Haryana Highlights':'हरियाणा विशेष'}</strong><span className="text-xs text-slate-600">{en?'State news and updates':'राज्य के समाचार'}</span></span></button>
          <button type="button" onClick={()=>{setReadingId(null);setDailyQuizActive(false);setMode('notes');setQuiz(null);setEdition('monthly');setDate('latest');setCategory('all');setLimit(30);}} className="flex items-center gap-3 rounded-lg border border-purple-100 bg-white p-3 text-left shadow-sm hover:bg-purple-50"><FileText className="h-6 w-6 shrink-0 text-purple-800"/><span><strong className="block text-sm text-purple-950">{en?'Monthly Capsule':'मासिक कैप्सूल'}</strong><span className="text-xs text-slate-600">{en?'Revision notes & PDF':'रिवीजन नोट्स और PDF'}</span></span></button>
        </aside>}
        </div>
        </>}
        {!isGK && <details className="mt-4 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
          <summary className="cursor-pointer font-bold text-sky-900">{en?'Six-month archive coverage (5 Jun – 5 Dec 2026)':'छह माह के संग्रह की स्थिति (5 जून – 5 दिसंबर 2026)'}</summary>
          <p className="mt-2">{en?'Days represented in the selected source language, not a guarantee of every event. Updates are deduplicated; details include reviewed summaries or official excerpts.':'चुनी हुई स्रोत भाषा में उपलब्ध तिथियाँ; प्रत्येक घटना शामिल होने की गारंटी नहीं। समाचार दोहराव रहित हैं; विवरण में समीक्षित सारांश या मूल विज्ञप्ति के अंश हैं।'}</p>
          <div className="mt-2 overflow-x-auto"><table className="w-full text-left tabular-nums">
            <thead><tr className="border-b"><th className="py-1">{en?'Month':'माह'}</th><th>{en?'Days covered':'उपलब्ध दिन'}</th><th>{en?'Updates':'समाचार'}</th><th>{en?'With details':'विवरण सहित'}</th></tr></thead>
            <tbody>{archiveCoverage.map(m=><tr key={m.key} className="border-b last:border-0"><td className="py-1">{periodLabel(m.key,'monthly',en)}</td><td>{m.days}/{m.expected}</td><td>{m.updates}</td><td>{m.details}</td></tr>)}</tbody>
          </table></div>
        </details>}
      </div>
    </section>
  );
};
