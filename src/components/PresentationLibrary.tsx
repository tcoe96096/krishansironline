import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Presentation as PresentationIcon, Play, Download, X, ChevronLeft, ChevronRight, Maximize, Minimize} from 'lucide-react';
import {downloadPresentation,fetchSlide,listPresentations,materialFormat,presentationError,type Presentation} from '../services/presentationService';

import {getMyLearningProgressForMaterial,saveMyLearningProgress,type StudentLearningProgress} from '../services/learningProgressService';

// Serialize writes for each student/material, including quick close and reopen.
const readingWrites=new Map<string,Promise<void>>();
const ownerCacheKey=(admin:boolean,owner?:string)=>admin?'admin':owner||'public';
const SLIDE_CACHE_TTL_MS=15000;
const SLIDE_CACHE_MAX_BYTES=8*1024*1024;
const SLIDE_CACHE_MAX_ITEMS=4;

export function PresentationViewer({item,onClose,en=true,admin=false,studentOwnerId,onProgressSaved}:{item:Presentation;onClose:()=>void;en?:boolean;admin?:boolean;studentOwnerId?:string;onProgressSaved?:()=>void}) {
  const [index,setIndex]=useState(1),[rendered,setRendered]=useState<{url:string;page:number;version:string}|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[fitWidth,setFitWidth]=useState(()=>materialFormat(item)!=='pptx');
  // Short-lived, viewer-local memory only; never persist protected files or cache admin previews.
  const slideCache=useRef(new Map<string,{blob:Blob;expiresAt:number}>());
  useEffect(()=>()=>slideCache.current.clear(),[item.id,item.updated_at,ownerCacheKey(admin,studentOwnerId)]);
  const viewerRef=useRef<HTMLDivElement>(null);
  const touchStart=useRef<{x:number;y:number}|null>(null);
  const [controlsVisible,setControlsVisible]=useState(true);
  const hideTimer=useRef<number|undefined>(undefined);
  const revealControls=()=>{setControlsVisible(true);window.clearTimeout(hideTimer.current);hideTimer.current=window.setTimeout(()=>setControlsVisible(false),3500);};
  const lastPointer=useRef<{x:number;y:number}|null>(null);
  const handlePointerMove=(e:React.PointerEvent<HTMLDivElement>)=>{const last=lastPointer.current;if(last&&last.x===e.clientX&&last.y===e.clientY)return;lastPointer.current={x:e.clientX,y:e.clientY};revealControls();};
  useEffect(()=>{revealControls();return()=>window.clearTimeout(hideTimer.current);},[]);
  const fullscreenExitAt=useRef(0);
  const [fullscreen,setFullscreen]=useState(false),[fullscreenNotice,setFullscreenNotice]=useState('');
  const [windowFullscreen,setWindowFullscreen]=useState(false);
  const immersive=fullscreen||windowFullscreen;
  useEffect(()=>{
    const previousOverflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    const viewer=viewerRef.current;
    const sync=()=>{const now=document.fullscreenElement===viewer;if(!now)fullscreenExitAt.current=Date.now();setFullscreen(now);revealControls();};
    document.addEventListener('fullscreenchange',sync);
    return()=>{document.body.style.overflow=previousOverflow;document.removeEventListener('fullscreenchange',sync);if(viewer&&document.fullscreenElement===viewer&&document.exitFullscreen)void document.exitFullscreen().catch(()=>{});};
  },[]);
  const toggleFullscreen=async()=>{
    const viewer=viewerRef.current;if(!viewer)return;
    setFullscreenNotice('');
    if(windowFullscreen){setWindowFullscreen(false);return;}
    try{if(document.fullscreenElement===viewer){await document.exitFullscreen();}else if(viewer.requestFullscreen){await viewer.requestFullscreen();}else{setWindowFullscreen(true);}}catch{setWindowFullscreen(true);}
  };
  const owner=!admin?studentOwnerId:undefined;
  const materialId='presentation:'+item.id;
  const writeKey=owner?owner+':'+materialId:'';
  const url=rendered?.page===index&&rendered.version===item.updated_at?rendered.url:'';
  const [resumeReady,setResumeReady]=useState(!owner),[progressMessage,setProgressMessage]=useState('');
  const furthest=useRef(0),active=useRef(true);
  const callbackRef=useRef(onProgressSaved);callbackRef.current=onProgressSaved;
  useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
  useEffect(()=>{
    if(!owner)return;
    let live=true;
    void (readingWrites.get(writeKey)??Promise.resolve()).catch(()=>{}).then(()=>getMyLearningProgressForMaterial(materialId,owner)).then(saved=>{
      if(!live)return;
      const page=Number(saved?.last_position?.page);
      if(saved?.last_position?.version===item.updated_at){
        if(Number.isInteger(page)&&page>=1&&page<=item.slide_count)setIndex(page);
        furthest.current=Math.max(0,Math.min(100,Number(saved?.progress_percent)||0));
      }
    }).catch(()=>{if(live)setProgressMessage(en?'Saved position unavailable.':'सेव किया गया पेज उपलब्ध नहीं है।');}).finally(()=>{if(live)setResumeReady(true);});
    return()=>{live=false;};
  },[owner,materialId]);
  const recordPage=()=>{
    if(!owner||!resumeReady||!url||item.slide_count<1)return;
    const page=index,version=item.updated_at;
    furthest.current=Math.max(furthest.current,Math.round(100*page/item.slide_count));
    const percent=furthest.current;
    const write=(readingWrites.get(writeKey)??Promise.resolve()).catch(()=>{}).then(async()=>{
      await saveMyLearningProgress({materialId,classLevel:item.class_level,subject:item.subject,chapterTitle:item.title,progressPercent:percent,lastPosition:{page,version},expectedStudentId:owner});
      if(active.current)setProgressMessage('');
      callbackRef.current?.();
    }).catch(()=>{if(active.current)setProgressMessage(en?'Reading position could not be saved.':'पढ़ने की स्थिति सेव नहीं हुई।');});
    readingWrites.set(writeKey,write);
    void write.finally(()=>{if(readingWrites.get(writeKey)===write)readingWrites.delete(writeKey);});
  };
  useEffect(()=>{
    if(!resumeReady)return;
    let cancelled=false, objectUrl='';
    setRendered(null);setError('');
    const cache=slideCache.current, canCache=!admin&&item.published&&item.status==='ready';
    const key=item.id+':'+item.updated_at+':'+index;
    for(const [k,v] of cache)if(v.expiresAt<=Date.now())cache.delete(k);
    if(!canCache)cache.clear();
    const cached=canCache?cache.get(key):undefined;
    const source=cached?Promise.resolve(cached.blob):fetchSlide(item.id,index);
    void source.then(blob=>{
      if(cancelled)return;
      if(canCache&&!cached&&blob.size>0&&blob.size<=SLIDE_CACHE_MAX_BYTES){
        cache.set(key,{blob,expiresAt:Date.now()+SLIDE_CACHE_TTL_MS});
        let bytes=[...cache.values()].reduce((total,v)=>total+v.blob.size,0);
        while(cache.size>SLIDE_CACHE_MAX_ITEMS||bytes>SLIDE_CACHE_MAX_BYTES){
          const oldest=cache.keys().next().value;
          if(oldest===undefined)break;
          bytes-=cache.get(oldest)?.blob.size||0;cache.delete(oldest);
        }
      }
      objectUrl=URL.createObjectURL(blob);setRendered({url:objectUrl,page:index,version:item.updated_at});
    }).catch(e=>{if(!cancelled){cache.clear();setError(presentationError(e));}});
    return()=>{cancelled=true;if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[item.id,index,item.updated_at,resumeReady,admin,item.published,item.status,studentOwnerId]);
  useEffect(()=>{setIndex(i=>Math.min(Math.max(i,1),Math.max(1,item.slide_count)));},[item.slide_count]);
  useEffect(()=>{
    const handler=(e:KeyboardEvent)=>{if(e.key==='Escape'){if(document.fullscreenElement===viewerRef.current){void document.exitFullscreen().catch(()=>{});}else if(windowFullscreen){setWindowFullscreen(false);}else if(Date.now()-fullscreenExitAt.current>500){onClose();}return;}if(!resumeReady)return;if(e.key==='ArrowLeft'){e.preventDefault();setIndex(i=>Math.max(1,i-1));}if(e.key==='ArrowRight'){e.preventDefault();setIndex(i=>Math.min(item.slide_count,i+1));}};
    window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler);
  },[item.slide_count,onClose,resumeReady,windowFullscreen]);
  const download=async()=>{setBusy(true);try{await downloadPresentation(item,admin);}catch(e){setError(presentationError(e));}finally{setBusy(false);}};
  return createPortal(<div ref={viewerRef} role="dialog" aria-modal="true" aria-label={item.title} onPointerMove={handlePointerMove} onPointerDown={revealControls} onKeyDownCapture={e=>{if(e.key==="Tab")revealControls();}} className="fixed inset-0 z-[2147483000] flex h-[100dvh] w-full flex-col bg-slate-950 text-white">
    {!immersive&&<header className="flex shrink-0 flex-wrap items-center justify-between gap-2 bg-slate-900 px-3 py-2"><h3 className="min-w-0 truncate font-bold">{item.title}</h3><div className="flex flex-wrap items-center gap-2"><button type="button" onClick={()=>void toggleFullscreen()} aria-label={fullscreen?(en?'Exit full screen':'फुल स्क्रीन बंद करें'):(en?'Full screen':'फुल स्क्रीन')} aria-pressed={fullscreen} className="flex items-center gap-1 rounded-lg bg-sky-700 px-3 py-2 text-xs font-bold">{fullscreen?<Minimize size={16}/>:<Maximize size={16}/>}<span>{fullscreen?(en?'Exit full screen':'फुल स्क्रीन बंद करें'):(en?'Full screen':'फुल स्क्रीन')}</span></button><button type="button" onClick={()=>setFitWidth(v=>!v)} aria-pressed={fitWidth} className="rounded-lg bg-slate-700 px-3 py-2 text-xs font-bold">{fitWidth?(en?'Fit page':'पूरा पेज'):(en?'Fit width':'पूरी चौड़ाई')}</button>{(admin||item.allow_download===true)&&<button type="button" disabled={busy} onClick={()=>void download()} aria-label={en?'Download original':'मूल फ़ाइल डाउनलोड करें'} className="rounded-lg bg-slate-700 p-2"><Download size={20}/></button>}<button type="button" autoFocus onClick={()=>{if(document.fullscreenElement===viewerRef.current){void toggleFullscreen();}else onClose();}} aria-label={en?'Close player':'बंद करें'} className="rounded-lg bg-slate-700 p-2"><X size={20}/></button></div></header>}
    {immersive&&<button type="button" onClick={()=>void toggleFullscreen()} aria-label={en?"Exit full screen":"फुल स्क्रीन बंद करें"} onFocus={revealControls} title={en?"Exit full screen (Esc)":"फुल स्क्रीन बंद करें (Esc)"} className={`absolute right-3 top-3 z-30 rounded-full bg-slate-900/70 p-3 text-white transition-opacity ${controlsVisible?"opacity-100":"opacity-0 pointer-events-none"}`}><Minimize size={20}/></button>}
    <div className="relative flex min-h-0 flex-1 flex-col">
    <div style={{touchAction:'pan-y pinch-zoom'}} onTouchStart={e=>{touchStart.current=e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY}:null;}} onTouchMove={e=>{if(e.touches.length!==1)touchStart.current=null;}} onTouchCancel={()=>{touchStart.current=null;}} onTouchEnd={e=>{const start=touchStart.current;touchStart.current=null;if(!start||!resumeReady||!e.changedTouches.length||e.touches.length)return;const dx=e.changedTouches[0].clientX-start.x,dy=e.changedTouches[0].clientY-start.y;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.5){setIndex(i=>Math.max(1,Math.min(item.slide_count,i+(dx<0?1:-1))));revealControls();}}} className={fitWidth&&!immersive?"relative min-h-0 flex-1 overflow-auto bg-white":"relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-white"}>
      {url?<img key={url} className={fitWidth&&!immersive?"block h-auto w-full":"block max-h-full max-w-full object-contain"} src={url} onLoad={recordPage} alt={(en?'Slide ':'स्लाइड ')+index} draggable={false}/>:<p role={error?'alert':'status'} className={error?'p-4 text-center text-slate-900':'sr-only'}>{error||(en?'Loading slide…':'स्लाइड खुल रही है…')}</p>}
    </div>
    <div className={`pointer-events-none absolute inset-0 z-10 transition-opacity ${controlsVisible?"opacity-100":"opacity-0"}`}>
      <button type="button" disabled={!resumeReady||index<=1} onClick={()=>{setIndex(i=>Math.max(1,i-1));revealControls();}} onFocus={revealControls} aria-label={en?"Previous slide":"पिछली स्लाइड"} className={`${controlsVisible?"pointer-events-auto":"pointer-events-none"} absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-slate-900/75 p-3 text-white disabled:opacity-30`}><ChevronLeft/></button>
      <button type="button" disabled={!resumeReady||index>=item.slide_count} onClick={()=>{setIndex(i=>Math.min(item.slide_count,i+1));revealControls();}} onFocus={revealControls} aria-label={en?"Next slide":"अगली स्लाइड"} className={`${controlsVisible?"pointer-events-auto":"pointer-events-none"} absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-slate-900/75 p-3 text-white disabled:opacity-30`}><ChevronRight/></button>
      <span aria-live="polite" className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-slate-900/75 px-3 py-1 text-xs text-white">{index} / {item.slide_count}</span>
    </div></div>
    {fullscreenNotice&&<p role="status" className="px-3 py-1 text-center text-xs text-amber-100">{fullscreenNotice}</p>}
    {error&&url&&<p role="alert" className="p-2 text-center text-red-200">{error}</p>}
    {progressMessage&&<p role="status" className="px-3 py-1 text-center text-xs text-amber-100">{progressMessage}</p>}

  </div>,document.body);
}

