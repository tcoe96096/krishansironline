import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { STUDY_CHAPTERS, CLASSES_METADATA } from '../data/portalData';
import { publicHref, learningLinks, infoLinks } from '../data/publicInfo';
import { requireSupabase } from '../lib/supabase';
import { usePublicExamCatalog } from './CompetitiveExamPage';
import { Search, X, BookOpen, Award, FileText, ArrowRight, Newspaper, GraduationCap, Globe } from 'lucide-react';
import type { DailyAffair } from '../data/dailyCurrentAffairs';

interface SearchModalProps { isOpen: boolean; onClose: () => void; onNavigate: (section: string) => void }
type Category = 'all'|'competitive'|'school'|'materials'|'news'|'pages';
type Entry = { id:string; category:Exclude<Category,'all'>; en:string; hi:string; detail:string; keywords:string; href:string; date?:string };
type TestRow = {id:string;title:{en?:string;hi?:string};class_level:string;subject:string;chapter:string;audience_type?:string;target_exam?:string;catalogue_program_id?:string|null;catalogue_subject_id?:string|null;catalogue_chapter_id?:string|null;updated_at?:string};
type MaterialRow = {id:string;title:string;class_level:string;subject:string;chapter:string;catalogue_program_id?:string|null;catalogue_subject_id?:string|null;catalogue_chapter_id?:string|null;created_at?:string};
type CatalogueProgramRow={id:string;title_en:string;title_hi:string};
const link=(slug:string,params:Record<string,string>={})=>publicHref(slug)+(Object.keys(params).length?'?'+new URLSearchParams(params).toString():'');
const normalize=(value:string)=>value.normalize('NFKC').toLowerCase().replace(/[०-९]/g,c=>String(c.charCodeAt(0)-0x966)).replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();
const classKeywords=(level:string)=>'class '+level+' कक्षा '+level+' standard '+level;
const matchScore=(entry:Entry,q:string)=>{
  const title=normalize(entry.en+' '+entry.hi), details=normalize(entry.detail+' '+entry.keywords);
  const tokens=q.split(' ').filter(Boolean);
  if(!tokens.every(token=>title.includes(token)||details.includes(token)))return -1;
  return (title===q?100:title.includes(q)?50:0)+tokens.reduce((n,t)=>n+(title.includes(t)?8:1),0);
};
const icons={competitive:Award,school:GraduationCap,materials:FileText,news:Newspaper,pages:Globe};
const categoryLabels:Record<Category,[string,string]>={all:['All','सभी'],competitive:['Competitive','प्रतियोगी'],school:['School tests','स्कूल टेस्ट'],materials:['Study materials','अध्ययन सामग्री'],news:['News & GK','समाचार व जीके'],pages:['Pages','पृष्ठ']};
const categories:Category[]=['all','competitive','school','materials','news','pages'];
const priorities:Record<Exclude<Category,'all'>,number>={competitive:0,school:1,materials:2,news:3,pages:4};

async function publishedTests():Promise<TestRow[]> {
  const rows:TestRow[]=[];
  for(let offset=0;;offset+=200){
    const {data,error}=await requireSupabase().from('tests').select('id,title,class_level,subject,chapter,audience_type,target_exam,catalogue_program_id,catalogue_subject_id,catalogue_chapter_id,updated_at').eq('is_published',true).order('id').range(offset,offset+199);
    if(error)throw error;
    rows.push(...(data||[]) as TestRow[]);
    if(!data||data.length<200)return rows;
  }
}
async function publishedMaterials():Promise<MaterialRow[]> {
  const rows:MaterialRow[]=[];
  for(let offset=0;;offset+=200){
    const {data,error}=await requireSupabase().from('ksol_presentations').select('id,title,class_level,subject,chapter,catalogue_program_id,catalogue_subject_id,catalogue_chapter_id,created_at').eq('published',true).eq('status','ready').order('id').range(offset,offset+199);
    if(error)throw error;
    rows.push(...(data||[]) as MaterialRow[]);
    if(!data||data.length<200)return rows;
  }
}

