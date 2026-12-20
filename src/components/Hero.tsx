import React, { useEffect, useRef, useState, useMemo } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { ChevronLeft, ChevronRight, Play, Pause, Maximize, X, ArrowUpRight, ZoomIn, ZoomOut } from 'lucide-react';
import { type WebsiteConfig } from '../services/siteConfigService';
import { readHomeSlider, safeSlideHref } from '../services/homeSlider';
import { requireSupabase } from '../lib/supabase';

interface HeroProps { onNavigate: (section: string) => void; config?: WebsiteConfig|null; configReady?: boolean; }
const POSTER_CACHE='ksol-home-posters-v1';
function cachedPosterConfig():string|undefined{
  try{const value=JSON.parse(localStorage.getItem(POSTER_CACHE)||'null');return typeof value?.raw==='string'&&value.raw.length<=1800000&&Date.now()-value.savedAt<86400000?value.raw:undefined;}catch{return undefined;}
}
type DisplaySlide={id:string;title:string;subtitle?:string;image?:string;href?:string;kind:'photo'|'test'|'material'|'notice'};
const localized=(value:unknown,en:boolean)=>typeof value==='string'?value: value&&typeof value==='object'?String((value as Record<string,unknown>)[en?'en':'hi']||(value as Record<string,unknown>)[en?'hi':'en']||''):'';
const base=import.meta.env.BASE_URL.replace(/\/$/,'');
export const Hero:React.FC<HeroProps>=({config,configReady=true})=>{
  const {language}=useLanguage(),en=language==='en';
  const custom=config?.hero||{};
  const [cachedConfig]=useState(cachedPosterConfig);
  const rawConfig=configReady?custom.sliderConfig:(custom.sliderConfig||cachedConfig);
  const settings=useMemo(()=>readHomeSlider(rawConfig),[rawConfig]);
  useEffect(()=>{
    if(!configReady)return;
    try{if(typeof custom.sliderConfig==='string'&&custom.sliderConfig.length<=1800000){if(cachedPosterConfig()!==custom.sliderConfig)localStorage.setItem(POSTER_CACHE,JSON.stringify({raw:custom.sliderConfig,savedAt:Date.now()}));}else localStorage.removeItem(POSTER_CACHE);}catch{/* cache is optional */}
  },[configReady,custom.sliderConfig]);
  const [autoSlides,setAutoSlides]=useState<DisplaySlide[]>([]);
  const [current,setCurrent]=useState(0);
  const [transition,setTransition]=useState<{from:string}|null>(null);
  const changing=useRef(false);
  const transitionTimer=useRef<number|undefined>(undefined);
  const imageNodes=useRef(new Map<string,HTMLImageElement>());
  const [imageSizes,setImageSizes]=useState<Record<string,{source:string;ratio:number}>>({});
  const [preloadId,setPreloadId]=useState<string|null>(null);
  const [inView,setInView]=useState(true);
  const carouselRef=useRef<HTMLDivElement>(null);
  const [controlsVisible,setControlsVisible]=useState(false);
  const controlsTimer=useRef<number|undefined>(undefined);
  const hideControls=React.useCallback(()=>{
    window.clearTimeout(controlsTimer.current);
    setControlsVisible(false);
  },[]);
  const showControls=React.useCallback(()=>{
    setControlsVisible(true);
    window.clearTimeout(controlsTimer.current);
    controlsTimer.current=window.setTimeout(()=>{
      if(!carouselRef.current?.matches(':focus-visible')&&!carouselRef.current?.querySelector(':focus-visible'))setControlsVisible(false);
    },3000);
  },[]);
  useEffect(()=>{
    const node=carouselRef.current;
    if(!node||typeof IntersectionObserver==='undefined')return;
    const observer=new IntersectionObserver(entries=>setInView(entries.some(e=>e.isIntersecting)),{threshold:0.01});
    observer.observe(node);return()=>observer.disconnect();
  },[Boolean(settings.slides.length||autoSlides.length)]);
  const rememberImageSize=(item:DisplaySlide,img:HTMLImageElement)=>{
    if(!item.image||!img.naturalWidth||!img.naturalHeight)return;
    const ratio=img.naturalWidth/img.naturalHeight,source=item.image;
    setImageSizes(old=>old[item.id]?.source===source&&old[item.id]?.ratio===ratio?old:{...old,[item.id]:{source,ratio}});
  };
  const [mobile,setMobile]=useState(()=>window.matchMedia('(max-width:767px)').matches);
  useEffect(()=>{const mq=window.matchMedia('(max-width:767px)');const update=()=>setMobile(mq.matches);mq.addEventListener('change',update);update();return()=>mq.removeEventListener('change',update);},[]);
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;window.clearTimeout(transitionTimer.current);changing.current=false;};},[]);
  const [reducedMotion]=useState(()=>typeof window!=='undefined'&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [manualPlaying,setManualPlaying]=useState<boolean|null>(null);
  const paused=!(manualPlaying??(settings.autoPlay&&!reducedMotion));
  const [hidden,setHidden]=useState(()=>document.hidden);
  const dialog=useRef<HTMLDialogElement>(null);
  const [expanded,setExpanded]=useState(false);
  const [zoom,setZoom]=useState(1);
  const previewScroll=useRef<HTMLDivElement>(null);
  const [previewSize,setPreviewSize]=useState({width:0,height:0});
  useEffect(()=>{
    if(!expanded||!previewScroll.current)return;
    const node=previewScroll.current;
    const measure=()=>setPreviewSize(old=>old.width===node.clientWidth&&old.height===node.clientHeight?old:{width:node.clientWidth,height:node.clientHeight});
    measure();
    const observer=new ResizeObserver(measure);
    observer.observe(node);
    return()=>observer.disconnect();
  },[expanded]);
  const swipeAt=useRef(0);
  const togglePlayback=()=>{if(Date.now()-swipeAt.current<400)return;setManualPlaying(value=>!(value??(settings.autoPlay&&!reducedMotion)));};
  const openPreview=()=>{if(Date.now()-swipeAt.current<400)return;setZoom(1);dialog.current?.showModal();setExpanded(true);};
  useEffect(()=>{setZoom(1);if(previewScroll.current){previewScroll.current.scrollLeft=0;previewScroll.current.scrollTop=0;}},[current]);
  const touch=useRef<{x:number;y:number}|null>(null);
  useEffect(()=>{const update=()=>setHidden(document.hidden);document.addEventListener('visibilitychange',update);return()=>document.removeEventListener('visibilitychange',update);},[]);
  useEffect(()=>{
    let active=true,request=0,inFlight=false,lastStarted=0;
    setAutoSlides([]);
    if(!settings.autoTests&&!settings.autoMaterials&&!settings.autoNotices)return;
    const refresh=async()=>{
      if(!active||inFlight||Date.now()-lastStarted<60000)return;
      inFlight=true;lastStarted=Date.now();
      const seq=++request;
      try{
        const client=requireSupabase();
        const results=await Promise.allSettled([
          settings.autoTests?(async()=>{const {data,error}=await client.from('tests').select('id,title,class_level,audience_type,target_exam,subject,total_marks,duration_minutes,catalogue_program_id').eq('is_published',true).order('updated_at',{ascending:false}).limit(1);if(error)throw error;const t=data?.[0];if(!t)return null;const programme=t.catalogue_program_id?(await client.from('academic_catalogue_programs').select('title_en,title_hi').eq('id',t.catalogue_program_id).eq('status','published').maybeSingle()).data:null;const programmeTitle=programme?localized(en?programme.title_en:programme.title_hi,en):'';const params=new URLSearchParams({testId:t.id});if(t.audience_type==='competitive'&&t.target_exam)params.set('exam',t.target_exam);else if(t.class_level)params.set('class',String(t.class_level));return {id:'test-'+t.id,title:localized(t.title,en),subtitle:[programmeTitle||t.target_exam||('Class '+t.class_level),t.subject,t.total_marks+' Marks',t.duration_minutes+' min'].filter(Boolean).join(' · '),href:'/online-tests/?'+params.toString(),kind:'test'} as DisplaySlide;})():Promise.resolve(null),
          settings.autoMaterials?(async()=>{const {data,error}=await client.from('ksol_presentations').select('id,title,subject,class_level,catalogue_program_id').eq('published',true).eq('status','ready').order('created_at',{ascending:false}).limit(1);if(error)throw error;const t=data?.[0];if(!t)return null;const programme=t.catalogue_program_id?(await client.from('academic_catalogue_programs').select('title_en,title_hi').eq('id',t.catalogue_program_id).eq('status','published').maybeSingle()).data:null;const programmeTitle=programme?localized(en?programme.title_en:programme.title_hi,en):'';return {id:'material-'+t.id,title:t.title,subtitle:[programmeTitle||('Class '+t.class_level),t.subject].filter(Boolean).join(' · '),href:'/study-materials/',kind:'material'} as DisplaySlide;})():Promise.resolve(null),
          settings.autoNotices?(async()=>{const {data,error}=await client.from('site_notices').select('id,title,details,link,starts_at,expires_at').eq('is_published',true).eq('show_on_homepage',true).order('published_at',{ascending:false}).limit(15);if(error)throw error;const now=Date.now(),n=data?.find(x=>(!x.starts_at||Date.parse(x.starts_at)<=now)&&(!x.expires_at||Date.parse(x.expires_at)>now));return n?{id:'notice-'+n.id,title:localized(n.title,en),subtitle:localized(n.details,en).slice(0,200),href:safeSlideHref(n.link),kind:'notice'} as DisplaySlide:null;})():Promise.resolve(null)
        ]);
        if(active&&seq===request){const next=results.flatMap(r=>r.status==='fulfilled'&&r.value?[r.value]:[]);setAutoSlides(previous=>JSON.stringify(previous)===JSON.stringify(next)?previous:next);}
      }catch{if(active&&seq===request)setAutoSlides([]);}finally{inFlight=false;}
    };
    void refresh();const whenVisible=()=>{if(!document.hidden)void refresh();};
    const timer=window.setInterval(whenVisible,60000);
    document.addEventListener('visibilitychange',whenVisible);
    return()=>{active=false;window.clearInterval(timer);document.removeEventListener('visibilitychange',whenVisible);};
  },[settings.autoTests,settings.autoMaterials,settings.autoNotices,en]);
  const slides:DisplaySlide[]=[...settings.slides.filter(s=>s.enabled&&(!s.placement||s.placement==='poster')).map(s=>({...s,kind:'photo' as const})),...autoSlides].slice(0,10);
  const count=slides.length,index=count?current%count:0,slide=slides[index] as DisplaySlide|undefined;
  const hasPoster=Boolean(slide);
  useEffect(()=>{
    if(inView&&hasPoster&&!expanded&&!hidden)showControls();else hideControls();
    return()=>window.clearTimeout(controlsTimer.current);
  },[inView,hasPoster,expanded,hidden,showControls,hideControls]);
  const knownSize=slide?imageSizes[slide.id]:undefined;
  const imageRatio=slide?.image&&knownSize&&knownSize.source===slide.image?knownSize.ratio:undefined;
  // Keep the carousel frame stable across all poster sizes and automatic updates.
  const frameRatio=1920/900;
  const fitWidth=previewSize.width&&previewSize.height&&imageRatio?Math.min(previewSize.width,previewSize.height*imageRatio):0;
  const zoomWidth=fitWidth*zoom;
  const slidesRef=useRef(slides);slidesRef.current=slides;
  const activeIdRef=useRef(slide?.id);activeIdRef.current=slide?.id;
  const choose=async(destination:number)=>{
    if(!slide||changing.current||destination===index||!slides[destination])return;
    changing.current=true;
    const target=slides[destination],from=slide.id;
    try{
      if(target.image){const img=imageNodes.current.get(target.id)||new Image();if(!img.src)img.src=target.image;await img.decode();rememberImageSize(target,img);}
    }catch{
      // Keep the current slide visible if the requested image has not decoded.
      changing.current=false;return;
    }
    if(!mounted.current||activeIdRef.current!==from){changing.current=false;return;}
    const nextIndex=slidesRef.current.findIndex(s=>s.id===target.id);
    if(nextIndex<0){changing.current=false;return;}
    const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(reduce){setTransition(null);setCurrent(nextIndex);changing.current=false;return;}
    setTransition({from});
    setCurrent(nextIndex);
    window.clearTimeout(transitionTimer.current);
    transitionTimer.current=window.setTimeout(()=>{if(mounted.current)setTransition(null);changing.current=false;},580);
  };
  const move=(direction:number)=>{if(count>1)void choose((index+direction+count)%count);};
  const playing=!paused&&!hidden&&!expanded&&inView&&count>1;
  const activeLoaded=!slide?.image||knownSize?.source===slide.image;
  const nextSlide=slides[(index+1)%Math.max(count,1)];
  useEffect(()=>{
    setPreloadId(null);
    if(!playing||!activeLoaded||transition||!nextSlide?.image)return;
    const connection=(navigator as Navigator & {connection?:{saveData?:boolean;effectiveType?:string}}).connection;
    if(connection?.saveData||['slow-2g','2g'].includes(connection?.effectiveType||''))return;
    const timer=window.setTimeout(()=>setPreloadId(nextSlide.id),500);
    return()=>window.clearTimeout(timer);
  },[playing,activeLoaded,transition,nextSlide?.id,nextSlide?.image,slide?.id]);
  useEffect(()=>{if(!playing)return;const timer=window.setInterval(()=>move(1),settings.seconds*1000);return()=>window.clearInterval(timer);},[playing,count,index,slide?.id,settings.seconds]);
  const labels={photo:en?'Latest photo / poster':'नवीनतम फोटो / पोस्टर',test:en?'Latest Online Test':'नवीनतम ऑनलाइन टेस्ट',material:en?'Latest Study Material':'नवीनतम अध्ययन सामग्री',notice:en?'Latest Announcement':'नवीनतम सूचना'};
  const control='inline-flex h-7 w-7 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-slate-950/65 text-white hover:bg-slate-950 focus-visible:ring-2 focus-visible:ring-white';
  const display=(slide:DisplaySlide,large=false)=><div className={'relative flex h-full w-full items-center justify-center overflow-hidden '+(slide.kind==='photo'?'bg-[#f0e7fc]':'bg-gradient-to-br from-[#36075f] via-[#4c117e] to-[#793bb0]')}>
    {slide.image?<div className="relative isolate h-full w-full overflow-hidden bg-[#f0e7fc]"><img src={slide.image} alt={slide.title||labels.photo} className="relative block h-full w-full object-contain object-center" draggable={false} loading="eager" fetchPriority={slide.id===slides[index]?.id?"high":"low"} decoding="async" onLoad={e=>rememberImageSize(slide,e.currentTarget)} ref={large?undefined:node=>{if(node)imageNodes.current.set(slide.id,node);else imageNodes.current.delete(slide.id);}}/></div>:<div className="max-w-4xl p-7 text-center text-white sm:p-10"><p className="text-xs font-extrabold uppercase tracking-wide text-amber-200">{labels[slide.kind]}</p><h2 className="mt-3 break-words text-xl font-extrabold sm:text-4xl">{slide.title}</h2><p className="mt-3 line-clamp-3 text-xs text-[#f1e9fb] sm:text-lg">{slide.subtitle}</p></div>}
    {slide.kind==='photo'&&!large&&count>1&&<button type="button" onClick={togglePlayback} aria-label={paused?(en?'Play slideshow':'स्लाइड शो चलाएँ'):(en?'Pause slideshow':'स्लाइड शो रोकें')} aria-pressed={!paused} className="absolute inset-0 z-[1] cursor-pointer bg-transparent focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"/>}
    {slide.href&&(!mobile||large||slide.kind!=='photo')&&<a href={base+slide.href} className="absolute z-[2] bottom-3 left-3 inline-flex items-center gap-1 rounded-lg bg-white px-3 py-2 text-xs font-bold text-sky-950 shadow">{en?'Open':'खोलें'}<ArrowUpRight className="h-4 w-4"/></a>}
    {large&&slide.kind==='photo'&&slide.title&&<span className="absolute top-3 left-3 max-w-[70%] rounded bg-black/70 px-2 py-1 text-xs text-white">{slide.title}</span>}
  </div>;
  if(!slide)return !configReady?<div aria-hidden="true" className="w-full bg-[#f0e7fc]" style={{aspectRatio:frameRatio}}/>:null;
  return <section aria-label={en?'Homepage welcome and latest updates':'मुख्य पृष्ठ स्वागत एवं नवीनतम अपडेट'} className="border-b border-[#dfd2ef] bg-gradient-to-r from-[#e8dcf8] via-[#faf7ff] to-[#e8dcf8]">
    <div className="relative w-full min-w-0">
      <div ref={carouselRef} role="region" aria-roledescription="carousel" data-poster-controls-visible={controlsVisible} aria-label={en?'Homepage photo and poster slider':'फोटो एवं पोस्टर स्लाइडर'} tabIndex={0}
        onPointerEnter={e=>{if(e.pointerType==='mouse')showControls();}}
        onPointerMove={e=>{if(e.pointerType==='mouse')showControls();}}
        onFocusCapture={e=>{if(e.target.matches(':focus-visible'))showControls();}}
        onBlurCapture={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))hideControls();}}
        onClickCapture={e=>{
          if(Date.now()-swipeAt.current<400)return;
          const target=e.target as HTMLElement;
          // Actual slide links remain usable; a first tap on the idle poster only reveals its controls.
          if(!controlsVisible&&e.detail!==0&&!target.closest('a')){e.preventDefault();e.stopPropagation();showControls();}
          else showControls();
        }}
        onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();showControls();move(e.key==='ArrowLeft'?-1:1);}}}
        onTouchStart={e=>{if(e.touches.length!==1){touch.current=null;return;}const t=e.touches[0];touch.current={x:t.clientX,y:t.clientY};}} onTouchCancel={()=>{touch.current=null;}} onTouchEnd={e=>{const start=touch.current;touch.current=null;if(!start)return;const t=e.changedTouches[0],dx=t.clientX-start.x,dy=t.clientY-start.y;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)){swipeAt.current=Date.now();showControls();move(dx>0?-1:1);}}}
        className="relative isolate w-full min-w-0 overflow-hidden bg-[#f0e7fc]" style={{aspectRatio:frameRatio,touchAction:'pan-y pinch-zoom'}}>
        {/* Mount the active and incoming posters plus the outgoing layer during a fade.
            Decode other destinations on demand rather than rasterizing every poster on startup. */}
        {slides.filter(item=>item.id===slide.id||item.id===transition?.from||item.id===preloadId).map(item=>{
          const active=item.id===slide.id,leaving=!active&&item.id===transition?.from;
          const layerClass='absolute inset-0'+' '+(active?'z-10 opacity-100':leaving?'z-[5] opacity-100 pointer-events-none':'z-0 opacity-0 pointer-events-none');
          return <div key={item.id} className={layerClass} aria-hidden={!active||undefined} inert={!active}
            style={transition&&active?{animation:'ksolHeroFade 550ms ease-in-out both'}:undefined}>
            {display(item)}
          </div>;
        })}
        <style>{`@keyframes ksolHeroFade{from{opacity:0}to{opacity:1}}@media(prefers-reduced-motion:reduce){[aria-roledescription="carousel"]>div{animation:none!important;transition:none!important;}}`}</style>
        {/* Render only the small controls when visible. Never fade a full-poster controls layer. */}
        {controlsVisible&&<>
        {count>1&&<><button type="button" aria-label={en?'Previous slide':'पिछली स्लाइड'} onClick={()=>move(-1)} className={control+' pointer-events-auto absolute z-20 left-2 top-1/2 -mt-3.5 sm:-mt-4.5'}><ChevronLeft className="h-5 w-5"/></button><button type="button" aria-label={en?'Next slide':'अगली स्लाइड'} onClick={()=>move(1)} className={control+' pointer-events-auto absolute z-20 right-2 top-1/2 -mt-3.5 sm:-mt-4.5'}><ChevronRight className="h-5 w-5"/></button></>}
        <div className="pointer-events-auto absolute right-1 top-1 sm:right-2 sm:top-2 z-20 flex items-center gap-1"><span className="rounded-full bg-black/70 px-2 py-1 text-xs font-semibold text-white">{index+1}/{count}</span>{count>1&&<button type="button" onClick={togglePlayback} aria-label={paused?(en?'Play slideshow':'स्लाइड शो चलाएँ'):(en?'Pause slideshow':'स्लाइड शो रोकें')} className={control}>{paused?<Play className="h-4 w-4"/>:<Pause className="h-4 w-4"/>}</button>}<button type="button" onClick={openPreview} aria-label={en?'Full screen preview':'पूर्ण स्क्रीन पूर्वावलोकन'} className={control}><Maximize className="h-4 w-4"/></button></div>
        {count>1&&<div className="pointer-events-auto absolute z-20 bottom-1 sm:bottom-2 inset-x-0 mx-auto w-max flex gap-1 rounded-full bg-black/55 px-2 py-1">{slides.map((s,i)=><button key={s.id} type="button" aria-label={'Slide '+(i+1)} aria-current={i===index?'true':undefined} onClick={()=>void choose(i)} className={'h-2.5 min-w-2.5 sm:h-3 sm:min-w-3 rounded-full border border-white/60 '+(i===index?'bg-white':'bg-transparent')}/>)}</div>}
        </>}
      </div>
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
            {slide.image?<div className="flex items-center justify-center" style={{width:zoomWidth?Math.max(previewSize.width,zoomWidth):'100%',minHeight:zoomWidth&&imageRatio?Math.max(previewSize.height,zoomWidth/imageRatio):'100%'}}><img src={slide.image} alt={slide.title||labels.photo} draggable={false} onLoad={e=>rememberImageSize(slide,e.currentTarget)} className="block h-auto max-w-none shrink-0 object-contain" style={zoomWidth?{width:zoomWidth}:{width:'100%',maxHeight:'calc(94dvh - 112px)'}}/></div>:display(slide,true)}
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
