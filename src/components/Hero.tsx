import React, { useEffect, useRef, useState, useMemo } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { ChevronLeft, ChevronRight, Play, Pause, Maximize, X, ArrowUpRight, ZoomIn, ZoomOut } from 'lucide-react';
import { type WebsiteConfig } from '../services/siteConfigService';
import { readHomeSlider, safeSlideHref } from '../services/homeSlider';
import { requireSupabase } from '../lib/supabase';
import { OriginalWelcomeFrame } from './OriginalWelcomeFrame';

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
  const [transition,setTransition]=useState<{from:string;direction:number}|null>(null);
  const changing=useRef(false);
  const transitionTimer=useRef<number|undefined>(undefined);
  const imageNodes=useRef(new Map<string,HTMLImageElement>());
  const carouselRef=useRef<HTMLDivElement>(null);
  const welcomeRef=useRef<HTMLDivElement>(null);
  const [dimensions,setDimensions]=useState({width:0,welcomeHeight:0});
  const [imageRatios,setImageRatios]=useState<Record<string,number>>({});
  useEffect(()=>{
    const root=carouselRef.current,welcome=welcomeRef.current;
    if(!root||!welcome)return;
    const measure=()=>{
      const width=root.clientWidth,welcomeHeight=welcome.offsetHeight;
      setDimensions(old=>old.width===width&&old.welcomeHeight===welcomeHeight?old:{width,welcomeHeight});
    };
    measure();
    const observer=new ResizeObserver(measure);
    observer.observe(root);observer.observe(welcome);
    return()=>observer.disconnect();
  },[]);
  const rememberImageSize=(id:string,image:HTMLImageElement)=>{
    if(!image.naturalWidth||!image.naturalHeight)return;
    const ratio=image.naturalWidth/image.naturalHeight;
    setImageRatios(old=>old[id]===ratio?old:{...old,[id]:ratio});
  };
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;window.clearTimeout(transitionTimer.current);changing.current=false;};},[]);
  const [paused,setPaused]=useState(()=>typeof window!=='undefined'&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [hover,setHover]=useState(false);
  const [focused,setFocused]=useState(false);
  const [hidden,setHidden]=useState(()=>document.hidden);
  const dialog=useRef<HTMLDialogElement>(null);
  const [expanded,setExpanded]=useState(false);
  const [zoom,setZoom]=useState(1);
  const previewScroll=useRef<HTMLDivElement>(null);
  const swipeAt=useRef(0);
  const mobile=dimensions.width>0&&dimensions.width<768;
  const openPreview=()=>{if(Date.now()-swipeAt.current<400)return;setZoom(1);dialog.current?.showModal();setExpanded(true);};
  useEffect(()=>{setZoom(1);if(previewScroll.current){previewScroll.current.scrollLeft=0;previewScroll.current.scrollTop=0;}},[current]);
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
  const slides:DisplaySlide[]=[{id:'welcome',kind:'welcome' as const,title:copy(en?'titleEn':'titleHi',en?'Krishan Sir Online Learning':'कृष्ण सर ऑनलाइन लर्निंग')},...settings.slides.filter(s=>s.enabled).map(s=>({...s,kind:'photo' as const})),...autoSlides].slice(0,10);
  const count=slides.length,index=current%count,slide=slides[index];
  const ratio=slide.image?imageRatios[slide.image]:undefined;
  // Wide banners use their own full-width natural height instead of inheriting
  // the taller welcome panel. Taller/portrait images remain contained within
  // the original panel height, so no image is cropped or stretched.
  const frameHeight=dimensions.width&&dimensions.welcomeHeight
    ? slide.kind==='photo'&&ratio
      ? Math.max(1,Math.min(mobile?Math.max(dimensions.width,280):dimensions.welcomeHeight,Math.round(dimensions.width/ratio)))
      : dimensions.welcomeHeight
    : undefined;
  const slidesRef=useRef(slides);slidesRef.current=slides;
  const activeIdRef=useRef(slide.id);activeIdRef.current=slide.id;
  const choose=async(destination:number,direction:number)=>{
    if(changing.current||destination===index||!slides[destination])return;
    changing.current=true;
    const target=slides[destination],from=slide.id;
    const img=imageNodes.current.get(target.id);
    try{
      if(img&&target.image){await img.decode();rememberImageSize(target.image,img);}
    }catch{
      // Keep the current slide visible if the requested image has not decoded.
      changing.current=false;return;
    }
    if(!mounted.current||activeIdRef.current!==from){changing.current=false;return;}
    const nextIndex=slidesRef.current.findIndex(s=>s.id===target.id);
    if(nextIndex<0){changing.current=false;return;}
    const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(reduce){setTransition(null);setCurrent(nextIndex);changing.current=false;return;}
    setTransition({from,direction});
    setCurrent(nextIndex);
    window.clearTimeout(transitionTimer.current);
    transitionTimer.current=window.setTimeout(()=>{if(mounted.current)setTransition(null);changing.current=false;},680);
  };
  const move=(direction:number)=>void choose((index+direction+count)%count,direction);
  const playing=settings.autoPlay&&!paused&&(!hover||mobile)&&!focused&&!hidden&&!expanded&&count>1;
  useEffect(()=>{if(!playing)return;const timer=window.setInterval(()=>move(1),settings.seconds*1000);return()=>window.clearInterval(timer);},[playing,count,index,slide.id,settings.seconds]);
  const heading=copy(en?'titleEn':'titleHi',en?'Krishan Sir Online Learning':'कृष्ण सर ऑनलाइन लर्निंग');
  const labels={welcome:en?'Welcome to free online education':'निःशुल्क ऑनलाइन शिक्षा में स्वागत',photo:en?'Latest photo / poster':'नवीनतम फोटो / पोस्टर',test:en?'Latest Online Test':'नवीनतम ऑनलाइन टेस्ट',material:en?'Latest Study Material':'नवीनतम अध्ययन सामग्री',notice:en?'Latest Announcement':'नवीनतम सूचना'};
  const control='inline-flex h-7 w-7 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-slate-950/65 text-white hover:bg-slate-950 focus-visible:ring-2 focus-visible:ring-white';
  const display=(slide:DisplaySlide,large=false)=><div className={'relative flex h-full w-full items-center justify-center overflow-hidden '+(slide.kind==='photo'?'bg-slate-100':'bg-gradient-to-br from-[#0b3979] via-[#134e79] to-[#087f8c]')}>
    {slide.kind==='welcome'?<div className="h-full w-full overflow-y-auto bg-white"><OriginalWelcomeFrame config={config} secondaryHeading onNavigate={section=>{dialog.current?.close();onNavigate(section);}} /></div>:slide.image?<div className="relative isolate h-full w-full overflow-hidden bg-slate-100"><div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-25 blur-2xl" style={{backgroundImage:'url("'+slide.image+'")'}}/><img src={slide.image} alt={slide.title||labels.photo} className="relative block h-full w-full object-contain object-center" draggable={false} loading="eager" decoding="async" onLoad={e=>{if(slide.image)rememberImageSize(slide.image,e.currentTarget);}} ref={large?undefined:node=>{if(node)imageNodes.current.set(slide.id,node);else imageNodes.current.delete(slide.id);}}/></div>:<div className="max-w-4xl p-7 text-center text-white sm:p-10"><p className="text-xs font-extrabold uppercase tracking-wide text-amber-200">{labels[slide.kind]}</p><h2 className="mt-3 break-words text-xl font-extrabold sm:text-4xl">{slide.title}</h2><p className="mt-3 line-clamp-3 text-xs text-sky-100 sm:text-lg">{slide.subtitle}</p></div>}
    {slide.kind==='photo'&&!large&&<button type="button" onClick={openPreview} aria-label={en?'Enlarge poster':'पोस्टर बड़ा करके देखें'} className="absolute inset-0 z-[1] cursor-zoom-in bg-transparent focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"/>}
    {slide.kind!=='welcome'&&slide.href&&(!mobile||large||slide.kind!=='photo')&&<a href={base+slide.href} className="absolute z-[2] bottom-3 left-3 inline-flex items-center gap-1 rounded-lg bg-white px-3 py-2 text-xs font-bold text-sky-950 shadow">{en?'Open':'खोलें'}<ArrowUpRight className="h-4 w-4"/></a>}
    {large&&slide.kind==='photo'&&slide.title&&<span className="absolute top-3 left-3 max-w-[70%] rounded bg-black/70 px-2 py-1 text-xs text-white">{slide.title}</span>}
  </div>;
  return <section aria-label={en?'Homepage welcome and latest updates':'मुख्य पृष्ठ स्वागत एवं नवीनतम अपडेट'} className="border-b border-sky-100 bg-[#eff6fb]">
    <div className="relative">
      {slide.kind!=='welcome'&&<h1 className="sr-only">{heading}</h1>}
      <div ref={carouselRef} role="region" aria-roledescription="carousel" aria-label={en?'Homepage photo and poster slider':'फोटो एवं पोस्टर स्लाइडर'} tabIndex={0}
        onMouseEnter={()=>setHover(true)} onMouseLeave={()=>setHover(false)} onFocusCapture={()=>setFocused(true)} onBlurCapture={e=>{if(!e.currentTarget.contains(e.relatedTarget))setFocused(false);}}
        onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();move(e.key==='ArrowLeft'?-1:1);}}}
        onTouchStart={e=>{const t=e.touches[0];touch.current={x:t.clientX,y:t.clientY};}} onTouchEnd={e=>{const start=touch.current;touch.current=null;if(!start)return;const t=e.changedTouches[0],dx=t.clientX-start.x,dy=t.clientY-start.y;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)){swipeAt.current=Date.now();move(dx>0?-1:1);}}}
        className="relative isolate overflow-hidden touch-pan-y motion-safe:transition-[height] motion-safe:duration-[650ms] motion-safe:ease-in-out" style={frameHeight===undefined?undefined:{height:frameHeight}}>
        {/* Keep all slides mounted: incoming photos are decoded before changing the visible slide.
            The outgoing slide remains fully opaque underneath during the entire entrance. */}
        {slides.map(item=>{
          const active=item.id===slide.id,leaving=!active&&item.id===transition?.from;
          const layerClass=(item.kind==='welcome'?'relative w-full':'absolute inset-0')+' '+(active?'z-10 opacity-100':leaving?'z-[5] opacity-100 pointer-events-none':'z-0 opacity-0 pointer-events-none');
          return <div key={item.id} ref={item.kind==='welcome'?welcomeRef:undefined} className={layerClass} aria-hidden={!active||undefined} inert={!active}
            style={active&&transition?{animation:(transition.direction<0?'ksolHeroBack':'ksolHeroForward')+' 650ms cubic-bezier(.22,.61,.36,1) both'}:undefined}>
            {item.kind==='welcome'?<OriginalWelcomeFrame config={config} secondaryHeading={!active} onNavigate={onNavigate}/>:display(item)}
          </div>;
        })}
        <style>{`@keyframes ksolHeroForward{from{opacity:0;transform:translate3d(22px,0,0)}to{opacity:1;transform:translate3d(0,0,0)}}@keyframes ksolHeroBack{from{opacity:0;transform:translate3d(-22px,0,0)}to{opacity:1;transform:translate3d(0,0,0)}}@media(prefers-reduced-motion:reduce){[aria-roledescription="carousel"]>div{animation:none!important;transition:none!important;}}`}</style>
        {count>1&&<><button type="button" aria-label={en?'Previous slide':'पिछली स्लाइड'} onClick={()=>move(-1)} className={control+' absolute z-20 left-2 top-1/2 -translate-y-1/2'}><ChevronLeft className="h-5 w-5"/></button><button type="button" aria-label={en?'Next slide':'अगली स्लाइड'} onClick={()=>move(1)} className={control+' absolute z-20 right-2 top-1/2 -translate-y-1/2'}><ChevronRight className="h-5 w-5"/></button></>}
        <div className="absolute right-1 top-1 sm:right-2 sm:top-2 z-20 flex items-center gap-1"><span className="rounded-full bg-black/70 px-2 py-1 text-xs font-semibold text-white">{index+1}/{count}</span>{count>1&&settings.autoPlay&&<button type="button" onClick={()=>setPaused(v=>!v)} aria-label={paused?'Play':'Pause'} className={control}>{paused?<Play className="h-4 w-4"/>:<Pause className="h-4 w-4"/>}</button>}<button type="button" onClick={openPreview} aria-label={en?'Full screen preview':'पूर्ण स्क्रीन पूर्वावलोकन'} className={control}><Maximize className="h-4 w-4"/></button></div>
        {count>1&&<div className="absolute z-20 bottom-1 sm:bottom-2 left-1/2 flex -translate-x-1/2 gap-1 rounded-full bg-black/55 px-2 py-1">{slides.map((s,i)=><button key={s.id} type="button" aria-label={'Slide '+(i+1)} aria-current={i===index?'true':undefined} onClick={()=>void choose(i,i>index?1:-1)} className={'h-2.5 min-w-2.5 sm:h-3 sm:min-w-3 rounded-full border border-white/60 '+(i===index?'bg-white':'bg-transparent')}/>)}</div>}
      </div>
      {mobile&&slide.kind==='photo'&&<div className="flex items-center justify-between gap-2 bg-white px-3 py-2 border-t border-slate-100">
        <button type="button" onClick={openPreview} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-bold text-sky-800"><ZoomIn className="h-4 w-4"/>{en?'View full poster':'पूरा पोस्टर देखें'}</button>
        {slide.href&&<a href={base+slide.href} className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-sky-900 px-3 text-xs font-bold text-white">{en?'Open link':'लिंक खोलें'}<ArrowUpRight className="h-4 w-4"/></a>}
      </div>}
      <dialog ref={dialog} onClose={()=>{setExpanded(false);setZoom(1);}} className="fixed inset-0 m-auto h-[94dvh] w-[96vw] max-w-none overflow-hidden rounded-xl bg-slate-950 p-0 text-white backdrop:bg-black/85">
        {expanded&&<div className="flex h-full flex-col">
          <div className="flex min-h-12 shrink-0 items-center justify-between gap-2 bg-slate-900 px-2 py-1.5">
            <span className="min-w-0 truncate text-xs font-bold sm:text-sm">{slide.title||labels[slide.kind]} · {index+1}/{count}</span>
            <div className="flex shrink-0 items-center gap-1">
              {slide.kind==='photo'&&<><button type="button" disabled={zoom<=1} onClick={()=>setZoom(v=>Math.max(1,v-.5))} aria-label={en?'Zoom out':'छोटा करें'} className={control+' disabled:opacity-40'}><ZoomOut className="h-4 w-4"/></button><span className="w-10 text-center text-xs">{Math.round(zoom*100)}%</span><button type="button" disabled={zoom>=4} onClick={()=>setZoom(v=>Math.min(4,v+.5))} aria-label={en?'Zoom in':'बड़ा करें'} className={control+' disabled:opacity-40'}><ZoomIn className="h-4 w-4"/></button></>}
              <button type="button" onClick={()=>dialog.current?.close()} aria-label={en?'Close preview':'बंद करें'} className={control}><X className="h-5 w-5"/></button>
            </div>
          </div>
          <div ref={previewScroll} className="relative min-h-0 flex-1 overflow-auto overscroll-contain">
            {slide.image?<div className="grid min-h-full place-items-center" style={{width:zoom===1?'100%':(zoom*100)+'%',minHeight:'100%'}}><img src={slide.image} alt={slide.title||labels.photo} draggable={false} className="block h-auto w-full object-contain" style={zoom===1?{maxHeight:'calc(94dvh - 112px)'}:undefined}/></div>:display(slide,true)}
          </div>
          <div className="flex min-h-12 shrink-0 items-center justify-between gap-2 bg-slate-900 px-2 py-1.5">
            <button type="button" disabled={count<=1} onClick={()=>move(-1)} aria-label={en?'Previous slide':'पिछली स्लाइड'} className={control+' disabled:opacity-30'}><ChevronLeft/></button>
            {slide.href?<a href={base+slide.href} className="inline-flex items-center gap-1 rounded-lg bg-white px-4 py-2 text-xs font-bold text-sky-950">{en?'Open link':'लिंक खोलें'}<ArrowUpRight className="h-4 w-4"/></a>:<span className="text-xs text-slate-300">{slide.image?(en?'Zoom to read details':'विवरण पढ़ने के लिए Zoom करें'):''}</span>}
            <button type="button" disabled={count<=1} onClick={()=>move(1)} aria-label={en?'Next slide':'अगली स्लाइड'} className={control+' disabled:opacity-30'}><ChevronRight/></button>
          </div>
        </div>}
      </dialog>
    </div>
  </section>;
};
