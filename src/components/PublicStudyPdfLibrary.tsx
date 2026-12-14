import React,{useEffect,useState} from 'react';

type PublicPdf={id:string;classLevel:string;subject:string;title:string;chapter:string;file:string;bytes:number};
const valid=(value:unknown):value is PublicPdf=>{
 if(!value||typeof value!=='object')return false;
 const r=value as Record<string,unknown>;
 return typeof r.id==='string'&&/^[a-z0-9-]{1,80}$/.test(r.id)&&typeof r.classLevel==='string'&&/^[6-9]$|^1[0-2]$/.test(r.classLevel)
 &&['subject','title','chapter'].every(k=>typeof r[k]==='string'&&String(r[k]).trim().length>0&&String(r[k]).length<=200)
 &&typeof r.file==='string'&&typeof r.sha256==='string'&&/^[a-f0-9]{64}$/.test(r.sha256)&&r.file===r.sha256+'.pdf'
 &&typeof r.bytes==='number'&&Number.isSafeInteger(r.bytes)&&r.bytes>0&&r.bytes<=10_000_000
 &&r.releaseApproval==='OWNER_APPROVED_PERMANENT_PUBLIC_COPY';
};
export function PublicStudyPdfLibrary({classLevel,subject,search,language}:{classLevel:string;subject:string;search:string;language:string}){
 const en=language==='en';
 const [open,setOpen]=useState(false),[items,setItems]=useState<PublicPdf[]|null>(null),[error,setError]=useState(false),[retry,setRetry]=useState(0);
 useEffect(()=>{
  if(!open)return;
  const ctrl=new AbortController();setItems(null);setError(false);
  void (async()=>{
   try{
    const response=await fetch('/public-study/index.json',{signal:ctrl.signal,credentials:'omit',redirect:'error',cache:'no-cache'});
    if(!response.ok)throw Error('Unavailable');
    const raw=await response.text();if(raw.length>128000)throw Error('Invalid size');
    const data=JSON.parse(raw);
    if(data.schemaVersion!==1||!Array.isArray(data.items)||data.items.length>100||!data.items.every(valid))throw Error('Invalid catalogue');
    if(!ctrl.signal.aborted)setItems(data.items);
   }catch{if(!ctrl.signal.aborted)setError(true);}
  })();
  return()=>ctrl.abort();
 },[open,retry]);
 const filtered=(items||[]).filter(r=>r.classLevel===classLevel&&(subject==='all'||r.subject===subject)&&(!search.trim()||(r.title+' '+r.chapter).toLowerCase().includes(search.trim().toLowerCase())));
 return <section className="my-3 rounded-xl border border-purple-200 bg-white p-3">
  <button type="button" aria-expanded={open} className="w-full text-left font-bold text-purple-900" onClick={()=>setOpen(v=>!v)}>{en?'Public PDF library':'सार्वजनिक PDF पुस्तकालय'} {open?'−':'+'}</button>
  {open&&<div className="mt-3 space-y-2 text-sm">
   <p className="text-xs text-slate-600">{en?'Independent, explicitly approved public copies. Anyone may view or download these PDFs.':'स्पष्ट अनुमति वाली स्वतंत्र सार्वजनिक प्रतियाँ। इन्हें कोई भी देख या डाउनलोड कर सकता है।'}</p>
   {error?<div role="status"><p>{en?'Catalogue unavailable.':'सूची उपलब्ध नहीं है।'}</p><button type="button" className="underline" onClick={()=>setRetry(v=>v+1)}>{en?'Retry':'पुनः प्रयास'}</button></div>:items===null?<p role="status">{en?'Loading…':'लोड हो रहा है…'}</p>:filtered.length===0?<p>{en?'No approved public PDFs for this selection.':'इस चयन में स्वीकृत सार्वजनिक PDF नहीं हैं।'}</p>:filtered.map(r=><article key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded bg-purple-50 p-2"><div><strong>{r.title}</strong><p className="text-xs">{r.subject} · {r.chapter} · {(r.bytes/1_000_000).toFixed(2)} MB</p></div><a className="font-bold text-purple-900 underline" href={'/public-study/'+r.file} target="_blank" rel="noopener noreferrer">{en?'Open PDF':'PDF खोलें'}</a></article>)}
  </div>}
 </section>;
}
