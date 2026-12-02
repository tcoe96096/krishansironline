import React,{useEffect,useState} from 'react';
import {useAuth} from '../context/AuthContext';
import {PPT_CLASSES,PPT_SUBJECTS,archivePresentation,downloadPresentation,listPresentations,presentationError,requestConversion,supportsAutoPublish,supportsDocumentUpload,materialFormat,updatePresentation,uploadPresentation,type Presentation,type PresentationDetails} from '../services/presentationService';
import {PresentationViewer} from './PresentationLibrary';

const blank:PresentationDetails={class_level:'10',subject:'History',chapter:'',title:''};
const input='w-full rounded-lg border border-slate-300 bg-white p-2 text-sm';
const btn='rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold disabled:opacity-50';
export function AdminStudyPresentations({demoMode=false}:{demoMode?:boolean}){
  const {isAdmin,adminLoading,user}=useAuth();
  const [items,setItems]=useState<Presentation[]>([]),[details,setDetails]=useState(blank),[file,setFile]=useState<File|null>(null),[fileKey,setFileKey]=useState(0),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState(''),[preview,setPreview]=useState<Presentation|null>(null),[editing,setEditing]=useState<string|null>(null);
  const [documentsAvailable,setDocumentsAvailable]=useState(false);
  const [customSubject,setCustomSubject]=useState(false);
  const subjectOptions=[...new Set([...PPT_SUBJECTS,...items.map(p=>p.subject)])].sort((a,b)=>a.localeCompare(b));
  const [query,setQuery]=useState(''),[filter,setFilter]=useState('all');
  const visibleItems=items.filter(p=>(filter==='all'||(filter==='published'?p.published:filter==='draft'?p.status==='ready'&&!p.published:p.status===filter))&&(!query.trim()||(p.title+' '+p.chapter+' '+p.subject+' '+p.class_level+' '+materialFormat(p)).toLowerCase().includes(query.trim().toLowerCase())));
  useEffect(()=>{let active=true;setDocumentsAvailable(false);if(user&&isAdmin&&!adminLoading&&!demoMode)void supportsDocumentUpload().then(ok=>{if(active)setDocumentsAvailable(ok);}).catch(()=>{});return()=>{active=false;};},[user?.id,isAdmin,adminLoading,demoMode]);
  const [autoAvailable,setAutoAvailable]=useState(false),[autoPublish,setAutoPublish]=useState(false);
  const enabled=!!user&&isAdmin&&!adminLoading&&!demoMode;
  useEffect(()=>{let active=true;setAutoAvailable(false);setAutoPublish(false);if(enabled)void supportsAutoPublish().then(ok=>{if(active)setAutoAvailable(ok);}).catch(()=>{});return()=>{active=false;};},[enabled,user?.id]);
  const refresh=async()=>{setItems(await listPresentations(true));};
  useEffect(()=>{if(!enabled){setItems([]);return;}let cancelled=false;const load=()=>void listPresentations(true).then(x=>{if(!cancelled)setItems(x);}).catch(e=>{if(!cancelled)setError(presentationError(e));});load();const timer=window.setInterval(load,15000);return()=>{cancelled=true;window.clearInterval(timer);};},[enabled,user?.id]);
  const run=async(action:()=>Promise<void>,message:string)=>{if(!enabled||busy)return;setBusy(true);setError('');setNotice('');try{await action();setNotice(message);await refresh();}catch(e){setError(presentationError(e));}finally{setBusy(false);}};
  const selectFile=(next:File|null)=>{
    setError('');setFile(next);
    if(next)setDetails(d=>({...d,title:d.title.trim()?d.title:next.name.replace(/\.[^.]+$/,'').replace(/_/g,' ').trim().slice(0,200)}));
  };
  const reset=()=>{setCustomSubject(false);setEditing(null);setDetails(blank);setFile(null);setFileKey(x=>x+1);setAutoPublish(false);};
  const save=()=>{if(!editing&&autoPublish&&!window.confirm('Publish the converted slides publicly when ready? Make sure this file is intended for public study use and contains no private information.'))return;void run(async()=>{if(editing){await updatePresentation(editing,details);}else{if(!file)throw new Error('Study material file required.');const warning=await uploadPresentation(details,file,autoPublish);if(warning){reset();await refresh();throw new Error('Material saved privately. Immediate conversion request not confirmed: '+warning+' — the scheduled queue can process it; Start conversion remains available if needed.');}}reset();},editing?'Details saved.':autoPublish?'Material queued for publication after successful conversion.':'Material uploaded privately; conversion queued.');};
  return <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
    <div><p className="text-xs font-bold text-sky-800">STUDY MATERIAL MANAGEMENT</p><h2 className="mt-1 text-2xl font-extrabold text-slate-900">Study Material Upload &amp; Publishing</h2><p className="mt-2 text-sm text-slate-600">कक्षा, विषय और अध्याय चुनें। PPT, PDF या Word सामग्री अपलोड करें। तैयार सामग्री को Preview देखकर Publish करें या Automatic Publish चुनें। मूल फ़ाइल का Download डिफॉल्ट में बंद है।</p></div>
    {!enabled?<p role="status" className="rounded-lg bg-slate-100 p-3 text-sm">Authorized Admin access required. Demo mode cannot upload or publish.</p>:<>
    <form onSubmit={e=>{e.preventDefault();save();}} className="grid gap-3 rounded-xl border bg-slate-50 p-4 sm:grid-cols-2">
      <label className="text-sm font-semibold">Class<select className={input} value={details.class_level} onChange={e=>setDetails(d=>({...d,class_level:e.target.value}))}>{PPT_CLASSES.map(x=><option key={x}>{x}</option>)}</select></label>
      <label className="text-sm font-semibold">Subject<select className={input} value={customSubject?'':details.subject} onChange={e=>{const subject=e.target.value;setCustomSubject(!subject);setDetails(d=>({...d,subject}));}}>{subjectOptions.map(x=><option key={x}>{x}</option>)}<option value="">+ Add new subject</option></select>{customSubject&&<input aria-label="New subject name" className={input+' mt-2'} placeholder="Enter new subject name" required maxLength={100} value={details.subject} onChange={e=>setDetails(d=>({...d,subject:e.target.value}))}/>}</label>
      <label className="text-sm font-semibold">Chapter<input className={input} required maxLength={150} value={details.chapter} onChange={e=>setDetails(d=>({...d,chapter:e.target.value}))}/></label>
      <label className="text-sm font-semibold">Material title<input className={input} required maxLength={200} value={details.title} onChange={e=>setDetails(d=>({...d,title:e.target.value}))}/></label>
      {!editing&&<label className="text-sm font-semibold sm:col-span-2">{documentsAvailable?'PPTX, PDF or Word (.docx) file (max 50 MB)':'PPTX file (max 50 MB)'}<input key={fileKey} type="file" accept={documentsAvailable?".pptx,.pdf,.docx":".pptx"} required disabled={busy} onChange={e=>selectFile(e.target.files?.[0]||null)} className={input}/>{file&&<span className="mt-1 block break-all text-xs font-normal text-slate-600">{file.name} · {(file.size/1024/1024).toFixed(2)} MB</span>}</label>}
      {!editing&&autoAvailable&&<label className="flex items-start gap-2 text-sm font-semibold sm:col-span-2"><input type="checkbox" checked={autoPublish} disabled={busy} onChange={e=>setAutoPublish(e.target.checked)}/><span>Publish automatically after successful conversion <span className="block text-xs font-normal text-slate-600">Only select for material intended for public viewing. Original file download stays disabled.</span></span></label>}
      <div className="flex gap-2 sm:col-span-2"><button type="submit" disabled={busy} className="rounded-lg bg-sky-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy?'Working…':editing?'Save changes':'Upload Material'}</button>{editing&&<button type="button" className={btn} disabled={busy} onClick={reset}>Cancel</button>}</div>
    </form>
    {notice&&<p role="status" className="text-sm text-emerald-800">{notice}</p>}{error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
    <div className="flex items-center justify-between"><h3 className="font-bold">Uploaded materials ({visibleItems.length}/{items.length})</h3><button type="button" className={btn} disabled={busy} onClick={()=>void run(async()=>{},'Refreshed.')}>Refresh</button></div>
    <div className="grid gap-2 sm:grid-cols-2"><label className="text-xs font-semibold">Search materials<input className={input} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Title, chapter, class, format…"/></label><label className="text-xs font-semibold">Publication status<select className={input} value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All</option><option value="published">Published</option><option value="draft">Ready drafts</option><option value="queued">Queued</option><option value="processing">Processing</option><option value="error">Failed</option><option value="deleting">Deletion pending</option></select></label></div>
    {!visibleItems.length&&<p className="text-sm text-slate-500">No matching study materials.</p>}
    {visibleItems.map(p=><article key={p.id} className="space-y-3 rounded-xl border p-4"><div className="flex flex-wrap justify-between gap-2"><div><h4 className="font-bold">{p.title}</h4><p className="text-xs text-slate-600">Class {p.class_level} · {p.subject} · {p.chapter}</p></div><span className="text-xs font-bold">{materialFormat(p).toUpperCase()} · {p.status} · {p.published?'Published':'Draft'}{p.slide_count>0?' · '+p.slide_count+(materialFormat(p)==='pptx'?' slides':' pages'):''}</span></div>
      {p.auto_publish&&['queued','processing','error'].includes(p.status)&&<div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-sky-800">Automatic publication requested.<button type="button" className={btn} disabled={busy} onClick={()=>void run(()=>updatePresentation(p.id,{auto_publish:false}),'Automatic publication cancelled. Check the current publication status.')}>Cancel auto-publish</button></div>}
      {p.status==='queued'&&<p className="text-xs text-slate-500">Waiting for conversion. Use Start conversion if it has not started. Status refreshes every 15 seconds.</p>}
      {p.status==='deleting'&&<p className="text-xs text-slate-500">Deletion pending. Use Delete to retry cleanup.</p>}
      {p.status==='error'&&<p className="text-xs text-red-700">Conversion failed. Retry or upload a corrected file.</p>}
      <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={p.allow_download} disabled={busy} onChange={e=>{const value=e.target.checked;void run(()=>updatePresentation(p.id,{allow_download:value}),value?'Public download enabled.':'Public download disabled.');}}/>Allow public/student download</label>
      <div className="flex flex-wrap gap-2">
        <button className={btn} disabled={busy||p.status!=='ready'} onClick={()=>setPreview(p)}>Preview</button>
        <button className={btn} disabled={busy||p.status!=='ready'} onClick={()=>void run(()=>updatePresentation(p.id,{published:!p.published}),p.published?'Unpublished.':'Published.')}>{p.published?'Unpublish':'Publish'}</button>
        <button className={btn} disabled={busy} onClick={()=>void run(()=>downloadPresentation(p),'Download requested.')}>Admin download</button>
        <button className={btn} disabled={busy} onClick={()=>{setCustomSubject(false);setEditing(p.id);setDetails({class_level:p.class_level,subject:p.subject,chapter:p.chapter,title:p.title});}}>Edit</button>
        {p.status==='queued'&&<button type="button" className={btn+' text-sky-800'} disabled={busy} onClick={()=>void run(()=>requestConversion(p.id),'Conversion request accepted.')}>Start conversion</button>}
        {p.status==='error'&&<button className={btn} disabled={busy} onClick={()=>void run(()=>updatePresentation(p.id,{status:'queued'}),'Queued again.')}>Retry conversion</button>}
        <button className={btn+' text-red-700'} disabled={busy||p.status==='processing'} onClick={()=>{if(window.confirm('Delete this presentation and its files?'))void run(()=>archivePresentation(p),'Deleted.');}}>Delete</button>
      </div></article>)}
    </>}
    {preview&&enabled&&<PresentationViewer item={preview} admin onClose={()=>setPreview(null)}/>}
  </section>;
}
