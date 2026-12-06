import React, { useEffect, useRef, useState, useMemo } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { ChevronLeft, ChevronRight, Play, Pause, Maximize, X, ArrowUpRight, Sparkles } from 'lucide-react';
import { type WebsiteConfig } from '../services/siteConfigService';
import { readHomeSlider, safeSlideHref } from '../services/homeSlider';
import { requireSupabase } from '../lib/supabase';

interface HeroProps { onNavigate: (section: string) => void; config?: WebsiteConfig|null; }
type DisplaySlide={id:string;title:string;subtitle?:string;image?:string;href?:string;kind:'welcome'|'photo'|'test'|'material'|'notice'};
const localized=(value:unknown,en:boolean)=>typeof value==='string'?value: value&&typeof value==='object'?String((value as Record<string,unknown>)[en?'en':'hi']||(value as Record<string,unknown>)[en?'hi':'en']||''):'';
const base=import.meta.env.BASE_URL.replace(/\/$/,'');
export const Hero:React.FC<HeroProps>=({onNavigate,config})=>{
  const {language}=useLanguage(),en=language==='en';
  const custom=config?.hero||{};
  const settings=useMemo(()=>readHomeSlider(custom.sliderConfig),[custom.sliderConfig]);
  const copy=(key:string,fallback:string)=>custom[key]||fallback;
  const [autoSlides,setAutoSlides]=useState<DisplaySlide[]>([]);
  const [current,setCurrent]=useState(0);
  const [paused,setPaused]=useState(()=>typeof window!=='undefined'&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [hover,setHover]=useState(false);
  const [focused,setFocused]=useState(false);
  const [hidden,setHidden]=useState(()=>document.hidden);
  const dialog=useRef<HTMLDialogElement>(null);
  const [expanded,setExpanded]=useState(false);
  const touch=useRef<{x:number;y:number}|null>(null);
  useEffect(()=>{const update=()=>setHidden(document.hidden);document.addEventListener('visibilitychange',update);return()=>document.removeEventListener('visibilitychange',update);},[]);
  useEffect(()=>{
    let active=true,request=0;
    setAutoSlides([]);
    if(!settings.autoTests&&!settings.autoMaterials&&!settings.autoNotices)return;
    const refresh=async()=>{
      const seq=++request;
      try{
        const client=requireSupabase();
        const results=await Promise.allSettled([
          settings.autoTests?(async()=>{const {data,error}=await client.from('tests').select('id,title,class_level,audience_type,target_exam,subject,total_marks,duration_minutes').eq('is_published',true).order('updated_at',{ascending:false}).limit(1);if(error)throw error;const t=data?.[0];if(!t)return null;const params=new URLSearchParams({testId:t.id});if(t.audience_type==='competitive'&&t.target_exam)params.set('exam',t.target_exam);else if(t.class_level)params.set('class',String(t.class_level));return {id:'test-'+t.id,title:localized(t.title,en),subtitle:[t.target_exam||('Class '+t.class_level),t.subject,t.total_marks+' Marks',t.duration_minutes+' min'].filter(Boolean).join(' · '),href:'/online-tests/?'+params.toString(),kind:'test'} as DisplaySlide;})():Promise.resolve(null),
          settings.autoMaterials?(async()=>{const {data,error}=await client.from('ksol_presentations').select('id,title,subject,class_level').eq('published',true).eq('status','ready').order('created_at',{ascending:false}).limit(1);if(error)throw error;const t=data?.[0];return t?{id:'material-'+t.id,title:t.title,subtitle:t.subject+' · Class '+t.class_level,href:'/study-materials/',kind:'material'} as DisplaySlide:null;})():Promise.resolve(null),
          settings.autoNotices?(async()=>{const {data,error}=await client.from('site_notices').select('id,title,details,link,starts_at,expires_at').eq('is_published',true).eq('show_on_homepage',true).order('published_at',{ascending:false}).limit(15);if(error)throw error;const now=Date.now(),n=data?.find(x=>(!x.starts_at||Date.parse(x.starts_at)<=now)&&(!x.expires_at||Date.parse(x.expires_at)>now));return n?{id:'notice-'+n.id,title:localized(n.title,en),subtitle:localized(n.details,en).slice(0,200),href:safeSlideHref(n.link),kind:'notice'} as DisplaySlide:null;})():Promise.resolve(null)
        ]);
        if(active&&seq===request)setAutoSlides(results.flatMap(r=>r.status==='fulfilled'&&r.value?[r.value]:[]));
      }catch{if(active&&seq===request)setAutoSlides([]);}
    };
    void refresh();const timer=window.setInterval(()=>{if(!document.hidden)void refresh();},60000);
    return()=>{active=false;window.clearInterval(timer);};
  },[settings.autoTests,settings.autoMaterials,settings.autoNotices,en]);
  const slides:DisplaySlide[]=[{id:'welcome',kind:'welcome',title:copy(en?'titleEn':'titleHi',en?'Krishan Sir Online Learning':'कृष्ण सर ऑनलाइन लर्निंग')},...settings.slides.filter(s=>s.enabled).map(s=>({...s,kind:'photo' as const})),...autoSlides].slice(0,10);
  const count=slides.length,index=current%count,slide=slides[index];
  const move=(direction:number)=>setCurrent(i=>(i%count+direction+count)%count);
  const playing=settings.autoPlay&&!paused&&!hover&&!focused&&!hidden&&!expanded&&count>1;
  useEffect(()=>{if(!playing)return;const timer=window.setInterval(()=>setCurrent(i=>(i+1)%count),settings.seconds*1000);return()=>window.clearInterval(timer);},[playing,count,settings.seconds]);
  const heading=copy(en?'titleEn':'titleHi',en?'Krishan Sir Online Learning':'कृष्ण सर ऑनलाइन लर्निंग');
  const labels={welcome:en?'Welcome to free online education':'निःशुल्क ऑनलाइन शिक्षा में स्वागत',photo:en?'Latest photo / poster':'नवीनतम फोटो / पोस्टर',test:en?'Latest Online Test':'नवीनतम ऑनलाइन टेस्ट',material:en?'Latest Study Material':'नवीनतम अध्ययन सामग्री',notice:en?'Latest Announcement':'नवीनतम सूचना'};
  const control='inline-flex h-9 w-9 items-center justify-center rounded-full bg-slate-950/75 text-white hover:bg-slate-950 focus-visible:ring-2 focus-visible:ring-white';
  const display=(large=false)=><div className={'relative flex h-full w-full items-center justify-center overflow-hidden '+(slide.kind==='photo'?'bg-slate-950':'bg-gradient-to-br from-[#0b3979] via-[#134e79] to-[#087f8c]')}>
    {slide.kind==='welcome'?<div className="grid h-full w-full grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] items-center gap-3 p-4 text-white sm:gap-6 sm:p-8">
      <div className="min-w-0"><p className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-200 sm:text-sm"><Sparkles className="h-4 w-4"/>{labels.welcome}</p><h2 className="mt-2 text-xl font-extrabold leading-tight sm:text-4xl">{heading}</h2><p className="mt-2 text-xs text-sky-100 sm:text-base">{copy(en?'taglineEn':'taglineHi',en?'Learn • Practice • Improve • Succeed':'सीखें • अभ्यास करें • आगे बढ़ें')}</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={()=>{dialog.current?.close();onNavigate('tests');}} className="rounded-lg bg-white px-3 py-2 text-xs font-bold text-sky-950">{copy(en?'primaryCtaEn':'primaryCtaHi',en?'Explore Tests':'टेस्ट देखें')}</button><button type="button" onClick={()=>{dialog.current?.close();onNavigate('materials');}} className="rounded-lg border border-white/60 px-3 py-2 text-xs font-bold text-white">{copy(en?'secondaryCtaEn':'secondaryCtaHi',en?'Study Materials':'अध्ययन सामग्री')}</button></div></div>
      <img src={base+'/images/krishan-sir.png'} alt={en?'Krishan Kumar – TGT Social Science':'कृष्ण कुमार – टीजीटी सामाजिक विज्ञान'} className="max-h-full w-full rounded-xl object-contain" loading="eager"/>
    </div>:slide.image?<img src={slide.image} alt={slide.title||labels.photo} className="h-full w-full object-contain" draggable={false}/>:<div className="max-w-4xl p-7 text-center text-white sm:p-10"><p className="text-xs font-extrabold uppercase tracking-wide text-amber-200">{labels[slide.kind]}</p><h2 className="mt-3 break-words text-xl font-extrabold sm:text-4xl">{slide.title}</h2><p className="mt-3 line-clamp-3 text-xs text-sky-100 sm:text-lg">{slide.subtitle}</p></div>}
    {slide.kind!=='welcome'&&slide.href&&<a href={base+slide.href} className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-lg bg-white px-3 py-2 text-xs font-bold text-sky-950 shadow">{en?'Open':'खोलें'}<ArrowUpRight className="h-4 w-4"/></a>}
    {large&&slide.kind==='photo'&&slide.title&&<span className="absolute top-3 left-3 max-w-[70%] rounded bg-black/70 px-2 py-1 text-xs text-white">{slide.title}</span>}
  </div>;
  return <section aria-label={en?'Homepage welcome and latest updates':'मुख्य पृष्ठ स्वागत एवं नवीनतम अपडेट'} className="border-b border-sky-100 bg-[#eff6fb]">
    <div className="mx-auto max-w-7xl px-3 py-3 sm:px-6">
      <h1 className="mb-2 text-base font-extrabold text-sky-950 sm:text-xl">{heading}</h1>
      <div role="region" aria-roledescription="carousel" aria-label={en?'Homepage photo and poster slider':'फोटो एवं पोस्टर स्लाइडर'} tabIndex={0}
        onMouseEnter={()=>setHover(true)} onMouseLeave={()=>setHover(false)} onFocusCapture={()=>setFocused(true)} onBlurCapture={e=>{if(!e.currentTarget.contains(e.relatedTarget))setFocused(false);}}
        onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();move(e.key==='ArrowLeft'?-1:1);}}}
        onTouchStart={e=>{const t=e.touches[0];touch.current={x:t.clientX,y:t.clientY};}} onTouchEnd={e=>{const start=touch.current;touch.current=null;if(!start)return;const t=e.changedTouches[0],dx=t.clientX-start.x,dy=t.clientY-start.y;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy))move(dx>0?-1:1);}}
        className="relative isolate aspect-video min-h-[230px] max-h-[440px] overflow-hidden rounded-xl border border-sky-200 bg-slate-950 shadow-sm touch-pan-y">
        <div key={slide.id} className="h-full w-full motion-safe:animate-[ksolHeroIn_.35s_ease-out]">{display()}</div>
        <style>{'@keyframes ksolHeroIn{from{opacity:.35;transform:translateX(5px)}to{opacity:1;transform:translateX(0)}}'}</style>
        {count>1&&<><button type="button" aria-label={en?'Previous slide':'पिछली स्लाइड'} onClick={()=>move(-1)} className={control+' absolute left-2 top-1/2 -translate-y-1/2'}><ChevronLeft className="h-5 w-5"/></button><button type="button" aria-label={en?'Next slide':'अगली स्लाइड'} onClick={()=>move(1)} className={control+' absolute right-2 top-1/2 -translate-y-1/2'}><ChevronRight className="h-5 w-5"/></button></>}
        <div className="absolute right-2 top-2 flex items-center gap-1"><span className="rounded-full bg-black/70 px-2 py-1 text-xs font-semibold text-white">{index+1}/{count}</span>{count>1&&settings.autoPlay&&<button type="button" onClick={()=>setPaused(v=>!v)} aria-label={paused?'Play':'Pause'} className={control}>{paused?<Play className="h-4 w-4"/>:<Pause className="h-4 w-4"/>}</button>}<button type="button" onClick={()=>{dialog.current?.showModal();setExpanded(true);}} aria-label={en?'Full screen preview':'पूर्ण स्क्रीन पूर्वावलोकन'} className={control}><Maximize className="h-4 w-4"/></button></div>
        {count>1&&<div className="absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1 rounded-full bg-black/60 px-2 py-1">{slides.map((s,i)=><button key={s.id} type="button" aria-label={'Slide '+(i+1)} aria-current={i===index?'true':undefined} onClick={()=>setCurrent(i)} className={'h-4 min-w-4 rounded-full border border-white/60 '+(i===index?'bg-white':'bg-transparent')}/>)}</div>}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-slate-600 sm:text-sm">{copy(en?'descriptionEn':'descriptionHi',en?'A dedicated digital learning platform designed to make quality education accessible, engaging and meaningful for every learner.':'प्रत्येक विद्यार्थी तक गुणवत्तापूर्ण शिक्षा को सरल, रोचक और प्रभावी रूप में पहुँचाने के उद्देश्य से विकसित एक समर्पित डिजिटल शिक्षण मंच।')} {copy(en?'secondaryEn':'secondaryHi',en?'Explore bilingual study resources for Classes 6–12, Social Science, NCERT and HBSE, along with online tests, practice questions, current affairs and competitive exam preparation.':'कक्षा 6–12 के लिए द्विभाषी अध्ययन सामग्री, ऑनलाइन टेस्ट, अभ्यास प्रश्न, करेंट अफेयर्स और प्रतियोगी परीक्षा की तैयारी।')}</p>
      <dialog ref={dialog} onClose={()=>setExpanded(false)} className="fixed inset-0 m-auto h-[94dvh] w-[96vw] max-w-none overflow-hidden rounded-xl bg-slate-950 p-0 backdrop:bg-black/85">
        {expanded&&display(true)}
        <button type="button" onClick={()=>dialog.current?.close()} aria-label="Close preview" className={control+' absolute right-3 top-3'}><X className="h-5 w-5"/></button>
        {count>1&&<><button type="button" onClick={()=>move(-1)} aria-label="Previous slide" className={control+' absolute left-3 top-1/2'}><ChevronLeft/></button><button type="button" onClick={()=>move(1)} aria-label="Next slide" className={control+' absolute right-3 top-1/2'}><ChevronRight/></button></>}
      </dialog>
    </div>
  </section>;
};
