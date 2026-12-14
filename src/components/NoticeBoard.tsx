import React, { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { requireSupabase } from '../lib/supabase';
import { Bell, BellRing, Megaphone, Pin, GraduationCap, Play, Pause, ChevronLeft, ChevronRight, Maximize, Activity, Clock, ClipboardCheck } from 'lucide-react';
import { fetchSlideCover, type Presentation } from '../services/presentationService';
const PresentationViewer=React.lazy(()=>import('./PresentationLibrary').then(m=>({default:m.PresentationViewer})));

interface NoticeBoardProps {
  onNavigate: (section: string) => void;
}

interface PublicNotice {
  id: string;
  title: string | { en?: string; hi?: string };
  details: string | { en?: string; hi?: string };
  category: string;
  date?: string;
  publishedAt?: string | null;
  link?: string | null;
  isPinned?: boolean;
  startsAt?: string | null;
  expiresAt?: string | null;
}

function localized(value: PublicNotice['title'] | PublicNotice['details'], language: string): string {
  if (typeof value === 'string') return value;
  if (!value) return '';
  return language === 'hi' ? (value.hi || value.en || '') : (value.en || value.hi || '');
}

type LaunchTest = { audience_type?: 'school'|'competitive'; target_exam?: string|null; id: string; title: PublicNotice['title']; class_level: string; subject: string; duration_minutes: number; total_marks: number };

const LatestTestLaunches: React.FC = () => {
  const { language } = useLanguage();
  const [tests, setTests] = useState<LaunchTest[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  useEffect(() => {
    let active = true;
    let request = 0, inFlight = false, lastStarted = 0;
    const refresh = async () => {
      if (!active || inFlight || Date.now()-lastStarted<120000) return;
      inFlight = true; lastStarted = Date.now();
      const current = ++request;
      try {
        const { data, error } = await requireSupabase().from('tests')
          .select('id,title,class_level,audience_type,target_exam,subject,duration_minutes,total_marks')
          .eq('is_published', true).order('updated_at', { ascending: false })
          .order('id', { ascending: true }).limit(14);
        if (error) throw error;
        if (active && current === request) { setTests(data ?? []); setStatus('ready'); }
      } catch {
        if (active && current === request) { setStatus(previous=>previous==='ready'?'ready':'error'); }
      } finally { inFlight=false; }
    };
    const refreshVisible = () => { if (document.visibilityState === 'visible') void refresh(); };
    void refresh();
    const timer = window.setInterval(refreshVisible, 120000);
    window.addEventListener('focus', refreshVisible);
    document.addEventListener('visibilitychange', refreshVisible);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', refreshVisible); document.removeEventListener('visibilitychange', refreshVisible); };
  }, []);
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  const testHref = (test: LaunchTest) => {
    const params = new URLSearchParams({testId:test.id});
    if (test.audience_type === 'competitive' && test.target_exam) params.set('exam',test.target_exam);
    else if (test.class_level) params.set('class',String(test.class_level));
    return base+'/online-tests/?'+params.toString();
  };
  const renderTest = (test: LaunchTest, isNew: boolean) => (
    <li key={test.id} className="min-w-0 border-b border-slate-200 last:border-0">
      <a href={testHref(test)} className="group flex min-w-0 items-start gap-2.5 px-1 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-purple-600 hover:bg-[#f8f5fc]">
        <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center border-l-2 border-purple-300 bg-[#f6f1fa] text-[#4c117e]"><ClipboardCheck className="h-5 w-5"/></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] font-medium leading-tight text-[#4c117e]">
            <span>{test.audience_type==='competitive'?test.target_exam:'Class '+test.class_level} · {test.subject}</span>
            {isNew&&<span className="ksol-launch-new text-[10px] font-bold tracking-wide text-red-700">NEW</span>}
          </div>
          <h4 className="mt-1 break-words text-[13px] font-semibold leading-snug text-slate-900 sm:text-sm">{localized(test.title,language)}</h4>
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-slate-600">
            <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1"><span className="inline-flex items-center gap-0.5"><ClipboardCheck className="h-3 w-3" aria-hidden="true"/>{test.total_marks} {language==='en'?'Marks':'अंक'}</span><span className="inline-flex items-center gap-0.5"><Clock className="h-3 w-3" aria-hidden="true"/>{test.duration_minutes} {language==='en'?'min':'मिनट'}</span></span>
            <span className="inline-flex items-center gap-0.5 font-semibold text-[#4c117e] group-hover:underline">{language==='en'?'Start Test':'टेस्ट शुरू करें'}<ChevronRight className="h-3.5 w-3.5" aria-hidden="true"/></span>
          </div>
        </div>
      </a>
    </li>
  );
  return <section className="flex min-h-0 min-w-0 flex-col overflow-hidden px-2 py-1 sm:px-3 lg:border-r lg:border-slate-200" aria-labelledby="new-test-launch-heading">
    <style>{`@keyframes ksolLaunchNewPulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } } @media (prefers-reduced-motion: no-preference) { .ksol-launch-new { animation: ksolLaunchNewPulse 1.4s ease-in-out infinite; } }`}</style>
    <header className="flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-x-1 gap-y-1 border-b-2 border-[#4c117e] py-2 text-[#351054]">
      <h3 id="new-test-launch-heading" className="flex min-w-0 items-center gap-1.5 text-sm font-extrabold sm:text-base"><Activity className="h-5 w-5 shrink-0" aria-hidden="true"/>{language==='en'?'Latest Test Updates':'नवीनतम टेस्ट अपडेट्स'}</h3>
      <a href={base+'/online-tests/'} className="inline-flex min-h-8 shrink-0 items-center gap-0.5 text-xs font-semibold text-[#4c117e] hover:underline">{language==='en'?'All tests':'सभी टेस्ट'}<ChevronRight className="h-3.5 w-3.5" aria-hidden="true"/></a>
    </header>
    <div role="region" aria-labelledby="new-test-launch-heading" tabIndex={0} style={{fontFamily:language==='hi'?'"Noto Sans Devanagari", "Nirmala UI", system-ui, sans-serif':'system-ui, -apple-system, "Segoe UI", sans-serif'}} className="min-h-0 max-h-64 overflow-y-auto overflow-x-hidden px-1.5 [scrollbar-width:thin] focus-visible:outline focus-visible:outline-2 focus-visible:outline-purple-600 lg:max-h-none lg:flex-1">
    {status==='loading'&&<p role="status" className="sr-only">{language==='en'?'Loading tests…':'टेस्ट लोड हो रहे हैं…'}</p>}
    {status==='error'&&<p role="status" className="py-3 text-sm text-slate-600">{language==='en'?'Test updates temporarily unavailable.':'टेस्ट अपडेट अभी उपलब्ध नहीं हैं।'}</p>}
    {status==='ready'&&!tests.length&&<p className="py-3 text-sm text-slate-500">{language==='en'?'No published tests yet.':'अभी कोई प्रकाशित टेस्ट नहीं है।'}</p>}
    <ol className="list-none">{tests.map((test,index)=>renderTest(test,index<4))}</ol>
    </div>
  </section>;
};


// A fixed preview frame preserves the document aspect ratio and page boundaries.
const coverKey=(item:Presentation)=>item.id+':'+item.updated_at;
const LatestPresentationCovers: React.FC<{ onNavigate: (section: string) => void }> = ({ onNavigate }) => {
  const {language}=useLanguage();
  const en=language==='en';
  const [items,setItems]=useState<Presentation[]>([]);
  const [covers,setCovers]=useState<Record<string,string>>({});
  const coverRef=useRef<HTMLElement>(null);
  const [nearView,setNearView]=useState(false);
  const [catalogueActivated,setCatalogueActivated]=useState(false);
  const nearViewRef=useRef(false);
  const [inView,setInView]=useState(false);
  const [controlsVisible,setControlsVisible]=useState(false);
  const screenRef=useRef<HTMLDivElement>(null);
  const controlsTimer=useRef<number|undefined>(undefined);
  const hideControls=React.useCallback(()=>{
    window.clearTimeout(controlsTimer.current);
    setControlsVisible(false);
  },[]);
  const showControls=React.useCallback(()=>{
    setControlsVisible(true);
    window.clearTimeout(controlsTimer.current);
    controlsTimer.current=window.setTimeout(()=>{
      // Keep keyboard-focused controls visible until focus leaves the board.
      if(!screenRef.current?.querySelector(':focus-visible'))setControlsVisible(false);
    },3000);
  },[]);
  useEffect(()=>{
    const node=coverRef.current;
    if(!node||typeof IntersectionObserver==='undefined'){nearViewRef.current=true;setNearView(true);setCatalogueActivated(true);setInView(true);return;}
    const near=new IntersectionObserver(entries=>{const close=entries.some(e=>e.isIntersecting);nearViewRef.current=close;setNearView(close);if(close)setCatalogueActivated(true);},{rootMargin:'300px'});
    const visible=new IntersectionObserver(entries=>setInView(entries.some(e=>e.isIntersecting)),{threshold:0.05});
    near.observe(node);visible.observe(node);return()=>{near.disconnect();visible.disconnect();};
  },[]);
  const cache=useRef(new Map<string,string>());
  const [position,setPosition]=useState<{current:string;previous:string;direction:1|-1}>({current:'',previous:'',direction:1});
  const [paused,setPaused]=useState(false);
  const touchOrigin=useRef<{x:number;y:number}|null>(null);
  const suppressTapUntil=useRef(0);
  const transitionUntil=useRef(0);
  const [loading,setLoading]=useState(true);
  const [catalogueFailed,setCatalogueFailed]=useState(false);
  const [coverFailed,setCoverFailed]=useState(false);
  const [activeId,setActiveId]=useState<string|null>(null);
  useEffect(()=>{
    if(!catalogueActivated)return;
    let alive=true,inFlight=false,lastStarted=0;
    const refresh=async()=>{
      if(!alive||inFlight||!nearViewRef.current||Date.now()-lastStarted<180000)return;
      inFlight=true;lastStarted=Date.now();
      try{
        const {data,error}=await requireSupabase().from('ksol_presentations')
          .select('*').eq('published',true).eq('status','ready')
          .order('created_at',{ascending:false}).order('id',{ascending:false}).limit(4);
        if(error)throw error;
        if(alive){const next=(data??[]) as Presentation[];setItems(previous=>JSON.stringify(previous)===JSON.stringify(next)?previous:next);setCatalogueFailed(false);}
      }catch{if(alive)setCatalogueFailed(true);}
      finally{inFlight=false;if(alive)setLoading(false);}
    };
    const visibleRefresh=()=>{if(document.visibilityState==='visible')void refresh();};
    void refresh();
    const timer=window.setInterval(visibleRefresh,180000);
    window.addEventListener('focus',visibleRefresh);
    document.addEventListener('visibilitychange',visibleRefresh);
    return()=>{alive=false;window.clearInterval(timer);window.removeEventListener('focus',visibleRefresh);document.removeEventListener('visibilitychange',visibleRefresh);};
  },[catalogueActivated]);
  const catalogueKey=items.map(coverKey).join('|');
  useEffect(()=>{
    let alive=true,inFlight=false;
    const allowed=new Set(items.map(coverKey));
    for(const [key,url] of cache.current){
      if(!allowed.has(key)){URL.revokeObjectURL(url);cache.current.delete(key);}
    }
    setCovers(Object.fromEntries(cache.current));
    setCoverFailed(false);
    const preload=async()=>{
      if(!alive||inFlight||!nearView||document.hidden)return;
      inFlight=true;
      let failed=false;
      try{
        // Load the newest cover first; avoid competing full-resolution downloads.
        for(const p of items.filter(p=>!cache.current.has(coverKey(p)))){
          if(!alive||document.hidden)break;
          let url='';
          try{
            const blob=await fetchSlideCover(p.id);
            if(!alive)return;
            url=URL.createObjectURL(blob);
            const image=new Image();
            image.src=url;
            await image.decode();
            if(!alive){URL.revokeObjectURL(url);return;}
            cache.current.set(coverKey(p),url);
            setCovers(Object.fromEntries(cache.current));
          }catch{if(url)URL.revokeObjectURL(url);failed=true;}
          // Allow the visible cover to paint before requesting another full image.
          if(alive)await new Promise<void>(resolve=>window.setTimeout(resolve,400));
        }
      }finally{inFlight=false;if(alive)setCoverFailed(failed);}
    };
    void preload();
    const retry=()=>{if(document.visibilityState==='visible')void preload();};
    const timer=window.setInterval(retry,30000);
    document.addEventListener('visibilitychange',retry);
    return()=>{alive=false;window.clearInterval(timer);document.removeEventListener('visibilitychange',retry);};
  },[catalogueKey,nearView]);
  useEffect(()=>()=>{for(const url of cache.current.values())URL.revokeObjectURL(url);cache.current.clear();},[]);
  const ready=items.filter(p=>Boolean(covers[coverKey(p)]));
  const readyKey=ready.map(coverKey).join('|');
  const current=ready.find(p=>coverKey(p)===position.current)??ready[0];
  const previous=ready.find(p=>coverKey(p)===position.previous);
  const currentKey=current?coverKey(current):'';
  const currentIndex=ready.findIndex(p=>coverKey(p)===currentKey);
  const active=items.find(p=>p.id===activeId);
  useEffect(()=>{
    if(position.current!==currentKey)setPosition({current:currentKey,previous:'',direction:1});
  },[position.current,currentKey]);
  const select=(key:string,direction:1|-1)=>{
    if(key===currentKey||!ready.some(p=>coverKey(p)===key)||Date.now()<transitionUntil.current)return;
    transitionUntil.current=Date.now()+700;
    setPosition({current:key,previous:currentKey,direction});
  };
  const move=(direction:1|-1)=>{
    if(ready.length>1)select(coverKey(ready[(currentIndex+direction+ready.length)%ready.length]),direction);
  };
  // Interval scheduling resumes after a tab becomes visible, without animating in the background.
  useEffect(()=>{
    if(paused||activeId||!inView||ready.length<2||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const timer=window.setInterval(()=>{if(document.visibilityState==='visible'&&Date.now()>=transitionUntil.current){transitionUntil.current=Date.now()+700;setPosition(p=>{
      const i=ready.findIndex(item=>coverKey(item)===p.current);
      if(i<0)return p;
      return {current:coverKey(ready[(i+1)%ready.length]),previous:p.current,direction:1};
    });}},6000);
    return()=>window.clearInterval(timer);
  },[paused,activeId,inView,readyKey,currentKey]);
  useEffect(()=>{if(activeId&&!active)setActiveId(null);},[activeId,active]);
  const onTouchStart=(event:React.TouchEvent<HTMLButtonElement>)=>{
    const touch=event.touches[0];touchOrigin.current=event.touches.length===1&&touch?{x:touch.clientX,y:touch.clientY}:null;
  };
  const onTouchEnd=(event:React.TouchEvent<HTMLButtonElement>)=>{
    const start=touchOrigin.current,touch=event.changedTouches[0];touchOrigin.current=null;
    if(!start||!touch||ready.length<2)return;
    const dx=touch.clientX-start.x,dy=touch.clientY-start.y;
    if(Math.abs(dx)>=40&&Math.abs(dx)>Math.abs(dy)*1.5){suppressTapUntil.current=Date.now()+800;move(dx<0?1:-1);showControls();}
  };
  const animated=Boolean(previous&&current&&position.current===currentKey&&position.previous!==currentKey);
  const motion=position.direction===1?'ksol-cover-forward':'ksol-cover-backward';
  const preview=current??items[0];
  const hasPreview=Boolean(preview);
  useEffect(()=>{
    if(inView&&hasPreview&&!activeId)showControls();else hideControls();
    return()=>window.clearTimeout(controlsTimer.current);
  },[inView,hasPreview,activeId,showControls,hideControls]);
  return <aside ref={coverRef} aria-label={en?'Latest study materials':'नवीनतम अध्ययन सामग्री'} className="flex min-h-0 min-w-0 flex-col px-2 py-1 md:col-span-2 lg:col-span-1 lg:pl-3 lg:pr-1">
    <style>{`
      @keyframes ksolCoverInRight{from{transform:translateX(100%)}to{transform:translateX(0)}}
      @keyframes ksolCoverOutLeft{from{transform:translateX(0)}to{transform:translateX(-100%)}}
      @keyframes ksolCoverInLeft{from{transform:translateX(-100%)}to{transform:translateX(0)}}
      @keyframes ksolCoverOutRight{from{transform:translateX(0)}to{transform:translateX(100%)}}
      .ksol-cover-forward .ksol-cover-enter{animation:ksolCoverInRight 700ms cubic-bezier(.22,.61,.36,1) both}
      .ksol-cover-forward .ksol-cover-exit{animation:ksolCoverOutLeft 700ms cubic-bezier(.22,.61,.36,1) both}
      .ksol-cover-backward .ksol-cover-enter{animation:ksolCoverInLeft 700ms cubic-bezier(.22,.61,.36,1) both}
      .ksol-cover-backward .ksol-cover-exit{animation:ksolCoverOutRight 700ms cubic-bezier(.22,.61,.36,1) both}
      @media(prefers-reduced-motion:reduce){.ksol-cover-enter,.ksol-cover-exit{animation:none!important}.ksol-cover-exit{visibility:hidden}}
    `}</style>
    <div className="relative flex w-full min-h-0 flex-col overflow-hidden lg:flex-1" style={{background:"linear-gradient(155deg,#424852 0%,#242932 12%,#171b22 65%,#2c323b 100%)",border:"1px solid #555d68",borderRadius:12,padding:"clamp(5px,0.55vw,9px)",paddingBottom:0,boxShadow:"0 4px 9px rgba(15,23,42,.28), inset 0 1px 1px rgba(255,255,255,.24), inset 0 -1px 2px rgba(0,0,0,.7)"}}>
    <div ref={screenRef} onPointerEnter={e=>{if(e.pointerType==="mouse")showControls();}} onPointerMove={e=>{if(e.pointerType==="mouse")showControls();}} onFocusCapture={e=>{if(e.target.matches(":focus-visible"))showControls();}} onBlurCapture={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))hideControls();}} className="group relative isolate aspect-video w-full overflow-hidden lg:min-h-0 lg:flex-1 lg:aspect-auto" style={{background:"#101419",border:"1px solid #080a0e",borderRadius:5,boxShadow:"0 0 0 1px #343a42,inset 0 0 4px rgba(0,0,0,.45)"}} aria-roledescription="carousel">
    <button type="button" disabled={!preview} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} onTouchCancel={()=>{touchOrigin.current=null;}} onClick={e=>{if(!preview||Date.now()<suppressTapUntil.current)return;if(!controlsVisible&&e.detail!==0){showControls();return;}setActiveId(preview.id);}} aria-label={preview?(en?'Open material: ':'सामग्री खोलें: ')+preview.title:(en?'Study material preview':'अध्ययन सामग्री पूर्वावलोकन')} className="absolute inset-0 block h-full w-full touch-pan-y touch-pinch-zoom overflow-hidden bg-[#101419] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-600">
      {current?<div className={'absolute inset-0 overflow-hidden '+(animated?motion:'')}>
        {animated&&previous&&<div key={'out:'+coverKey(previous)+':'+currentKey} aria-hidden="true" className="ksol-cover-exit absolute inset-0 bg-[#101419]"><img src={covers[coverKey(previous)]} alt="" draggable={false} className="h-full w-full object-contain"/></div>}
        <div key={'in:'+currentKey} className={'absolute inset-0 bg-[#101419] '+(animated?'ksol-cover-enter':'')}><img src={covers[currentKey]} alt={current.title} draggable={false} className="h-full w-full object-contain"/></div>
      </div>:<span className="absolute inset-0 flex items-center justify-center px-4 text-center text-sm text-slate-300">{loading?<span role="status" className="sr-only">{en?'Loading study materials…':'अध्ययन सामग्री लोड हो रही है…'}</span>:catalogueFailed?(en?'Study materials temporarily unavailable. Retrying automatically.':'अध्ययन सामग्री अभी उपलब्ध नहीं है। पुनः प्रयास जारी है।'):items.length?(coverFailed?(en?'Cover temporarily unavailable. Retrying automatically.':'कवर अभी उपलब्ध नहीं है। पुनः प्रयास जारी है।'):<span role="status" className="sr-only">{en?'Preparing preview…':'पूर्वावलोकन तैयार हो रहा है…'}</span>):(en?'New published study materials will appear here.':'नई प्रकाशित अध्ययन सामग्री यहाँ दिखाई देगी।')}</span>}
    </button>
    <div className="ksol-board-controls pointer-events-none absolute inset-0 z-10 transition-opacity duration-200 motion-reduce:transition-none" data-visible={controlsVisible} style={{opacity:controlsVisible?1:0,visibility:controlsVisible?"visible":"hidden",transition:"opacity 200ms ease, visibility 200ms"}} inert={!controlsVisible}>
    {preview&&<button type="button" onClick={()=>{showControls();setActiveId(preview.id);}} aria-label={en?'Open full view':'पूरा दृश्य खोलें'} className="pointer-events-auto absolute left-2 top-2 z-20 flex items-center gap-1 rounded-lg bg-slate-950/85 px-2.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-sky-900 focus-visible:ring-2 focus-visible:ring-white"><Maximize size={15}/>{en?'Full View':'पूरा दृश्य'}</button>}
    {items.length>1&&<>
      <div className="pointer-events-none absolute right-2 top-2 z-10 flex items-center gap-1.5 sm:right-3 sm:top-3">
        {current&&<span className="rounded-full bg-slate-950/65 px-2 py-1 text-[10px] font-semibold tabular-nums text-white shadow-sm sm:text-xs" aria-label={en?'Current slide':'वर्तमान स्लाइड'}>{items.findIndex(p=>p.id===current.id)+1}/{items.length}</span>}
        <button type="button" onClick={()=>{setPaused(p=>!p);showControls();}} aria-label={paused?(en?'Resume slideshow':'स्लाइड शो चलाएँ'):(en?'Pause slideshow':'स्लाइड शो रोकें')} aria-pressed={paused} className="pointer-events-auto grid h-8 w-8 place-items-center rounded-full bg-slate-950/65 text-white shadow-sm hover:bg-slate-950/85 focus-visible:ring-2 focus-visible:ring-white">{paused?<Play size={14}/>:<Pause size={14}/>}</button>
      </div>
      <button type="button" onClick={()=>{move(-1);showControls();}} disabled={ready.length<2} aria-label={en?'Previous cover':'पिछला कवर'} className="pointer-events-auto absolute left-2 top-1/2 z-10 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-slate-950/55 text-white shadow-sm hover:bg-slate-950/80 focus-visible:ring-2 focus-visible:ring-white disabled:opacity-30"><ChevronLeft size={21}/></button>
      <button type="button" onClick={()=>{move(1);showControls();}} disabled={ready.length<2} aria-label={en?'Next cover':'अगला कवर'} className="pointer-events-auto absolute right-2 top-1/2 z-10 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-slate-950/55 text-white shadow-sm hover:bg-slate-950/80 focus-visible:ring-2 focus-visible:ring-white disabled:opacity-30"><ChevronRight size={21}/></button>
      <div className="pointer-events-auto absolute bottom-2 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-full bg-slate-950/60 px-1.5 shadow-sm" role="group" aria-label={en?'Choose cover':'कवर चुनें'}>
        {items.map(p=><button type="button" key={p.id} disabled={!covers[coverKey(p)]} onClick={()=>{select(coverKey(p),ready.findIndex(x=>x.id===p.id)>currentIndex?1:-1);showControls();}} aria-label={p.title} aria-pressed={coverKey(p)===currentKey} className="grid h-8 min-w-8 place-items-center rounded-full px-1.5 focus-visible:ring-2 focus-visible:ring-white disabled:opacity-30"><span aria-hidden="true" className={'block h-1.5 rounded-full transition-[width,background-color] duration-300 '+(coverKey(p)===currentKey?'w-5 bg-white':'w-1.5 bg-white/55')}/></button>)}
      </div>
    </>}
    </div>
    </div>
    <div className="grid min-h-6 shrink-0 grid-cols-[auto_minmax(0,1fr)_minmax(0,auto)] items-center gap-1 px-1 py-0 text-white sm:gap-2" style={{borderTop:"1px solid rgba(255,255,255,.06)"}}><span aria-hidden="true" className="flex items-center gap-1 text-[9px] font-semibold tracking-wider text-slate-300"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400"/> KSOL</span><h2 className="min-w-0 text-center text-[10px] font-semibold leading-tight text-white sm:text-xs">{en?'Latest Study Materials':'नवीनतम अध्ययन सामग्री'}</h2><button type="button" onClick={()=>onNavigate('materials')} className="min-h-6 text-right text-[9px] font-medium leading-tight text-[#ffd397] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-white sm:text-[11px]">{en?'All Study Materials':'सभी अध्ययन सामग्री'} ›</button></div>
    </div>
    {catalogueFailed&&current&&<p className="px-3 pb-2 text-xs text-slate-500" role="status">{en?'Updates temporarily unavailable.':'नए अपडेट अभी उपलब्ध नहीं हैं।'}</p>}
    {active&&<React.Suspense fallback={<div role="status" className="sr-only">{en?'Loading viewer…':'व्यूअर लोड हो रहा है…'}</div>}><PresentationViewer key={active.id+':'+active.updated_at} item={active} en={en} onClose={()=>setActiveId(null)}/></React.Suspense>}
  </aside>;
};

// Homepage-only video announcement. Preserve the existing PPT viewer as a fallback
// until the original banner is deployed; no presentation records are modified.
const HomeVideoLectureBanner: React.FC<NoticeBoardProps> = ({onNavigate}) => {
  const {language}=useLanguage();
  const en=language==='en';
  const src=import.meta.env.BASE_URL+'images/video-lectures-coming-soon.webp';
  const [available,setAvailable]=useState(false);
  useEffect(()=>{
    let alive=true;
    const image=new Image();
    image.onload=()=>{if(alive)setAvailable(true);};
    image.onerror=()=>{if(alive)setAvailable(false);};
    image.src=src;
    return()=>{alive=false;image.onload=null;image.onerror=null;};
  },[src]);
  if(!available)return <LatestPresentationCovers onNavigate={onNavigate}/>;
  return <aside aria-label={en?'Video lectures coming soon':'वीडियो लेक्चर्स जल्द आ रहे हैं'} className="flex min-h-0 min-w-0 flex-col px-2 py-1 md:col-span-2 lg:col-span-1 lg:pl-3 lg:pr-1">
    <div className="relative flex w-full min-h-0 flex-col overflow-hidden lg:flex-1" style={{background:"linear-gradient(155deg,#424852 0%,#242932 12%,#171b22 65%,#2c323b 100%)",border:"1px solid #555d68",borderRadius:12,padding:"clamp(5px,0.55vw,9px)",paddingBottom:0,boxShadow:"0 4px 9px rgba(15,23,42,.28), inset 0 1px 1px rgba(255,255,255,.24), inset 0 -1px 2px rgba(0,0,0,.7)"}}>
      <div className="relative isolate aspect-video w-full overflow-hidden bg-[#101419] lg:min-h-0 lg:flex-1 lg:aspect-auto" style={{border:"1px solid #080a0e",borderRadius:5}}>
        <img src={src} alt={en?'Krishan Sir Online Learning — Video Lectures Coming Soon':'कृष्ण सर ऑनलाइन लर्निंग — वीडियो लेक्चर्स जल्द आ रहे हैं'} width={1672} height={941} draggable={false} onError={()=>setAvailable(false)} className="absolute inset-0 h-full w-full object-contain"/>
      </div>
      <div className="grid min-h-6 shrink-0 grid-cols-[auto_minmax(0,1fr)_minmax(0,auto)] items-center gap-1 px-1 text-white sm:gap-2" style={{borderTop:"1px solid rgba(255,255,255,.06)"}}>
        <span aria-hidden="true" className="flex items-center gap-1 text-[9px] font-semibold tracking-wider text-slate-300"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400"/> KSOL</span>
        <h2 className="min-w-0 text-center text-[10px] font-semibold leading-tight text-white sm:text-xs">{en?'Video Lectures — Coming Soon':'वीडियो लेक्चर्स — जल्द आ रहे हैं'}</h2>
        <button type="button" onClick={()=>onNavigate('materials')} className="min-h-6 text-right text-[9px] font-medium leading-tight text-[#ffd397] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-white sm:text-[11px]">{en?'All Study Materials':'सभी अध्ययन सामग्री'} ›</button>
      </div>
    </div>
  </aside>;
};

export const NoticeBoard: React.FC<NoticeBoardProps> = ({ onNavigate }) => {
  const { language } = useLanguage();
  const [notices, setNotices] = useState<PublicNotice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    // Keep the published content visible during background revalidation.
    void (async () => {
      try {
        const { data, error: queryError } = await requireSupabase()
          .from('site_notices')
          .select('id,title,details,category,link,published_at,display_order,is_pinned,starts_at,expires_at,show_on_homepage')
          .eq('is_published', true)
          .eq('show_on_homepage', true)
          .order('is_pinned', { ascending: false })
          .order('display_order', { ascending: true })
          .order('published_at', { ascending: false })
          .limit(200);
        if (queryError) throw queryError;
        if (!active) return;
        setError(false);
        setNotices((data ?? []).map((row: any) => ({
          id: row.id,
          title: row.title ?? {},
          details: row.details ?? {},
          category: row.category ?? 'Notice',
          date: row.published_at ? new Date(row.published_at).toLocaleDateString(language === 'hi' ? 'hi-IN' : 'en-IN') : undefined,
          publishedAt: row.published_at,
          link: row.link,
          isPinned: Boolean(row.is_pinned),
          startsAt: row.starts_at,
          expiresAt: row.expires_at,
        })));
      } catch (err) {
        console.error('Unable to load published notices from Supabase:', err);
        if (active) setError(true);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [refreshKey, language]);

  // Public notices revalidate only while visible, without a persistent socket.
  // Scheduled start/expiry boundaries are still handled separately below.
  useEffect(() => {
    const interval=120000;
    let lastRefresh=Date.now();
    const refreshWhenVisible=()=>{
      if(document.visibilityState==='visible'&&Date.now()-lastRefresh>=interval){
        lastRefresh=Date.now();setRefreshKey(key=>key+1);
      }
    };
    const noticeTimer=window.setInterval(refreshWhenVisible,interval);
    window.addEventListener('focus',refreshWhenVisible);
    document.addEventListener('visibilitychange',refreshWhenVisible);
    return()=>{
      window.clearInterval(noticeTimer);
      window.removeEventListener('focus',refreshWhenVisible);
      document.removeEventListener('visibilitychange',refreshWhenVisible);
    };
  }, []);

  // Refresh exactly when a scheduled announcement starts or expires.
  useEffect(() => {
    const nextBoundary = notices
      .flatMap((notice) => [notice.startsAt, notice.expiresAt])
      .filter((value): value is string => Boolean(value))
      .map((value) => new Date(value).getTime())
      .filter((time) => Number.isFinite(time) && time > Date.now())
      .sort((a, b) => a - b)[0];
    if (!nextBoundary) return;
    const delay = Math.min(Math.max(0, nextBoundary - Date.now() + 1000), 2147483000);
    const timer = window.setTimeout(() => setRefreshKey((key) => key + 1), delay);
    return () => window.clearTimeout(timer);
  }, [notices]);

  const visibleNotices = notices
    .filter((notice) => {
      // Test launch notices duplicate the live published-test feed. Keep their database records intact.
      if (notice.category.trim().toLowerCase() === 'test update') return false;
      const now = Date.now();
      const hasStarted = !notice.startsAt || new Date(notice.startsAt).getTime() <= now;
      const hasNotExpired = !notice.expiresAt || new Date(notice.expiresAt).getTime() > now;
      return hasStarted && hasNotExpired;
    })
    .slice(0, 200);

  const openNoticeLink = (link?: string | null) => {
    if (!link) return;
    if (link.startsWith('#')) {
      onNavigate(link.slice(1) || 'home');
      return;
    }
    window.open(link, '_blank', 'noopener,noreferrer');
  };

  return (
    <section className="relative isolate w-full overflow-hidden border-b border-slate-200 bg-white py-2 sm:py-3">
      <div className="relative mx-auto grid w-full min-w-0 max-w-7xl grid-cols-1 gap-0 divide-y divide-slate-200 bg-white md:grid-cols-2 md:items-stretch md:divide-y-0 lg:h-[calc(min(27vw,21.6rem)_+_28px)] lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(0,26fr)_minmax(0,26fr)_minmax(0,48fr)]">

          <section aria-labelledby="announcements-heading" className="flex min-h-0 min-w-0 flex-col overflow-hidden px-2 py-1 sm:px-3 md:border-r md:border-slate-200">
            <header className="flex min-h-12 shrink-0 items-center gap-2 rounded-sm border-b-2 border-orange-400 bg-[#4c117e] px-2 py-2 text-white">
              <Megaphone className="h-5 w-5 shrink-0 text-[#ffd48c]" aria-hidden="true"/>
              <h2 id="announcements-heading" className="min-w-0 flex-1 text-sm font-extrabold sm:text-base">{language === 'en' ? 'Announcements & Notices' : 'सूचनाएँ एवं घोषणाएँ'}</h2>
              <BellRing className="h-4 w-4 shrink-0 text-[#ffd48c]" aria-hidden="true"/>
            </header>
            <div role="region" aria-labelledby="announcements-heading" tabIndex={0} style={{fontFamily:language==='hi'?'"Noto Sans Devanagari", "Nirmala UI", system-ui, sans-serif':'system-ui, -apple-system, "Segoe UI", sans-serif'}} className="min-h-0 min-w-0 max-h-64 overflow-y-auto overflow-x-hidden py-1 pr-1 [scrollbar-width:thin] focus-visible:outline focus-visible:outline-2 focus-visible:outline-purple-600 lg:max-h-none lg:flex-1">
              {loading && !visibleNotices.length && <p role="status" className="sr-only">{language === 'en' ? 'Loading announcements…' : 'सूचनाएँ लोड हो रही हैं…'}</p>}
              {error && !visibleNotices.length && <p role="status" className="p-2 text-xs text-slate-600">{language === 'en' ? 'Announcements temporarily unavailable. Retrying automatically.' : 'सूचनाएँ अभी उपलब्ध नहीं हैं। पुनः प्रयास जारी है।'}</p>}
              {!loading && !error && !visibleNotices.length && <p className="p-2 text-xs text-slate-500">{language==='en'?'No announcements at present.':'वर्तमान में कोई नई सूचना नहीं है।'}</p>}
              <div className="ml-1.5 mt-2 border-l-2 border-[#d9c6e8] pl-3">
              {visibleNotices.map(notice=>{
                const title=localized(notice.title,language),details=localized(notice.details,language);
                const isHtet=notice.link==='https://krishansir.online/all-exams/?exam=htet#htet-mission-success';
                const age=notice.publishedAt?Date.now()-new Date(notice.publishedAt).getTime():Infinity;
                const isNew=age>=0&&age<7*24*60*60*1000;
                const NoticeIcon=notice.category==='Exam'?GraduationCap:notice.category==='Test'||notice.category==='Result'?ClipboardCheck:Bell;
                return <article key={notice.id} className={'relative mb-2 min-w-0 border-b border-slate-200 px-2.5 py-3 '+(notice.isPinned?'border-t-2 border-t-orange-400 bg-gradient-to-br from-[#f2e8fa] via-[#fcf8ff] to-[#fff5df]':'hover:bg-purple-50/40')}>
                  <span aria-hidden="true" className={'absolute -left-[19px] top-4 h-3 w-3 rounded-full border-2 border-white '+(notice.isPinned?'bg-orange-500':'bg-purple-500')}/>
                  <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] leading-tight">
                    {isNew&&<span className="font-bold tracking-wide text-red-700">{isHtet?'NEW LAUNCH':'NEW'}</span>}
                    <span className="font-medium text-slate-600">{notice.category}</span>{notice.date&&<span className="ml-auto whitespace-nowrap text-[10px] text-slate-600">{notice.date}</span>}
                    {notice.isPinned&&<span className="inline-flex items-center gap-0.5 font-semibold text-orange-800"><Pin className="h-3 w-3" aria-hidden="true"/>{language==='en'?'Featured':'प्रमुख'}</span>}
                  </div>
                  <div className="flex min-w-0 items-start gap-2">
                    <span aria-hidden="true" className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center text-[#4c117e]"><NoticeIcon className="h-5 w-5"/></span>
                    <div className="min-w-0 flex-1">
                      <h3 className={'break-words font-semibold leading-snug '+(notice.isPinned?'text-base text-[#4c117e]':'text-sm text-slate-900')}>{title||(language==='en'?'Announcement':'सूचना')}</h3>
                      {details&&<p className="mt-2 break-words whitespace-pre-line text-xs font-normal leading-relaxed text-slate-700">{details}</p>}
                    </div>
                  </div>
                  {notice.link&&<button type="button" onClick={()=>openNoticeLink(notice.link)} className="mt-2 flex min-h-9 w-full items-center justify-between gap-1 border-t border-purple-200 pt-2 text-xs font-semibold text-[#4c117e] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-purple-700"><span>{isHtet?(language==='en'?'Explore Test Series':'टेस्ट सीरीज़ देखें'):(language==='en'?'Open Resource':'संसाधन देखें')}</span><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#4c117e] text-white"><ChevronRight className="h-4 w-4" aria-hidden="true"/></span></button>}
                </article>;
              })}
              </div>
            </div>
          </section>
          <LatestTestLaunches />
        <HomeVideoLectureBanner onNavigate={onNavigate} />
      </div>
    </section>
  );
};