export function PresentationLibrary({classLevel,subject,search,language,studentOwnerId,onProgressSaved,onSubjectsChange,studentProgress,catalogueProgramId}:{classLevel:string;subject:string;search:string;language:string;studentOwnerId?:string;onProgressSaved?:()=>void;onSubjectsChange?:(subjects:string[])=>void;studentProgress?:StudentLearningProgress[]|null;catalogueProgramId?:string}) {
  const en=language==='en';
  const [items,setItems]=useState<Presentation[]>([]),[active,setActive]=useState<Presentation|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true);
  const activeMaterialRef=useRef(false);
  activeMaterialRef.current=Boolean(active);
  useEffect(()=>{
    let alive=true,inFlight=false,lastStarted=0;
    const refresh=async()=>{
      if(!alive||inFlight)return;
      inFlight=true;lastStarted=Date.now();
      try{
        const data=await listPresentations();
        if(!alive)return;
        setItems(data);setError('');
        // Close an open presentation if it is no longer publicly available.
        setActive(current=>current?data.find(p=>p.id===current.id)||null:null);
      }catch{
        if(alive){setItems(rows=>rows.map(p=>({...p,allow_download:false})));setActive(null);setError(en?'Unable to refresh study materials. Please try again shortly.':'अध्ययन सामग्री अपडेट नहीं हो सकी। थोड़ी देर में पुनः प्रयास करें।');}
      }finally{inFlight=false;if(alive)setLoading(false);}
    };
    // Preserve the 15s permission/publication recheck while a material is open.
    // The public catalogue alone does not need a request every 15 seconds.
    const refreshVisible=()=>{
      if(document.visibilityState==='visible'&&Date.now()-lastStarted>=(activeMaterialRef.current?15000:60000))void refresh();
    };
    const refreshOnReturn=()=>{if(document.visibilityState==='visible'&&Date.now()-lastStarted>=15000)void refresh();};
    void refresh();
    const timer=window.setInterval(refreshVisible,15000);
    window.addEventListener('focus',refreshOnReturn);
    document.addEventListener('visibilitychange',refreshOnReturn);
    return()=>{alive=false;window.clearInterval(timer);window.removeEventListener('focus',refreshOnReturn);document.removeEventListener('visibilitychange',refreshOnReturn);};
  },[en]);
  const scopedItems=catalogueProgramId?items.filter(p=>p.catalogue_program_id===catalogueProgramId):items;
  useEffect(()=>{onSubjectsChange?.([...new Set(scopedItems.filter(p=>catalogueProgramId||p.class_level===classLevel).map(p=>p.subject))]);},[scopedItems,classLevel,onSubjectsChange]);
  const filtered=scopedItems.filter(p=>(catalogueProgramId||p.class_level===classLevel)&&(subject==='all'||p.subject===subject)&&(!search.trim()||(p.title+' '+p.chapter).toLowerCase().includes(search.trim().toLowerCase())));
  const [trackerSubject,setTrackerSubject]=useState('all');
  const trackerEnabled=!!studentOwnerId&&studentProgress!==undefined;
  const classItems=scopedItems.filter(p=>catalogueProgramId||p.class_level===classLevel);
  const trackerSubjects=[...new Set(classItems.map(p=>p.subject))].sort((a,b)=>a.localeCompare(b));
  const tracked=classItems.filter(p=>trackerSubject==='all'||p.subject===trackerSubject);
  const progressById=new Map((studentProgress??[]).filter(p=>p.student_id===studentOwnerId).map(p=>[p.material_id,p]));
  const percentFor=(p:Presentation)=>{
   const saved=progressById.get('presentation:'+p.id);
   return saved?.last_position?.version===p.updated_at?Math.max(0,Math.min(100,Number(saved.progress_percent)||0)):0;
  };
  const trackerReady=trackerEnabled&&studentProgress!==null&&!loading&&!error;
  const finished=tracked.filter(p=>percentFor(p)>=100).length,started=tracked.filter(p=>percentFor(p)>0&&percentFor(p)<100).length;
  const chapters=new Map<string,{subject:string;chapter:string;items:Presentation[]}>();
  for(const p of tracked){const key=JSON.stringify([p.subject,p.chapter]);const group=chapters.get(key)??{subject:p.subject,chapter:p.chapter,items:[]};group.items.push(p);chapters.set(key,group);}
  if(!filtered.length&&!loading&&!error&&!trackerEnabled)return null;
  return <section className="rounded-2xl border border-sky-200 bg-sky-50 p-4 sm:p-6">
    <h3 className="flex items-center gap-2 text-lg font-extrabold text-slate-900"><PresentationIcon size={22}/>{en?'Digital Study Materials':'डिजिटल अध्ययन सामग्री'}</h3>
    {loading&&<p role="status" className="sr-only">{en?'Loading presentations…':'प्रस्तुतियाँ लोड हो रही हैं…'}</p>}
    {error&&<p role="status" className="mt-2 text-sm text-slate-600">{error}</p>}
    {trackerEnabled&&<section className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-white p-3" aria-label={en?'Published chapter tracker':'प्रकाशित अध्याय ट्रैकर'}>
      <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-[10px] font-extrabold uppercase tracking-widest text-sky-800">CHAPTER COVERAGE</p><h4 className="font-extrabold text-slate-900">{en?'Published material tracker':'प्रकाशित अध्ययन सामग्री की प्रगति'}</h4></div><label className="text-xs font-bold text-slate-700">{en?'Subject':'विषय'} <select value={trackerSubject} onChange={e=>setTrackerSubject(e.target.value)} className="rounded-md border border-slate-200 bg-white p-1.5"><option value="all">{en?'All subjects':'सभी विषय'}</option>{trackerSubjects.map(s=><option key={s} value={s}>{s}</option>)}</select></label></div>
      {!trackerReady?<p role="status" className="text-xs text-slate-600">{loading?(en?'Loading material catalogue…':'अध्ययन सामग्री सूची लोड हो रही है…'):(en?'Progress data unavailable.':'प्रगति डेटा उपलब्ध नहीं है।')}</p>:tracked.length===0?<p className="text-xs text-slate-600">{en?'No published materials for this selection.':'इस चयन के लिए प्रकाशित सामग्री नहीं है।'}</p>:<>
       <div className="grid grid-cols-3 gap-2 text-center"><div className="rounded-lg bg-slate-50 p-2"><p className="text-xl font-black text-slate-900">{tracked.length}</p><p className="text-[11px] text-slate-600">{en?'Available':'उपलब्ध'}</p></div><div className="rounded-lg bg-amber-50 p-2"><p className="text-xl font-black text-amber-800">{started}</p><p className="text-[11px] text-slate-600">{en?'In progress':'जारी'}</p></div><div className="rounded-lg bg-emerald-50 p-2"><p className="text-xl font-black text-emerald-800">{finished}</p><p className="text-[11px] text-slate-600">{en?'Reached end':'अंतिम पृष्ठ तक'}</p></div></div>
       <div className="space-y-1"><p className="text-xs font-bold text-slate-700">{Math.round(finished/tracked.length*100)}% · {finished}/{tracked.length}</p><progress className="h-2 w-full accent-emerald-700" max={tracked.length} value={finished} aria-label={en?'Published materials reached end':'प्रकाशित सामग्री अंतिम पृष्ठ तक'}/></div>
       <div className="max-h-72 space-y-2 overflow-y-auto">{[...chapters.values()].map(group=>{const reached=group.items.filter(p=>percentFor(p)>=100).length;return <details key={JSON.stringify([group.subject,group.chapter])} className="rounded-lg border border-slate-200 p-2"><summary className="cursor-pointer text-xs font-bold text-slate-800">{group.subject} · {group.chapter||'—'} · {reached}/{group.items.length}</summary><div className="mt-2 space-y-2">{group.items.map(p=><button key={p.id} type="button" onClick={()=>setActive(p)} className="flex w-full items-center justify-between gap-2 rounded-md bg-slate-50 p-2 text-left text-xs"><span className="min-w-0 break-words text-slate-700">{p.title}</span><span className="shrink-0 font-bold text-sky-800">{percentFor(p)}% · {en?'Open':'खोलें'}</span></button>)}</div></details>;})}</div>
      </>}
      <p className="text-[11px] text-slate-500">{en?'Based on currently published digital materials and furthest page reached in the current version. This is not the complete official syllabus or proof of mastery.':'वर्तमान प्रकाशित डिजिटल सामग्री और उसके मौजूदा संस्करण में पहुँचे अंतिम पृष्ठ पर आधारित। यह पूरे आधिकारिक पाठ्यक्रम या विषय में दक्षता का प्रमाण नहीं है।'}</p>
    </section>}
    <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{filtered.map(p=><article key={p.id} className="rounded-xl border bg-white p-4">
      <p className="text-xs font-semibold text-sky-800">{p.subject} · {p.chapter}</p><h4 className="mt-2 font-bold text-slate-900">{p.title}</h4><p className="mt-1 text-xs text-slate-500">{materialFormat(p).toUpperCase()} · {p.slide_count} {materialFormat(p)==='pptx'?(en?'slides':'स्लाइड'):(en?'pages':'पृष्ठ')}</p>
      <button type="button" onClick={()=>setActive(p)} className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-sky-900 p-2.5 text-sm font-bold text-white"><Play size={16}/>{en?'Open material · Full view':'सामग्री खोलें · पूरा दृश्य'}</button>
    </article>)}</div>
    {active&&<PresentationViewer key={active.id+':'+active.updated_at+':'+(studentOwnerId||'public')} item={active} en={en} studentOwnerId={studentOwnerId} onProgressSaved={onProgressSaved} onClose={()=>setActive(null)}/>}
  </section>;
}