export const SearchModal:React.FC<SearchModalProps>=({isOpen,onClose})=>{
  const {language}=useLanguage(),en=language==='en';
  const [query,setQuery]=useState(''),[category,setCategory]=useState<Category>('all'),[limit,setLimit]=useState(16);
  const [tests,setTests]=useState<TestRow[]>([]),[materials,setMaterials]=useState<MaterialRow[]>([]),[programmeNames,setProgrammeNames]=useState<Record<string,string>>({});
  const [news,setNews]=useState<DailyAffair[]>([]),[archive,setArchive]=useState<DailyAffair[]>([]);
  const [pending,setPending]=useState(true),[failed,setFailed]=useState<string[]>([]),[retry,setRetry]=useState(0);
  const [newsState,setNewsState]=useState<'idle'|'loading'|'ready'|'error'>('idle');
  const [archiveState,setArchiveState]=useState<'idle'|'loading'|'ready'|'error'>('idle');
  const examCatalog=usePublicExamCatalog(isOpen);
  const inputRef=useRef<HTMLInputElement>(null),dialogRef=useRef<HTMLDivElement>(null);
  const q=normalize(query),isNews=category==='news';
  const label=(key:Category)=>categoryLabels[key][en?0:1];

  useEffect(()=>{
    if(!isOpen)return;
    const previous=document.activeElement as HTMLElement|null;
    const oldOverflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    inputRef.current?.focus();
    return()=>{document.body.style.overflow=oldOverflow;if(previous?.isConnected)previous.focus();};
  },[isOpen]);
  useEffect(()=>{
    if(!isOpen)return;
    let active=true;
    setPending(true);setFailed([]);setTests([]);setMaterials([]);setProgrammeNames({});
    const publishedProgrammes=async()=>{const {data,error}=await requireSupabase().from('academic_catalogue_programs').select('id,title_en,title_hi').eq('status','published');if(error)throw error;return (data||[]) as CatalogueProgramRow[];};
    void Promise.allSettled([publishedTests(),publishedMaterials(),publishedProgrammes()]).then(([t,m,p])=>{
      if(!active)return;
      if(t.status==='fulfilled')setTests(t.value);
      if(m.status==='fulfilled')setMaterials(m.value);
      if(p.status==='fulfilled')setProgrammeNames(Object.fromEntries(p.value.map(x=>[x.id,language==='en'?(x.title_en||x.title_hi):(x.title_hi||x.title_en)])));
      setFailed([...(t.status==='rejected'?['tests']:[]),...(m.status==='rejected'?['materials']:[]),...(p.status==='rejected'?['catalogue']:[])]);
      setPending(false);
    });
    return()=>{active=false;};
  },[isOpen,retry]);
  useEffect(()=>{
    if(!isOpen||(!q&&!isNews))return;
    let active=true;
    setNewsState('loading');
    void import('../data/dailyCurrentAffairs').then(m=>{if(active){setNews(m.DAILY_AFFAIRS);setNewsState('ready');}}).catch(()=>{if(active)setNewsState('error');});
    return()=>{active=false;};
  },[isOpen,Boolean(q)||isNews,retry]);
  useEffect(()=>{
    if(!isOpen||!isNews)return;
    let active=true;
    setArchiveState('loading');
    void import('../data/automaticAffairsArchive').then(m=>{if(active){setArchive(m.AUTOMATIC_AFFAIRS);setArchiveState('ready');}}).catch(()=>{if(active)setArchiveState('error');});
    return()=>{active=false;};
  },[isOpen,isNews,retry]);
  useEffect(()=>{setLimit(16);},[query,category]);

  const entries=useMemo<Entry[]>(()=>{
    const items:Entry[]=[];
    for(const t of tests){
      const competitive=t.audience_type==='competitive';
      const titleEn=t.title?.en||t.title?.hi||t.id,titleHi=t.title?.hi||titleEn;
      const programme=t.catalogue_program_id?programmeNames[t.catalogue_program_id]:'';
      const detail=[programme||(competitive?t.target_exam:classKeywords(t.class_level)),t.subject,t.chapter].filter(Boolean).join(' · ');
      items.push({id:'test:'+t.id,category:competitive?'competitive':'school',en:titleEn,hi:titleHi,detail,keywords:'test mock quiz exam परीक्षा टेस्ट अभ्यास '+detail,href:link('online-tests',{testId:t.id}),date:t.updated_at});
    }
    for(const m of materials){
      const programme=m.catalogue_program_id?programmeNames[m.catalogue_program_id]:'';
      const detail=[programme||classKeywords(m.class_level),m.subject,m.chapter].filter(Boolean).join(' · ');
      items.push({id:'material:'+m.id,category:'materials',en:m.title,hi:m.title,detail,keywords:'ppt pdf docx notes material अध्ययन सामग्री नोट्स '+detail,href:link('study-materials',{class:m.class_level,q:m.title}),date:m.created_at});
    }
    for(const c of STUDY_CHAPTERS){
      items.push({id:'chapter:'+c.id,category:'materials',en:c.title.en,hi:c.title.hi,detail:classKeywords(c.classLevel)+' · '+c.subject,keywords:'notes chapter अध्याय नोट्स '+c.subject,href:link('study-materials',{class:c.classLevel,q:en?c.title.en:c.title.hi})});
    }
    for(const c of CLASSES_METADATA){
      items.push({id:'class:'+c.level,category:'pages',en:'Class '+c.level,hi:'कक्षा '+c.level,detail:'Learning hub · अध्ययन केंद्र',keywords:classKeywords(c.level)+' '+c.subjects.map(s=>s.en+' '+s.hi).join(' '),href:link('classes',{class:c.level})});
    }
    for(const e of examCatalog.catalog){
      items.push({id:'exam:'+e.id,category:'competitive',en:e.title,hi:e.hi,detail:en?'Exam syllabus & learning hub':'पाठ्यक्रम एवं अध्ययन केंद्र',keywords:e.id+' '+e.topics+' '+e.topicsHi+' syllabus exam competitive प्रतियोगी परीक्षा',href:link('all-exams',{exam:e.id})});
    }
    for(const p of [...learningLinks,...infoLinks]){
      if(p.id==='studentDashboard'||p.id==='home')continue;
      items.push({id:'page:'+p.id,category:'pages',en:p.title.en,hi:p.title.hi,detail:en?'Website page':'वेबसाइट पृष्ठ',keywords:p.slug,href:link(p.slug)});
    }
    items.push({id:'page:gk',category:'news',en:'General Knowledge & Current Affairs',hi:'सामान्य ज्ञान एवं करेंट अफेयर्स',detail:en?'Daily news and GK hub':'दैनिक समाचार और सामान्य ज्ञान',keywords:'gk current affairs daily weekly monthly quiz सामान्य ज्ञान समाचार',href:link('current-affairs')});
    const seen=new Set<string>();
    for(const n of [...news,...(isNews?archive:[])]){
      if(seen.has(n.id))continue;seen.add(n.id);
      items.push({id:'news:'+n.id,category:'news',en:n.title.en||n.title.hi,hi:n.title.hi||n.title.en,detail:n.date+' · '+n.category,keywords:n.category+' '+(n.summary?.en||'')+' '+(n.summary?.hi||''),href:link('current-affairs',{section:'daily',date:n.date,news:n.id}),date:n.date});
    }
    return items;
  },[tests,materials,programmeNames,news,archive,isNews,examCatalog.catalog,en]);

  const matches=useMemo(()=>entries.filter(e=>category==='all'||e.category===category).map(e=>({e,score:q?matchScore(e,q):0})).filter(x=>x.score>=0).sort((a,b)=>b.score-a.score||priorities[a.e.category]-priorities[b.e.category]||(b.e.date||'').localeCompare(a.e.date||'')||a.e.id.localeCompare(b.e.id)).map(x=>x.e),[entries,q,category]);
  const visible=matches.slice(0,limit);
  const showResults=Boolean(q)||category!=='all';
  const loading=pending||examCatalog.loading||newsState==='loading'||(isNews&&archiveState==='loading');
  const hasError=failed.length>0||examCatalog.error||newsState==='error'||(isNews&&archiveState==='error');
  const onKeys=(event:React.KeyboardEvent)=>{
    if(event.key==='Escape'){event.stopPropagation();onClose();return;}
    if(event.key==='Tab'){
      const nodes=Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input, a[href]')||[]);
      const first=nodes[0],last=nodes[nodes.length-1];
      if(event.shiftKey&&document.activeElement===first&&last){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last&&first){event.preventDefault();first.focus();}
    }
    if(event.key==='ArrowDown'&&document.activeElement===inputRef.current){const first=dialogRef.current?.querySelector<HTMLAnchorElement>('[data-search-result]');if(first){event.preventDefault();first.focus();}}
  };
  if(!isOpen)return null;
  return <div className="fixed inset-0 z-[100] flex items-start justify-center bg-[#210638]/65 px-2 pt-3 sm:px-5 sm:pt-[8vh]" onMouseDown={event=>{if(event.target===event.currentTarget)onClose();}}>
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={en?'KSOL Smart Search':'केएसओएल स्मार्ट खोज'} onKeyDown={onKeys} className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-violet-200 bg-white shadow-2xl">
      <div className="flex shrink-0 items-center justify-between bg-[#36075f] px-4 py-2 text-white">
        <div className="flex items-center gap-2 text-sm font-bold"><Search className="h-4 w-4 text-[#ffab55]"/>KSOL · {en?'Smart Search':'स्मार्ट खोज'}</div>
        <button type="button" aria-label={en?'Close search':'खोज बंद करें'} onClick={onClose} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-white/15"><X className="h-5 w-5"/></button>
      </div>
      <div className="shrink-0 border-b border-violet-100 px-3 py-3">
        <form onSubmit={e=>{e.preventDefault();if(showResults&&visible.length)window.location.assign(visible[0].href);}} className="flex min-w-0 items-center gap-2 rounded-xl border border-violet-300 bg-violet-50 p-1.5 focus-within:ring-2 focus-within:ring-violet-300">
          <Search className="ml-2 h-5 w-5 shrink-0 text-violet-700"/>
          <input ref={inputRef} type="search" value={query} maxLength={150} onChange={e=>setQuery(e.target.value)} aria-label={en?'Search website':'वेबसाइट पर खोजें'} placeholder={en?'Search HTET, tests, PPT, topics…':'HTET, टेस्ट, PPT, अध्याय खोजें…'} className="min-w-0 flex-1 bg-transparent py-2 text-base text-slate-900 outline-none"/>
          <button type="submit" disabled={!showResults||!visible.length} className="min-h-10 shrink-0 rounded-lg bg-[#c44708] px-3 text-xs font-bold text-white disabled:opacity-50">{en?'Search':'खोजें'}</button>
        </form>
        <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1" aria-label={en?'Search categories':'खोज श्रेणियाँ'}>
          {categories.map(c=><button key={c} type="button" aria-pressed={category===c} onClick={()=>setCategory(c)} className={'min-h-9 shrink-0 rounded-lg border px-2.5 text-xs font-bold '+(category===c?'border-[#36075f] bg-[#36075f] text-white':'border-violet-100 bg-white text-violet-900 hover:bg-violet-50')}>{label(c)}</button>)}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
        {hasError&&<div role="status" className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-900"><span>{en?'Some sources are unavailable. Results may be incomplete.':'कुछ स्रोत उपलब्ध नहीं हैं। परिणाम अधूरे हो सकते हैं।'}</span><button type="button" onClick={()=>setRetry(v=>v+1)} className="shrink-0 font-bold underline">{en?'Retry':'पुनः प्रयास'}</button></div>}
        {!showResults?<div className="py-3"><p className="mb-2 text-xs font-semibold text-slate-600">{en?'Quick search':'त्वरित खोज'}</p><div className="flex flex-wrap gap-2">{['HTET','UGC NET','SSC','Class 10','PPT',en?'Current Affairs':'करेंट अफेयर्स'].map(h=><button type="button" key={h} onClick={()=>setQuery(h)} className="min-h-9 rounded-lg border border-violet-100 bg-violet-50 px-3 text-xs font-bold text-violet-900 hover:bg-violet-100">{h}</button>)}</div></div>:<>
          <div role="status" className="flex items-center justify-between gap-2 px-1 py-1.5 text-xs text-slate-500"><span>{matches.length} {en?'results':'परिणाम'}</span>{loading&&<span>{en?'Updating results…':'परिणाम अपडेट हो रहे हैं…'}</span>}</div>
          {!visible.length&&!loading?<p className="px-2 py-8 text-center text-sm text-slate-600">{en?'No matches. Try another word or choose All.':'कोई परिणाम नहीं मिला। दूसरा शब्द लिखें या सभी चुनें।'}</p>:null}
          <div className="divide-y divide-violet-50">{visible.map(e=>{const Icon=icons[e.category];return <a key={e.id} data-search-result href={e.href} className="group flex min-h-[54px] items-center gap-3 rounded-lg px-2 py-2 hover:bg-violet-50 focus-visible:bg-violet-50 focus-visible:outline-2 focus-visible:outline-violet-600">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-violet-100 text-violet-800"><Icon className="h-4 w-4"/></span><span className="min-w-0 flex-1"><span className="block break-words text-sm font-bold text-slate-900">{en?e.en:e.hi}</span><span className="block break-words text-xs text-slate-500">{label(e.category)} · {e.detail}</span></span><ArrowRight className="h-4 w-4 shrink-0 text-[#c44708]"/>
          </a>})}</div>
          {matches.length>limit&&<button type="button" onClick={()=>setLimit(n=>n+16)} className="my-2 w-full rounded-lg border border-violet-200 py-2.5 text-xs font-bold text-violet-900">{en?'Show more':'और परिणाम देखें'}</button>}
          {q&&category==='all'&&<button type="button" onClick={()=>setCategory('news')} className="my-2 w-full rounded-lg bg-violet-50 py-2.5 text-xs font-bold text-violet-900">{en?'Search full news archive':'समाचारों के पूरे संग्रह में खोजें'}</button>}
        </>}
      </div>
      <div className="flex shrink-0 items-center justify-between border-t border-violet-100 bg-violet-50 px-3 py-2 text-[11px] text-violet-800"><span>{en?'Published learning content only':'केवल प्रकाशित अध्ययन सामग्री'}</span><span className="hidden sm:inline">Esc · {en?'Close':'बंद करें'}</span></div>
    </div>
  </div>;
};
