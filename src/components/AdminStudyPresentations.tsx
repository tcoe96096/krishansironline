import React,{useEffect,useState} from 'react';
import {useAuth} from '../context/AuthContext';
import {PPT_CLASSES,PPT_SUBJECTS,archivePresentation,downloadPresentation,listPresentations,presentationError,requestConversion,supportsAutoPublish,supportsDocumentUpload,materialFormat,updatePresentation,uploadPresentation,type Presentation,type PresentationDetails} from '../services/presentationService';
import {PresentationViewer} from './PresentationLibrary';
import {AdminStudyVideoLinks} from './StudyVideoLinks';
import {PublicStudyPdfLibrary} from './PublicStudyPdfLibrary';
import {ApprovedTeacherMaterialImport} from './ApprovedTeacherMaterialImport';
import {AdminCataloguePicker,type CatalogueSelection} from './AdminCataloguePicker';

const blank:PresentationDetails={class_level:'10',subject:'History',chapter:'',title:''};
const input='w-full rounded-sm border border-blue-200 bg-white p-1.5 text-xs';
const btn='rounded-sm border border-blue-200 bg-white px-2 py-1.5 text-xs font-bold disabled:opacity-50';
export function AdminStudyPresentations({demoMode=false}:{demoMode?:boolean}){
  const {isAdmin,adminLoading,user}=useAuth();
  const [items,setItems]=useState<Presentation[]>([]),[details,setDetails]=useState(blank),[file,setFile]=useState<File|null>(null),[fileKey,setFileKey]=useState(0),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState(''),[preview,setPreview]=useState<Presentation|null>(null),[editing,setEditing]=useState<string|null>(null);
  const [documentsAvailable,setDocumentsAvailable]=useState(false);
  const [catalogue,setCatalogue]=useState<CatalogueSelection>({catalogue_program_id:null,catalogue_subject_id:null,catalogue_chapter_id:null});
  const [workspace,setWorkspace]=useState<'library'|'upload'|'queue'|'permissions'|'videos'|'public-pdfs'>(()=>{const v=new URLSearchParams(window.location.search).get('sub');return ["library","upload","queue","permissions","videos","public-pdfs"].includes(v||'')?v as 'library'|'upload'|'queue'|'permissions'|'videos'|'public-pdfs':'library';});
  const [publicClass,setPublicClass]=useState('10');
  const [importedSource,setImportedSource]=useState(false);
  const [customSubject,setCustomSubject]=useState(false);
  const subjectOptions=[...new Set([...PPT_SUBJECTS,...items.map(p=>p.subject)])].sort((a,b)=>a.localeCompare(b));
  const [query,setQuery]=useState(''),[filter,setFilter]=useState('all');
  const visibleItems=items.filter(p=>(workspace!=='queue'||['queued','processing','error','deleting'].includes(p.status))&&(workspace!=='permissions'||p.status==='ready')&&(filter==='all'||(filter==='published'?p.published:filter==='draft'?p.status==='ready'&&!p.published:p.status===filter))&&(!query.trim()||(p.title+' '+p.chapter+' '+p.subject+' '+p.class_level+' '+materialFormat(p)).toLowerCase().includes(query.trim().toLowerCase())));
  useEffect(()=>{let active=true;setDocumentsAvailable(false);if(user&&isAdmin&&!adminLoading&&!demoMode)void supportsDocumentUpload().then(ok=>{if(active)setDocumentsAvailable(ok);}).catch(()=>{});return()=>{active=false;};},[user?.id,isAdmin,adminLoading,demoMode]);
  const [autoAvailable,setAutoAvailable]=useState(false),[autoPublish,setAutoPublish]=useState(false);
  const enabled=!!user&&isAdmin&&!adminLoading&&!demoMode;
  useEffect(()=>{let active=true;setAutoAvailable(false);setAutoPublish(false);if(enabled)void supportsAutoPublish().then(ok=>{if(active)setAutoAvailable(ok);}).catch(()=>{});return()=>{active=false;};},[enabled,user?.id]);
  const refresh=async()=>{setItems(await listPresentations(true));};
  useEffect(()=>{
    if(!enabled){setItems([]);return;}
    if(workspace==='videos'||workspace==='public-pdfs')return;
    let cancelled=false,inFlight=false,lastStarted=0,queueActive=false;
    const load=async()=>{
      if(cancelled||inFlight)return;
      inFlight=true;lastStarted=Date.now();
      try{
        const x=await listPresentations(true);
        if(!cancelled){queueActive=x.some(p=>p.status==='queued'||p.status==='processing');setItems(x);}
      }catch(e){if(!cancelled)setError(presentationError(e));}
      finally{inFlight=false;}
    };
    const check=()=>{if(document.visibilityState==='visible'&&Date.now()-lastStarted>=(workspace==='queue'||queueActive?15000:60000))void load();};
    const resume=()=>{if(document.visibilityState==='visible'&&Date.now()-lastStarted>=15000)void load();};
    void load();
    const timer=window.setInterval(check,15000);
    window.addEventListener('focus',resume);
    document.addEventListener('visibilitychange',resume);
    return()=>{cancelled=true;window.clearInterval(timer);window.removeEventListener('focus',resume);document.removeEventListener('visibilitychange',resume);};
  },[enabled,user?.id,workspace]);
  const run=async(action:()=>Promise<void>,message:string)=>{if(!enabled||busy)return;setBusy(true);setError('');setNotice('');try{await action();setNotice(message);await refresh();}catch(e){setError(presentationError(e));}finally{setBusy(false);}};
  const selectFile=(next:File|null)=>{
    setError('');setFile(next);setImportedSource(false);
    if(next)setDetails(d=>({...d,title:d.title.trim()?d.title:next.name.replace(/\.[^.]+$/,'').replace(/_/g,' ').trim().slice(0,200)}));
  };
  const reset=()=>{setImportedSource(false);setCustomSubject(false);setEditing(null);setCatalogue({catalogue_program_id:null,catalogue_subject_id:null,catalogue_chapter_id:null});setDetails(blank);setFile(null);setFileKey(x=>x+1);setAutoPublish(false);};
  const save=()=>{if(!editing&&autoPublish&&!window.confirm('Publish the converted slides publicly when ready? Make sure this file is intended for public study use and contains no private information.'))return;void run(async()=>{if(editing){await updatePresentation(editing,{...details,...catalogue});}else{if(!file)throw new Error('Study material file required.');const warning=await uploadPresentation({...details,...catalogue},file,importedSource?false:autoPublish);if(warning){reset();await refresh();throw new Error('Material saved privately. Immediate conversion request not confirmed: '+warning+' — the scheduled queue can process it; Start conversion remains available if needed.');}}reset();setWorkspace('library');},editing?'Details saved.':autoPublish?'Material queued for publication after successful conversion.':'Material uploaded privately; conversion queued.');};
  return <section className="min-w-0 space-y-2 border border-blue-200 bg-white p-2">
    <div><p className="text-xs font-bold text-sky-800">STUDY MATERIAL MANAGEMENT</p><h2 className="mt-1 text-2xl font-extrabold text-slate-900">Study Material Upload &amp; Publishing</h2><p className="mt-2 text-sm text-slate-600">कक्षा, विषय और अध्याय चुनें। PPT, PDF या Word सामग्री अपलोड करें। तैयार सामग्री को Preview देखकर Publish करें या Automatic Publish चुनें। मूल फ़ाइल का Download डिफॉल्ट में बंद है।</p></div>
    <div className="admin-metrics grid grid-cols-2 divide-x divide-white/20 lg:grid-cols-4">{[['Loaded materials',items.length],['Published',items.filter(p=>p.published&&p.status==='ready').length],['Conversion queue',items.filter(p=>['queued','processing'].includes(p.status)).length],['Conversion errors',items.filter(p=>p.status==='error').length]].map(([label,n])=><div key={label} className="px-2 py-1.5"><p className="text-[10px] text-blue-100">{label}</p><p className="text-xl font-bold text-white">{!enabled||error?'—':n}</p></div>)}</div>
    <section className="grid gap-2 rounded border border-purple-200 bg-purple-50 p-2 sm:grid-cols-3" aria-label="Universal media routes">
      <button type="button" disabled={busy} onClick={()=>setWorkspace('library')} className="rounded border border-purple-200 bg-white p-3 text-left"><strong className="text-sm text-purple-950">Protected PPT · PDF · Word</strong><span className="block text-xs text-slate-600">Supabase · existing access and download controls</span></button>
      <button type="button" disabled={busy} onClick={()=>setWorkspace('videos')} className="rounded border border-purple-200 bg-white p-3 text-left"><strong className="text-sm text-purple-950">YouTube videos</strong><span className="block text-xs text-slate-600">Link-only drafts, preview and publication</span></button>
      <button type="button" disabled={busy} onClick={()=>setWorkspace('public-pdfs')} className="rounded border border-purple-200 bg-white p-3 text-left"><strong className="text-sm text-purple-950">Public PDF copies</strong><span className="block text-xs text-slate-600">GitHub Pages · explicit permanent release only</span></button>
      <p className="text-xs text-slate-600 sm:col-span-3">Strict ₹0 mode · R2 locked off. No automatic copying between providers.</p>
    </section>
    <nav className="flex flex-wrap border-b border-blue-200" aria-label="Material workspaces">{([['library','Material Library'],['upload','Upload / Edit'],['queue','Conversion Monitor'],['permissions','Download Permissions'],['videos','Video Library'],['public-pdfs','Public PDFs']] as const).map(([id,label])=><button type="button" key={id} disabled={busy} aria-pressed={workspace===id} onClick={()=>{setWorkspace(id);setFilter('all')}} className={'border-b-2 px-3 py-2 text-xs font-bold '+(workspace===id?'border-blue-600 bg-blue-50 text-blue-900':'border-transparent text-slate-600')}>{label}</button>)}</nav>
    {!enabled?<p role="status" className="rounded-lg bg-slate-100 p-3 text-sm">Authorized Admin access required. Demo mode cannot upload or publish.</p>:<>
    <div hidden={workspace!=='upload'} className="space-y-2"><h3 className="bg-[#173e70] px-2 py-2 text-xs font-bold text-white">UPLOAD &amp; EDIT MATERIAL</h3>{documentsAvailable&&user&&<ApprovedTeacherMaterialImport key={user.id} userId={user.id} disabled={busy||!!editing} onImport={(next,source)=>{setDetails(next);setCustomSubject(!subjectOptions.includes(next.subject));setFile(source);setFileKey(x=>x+1);setAutoPublish(false);setImportedSource(true);setNotice('Approved notes prepared. Check details, then upload privately.');setError('');}}/>}
    <form onSubmit={e=>{e.preventDefault();save();}} className="grid gap-2 border border-blue-200 bg-slate-50 p-2 sm:grid-cols-2">
      <div className="sm:col-span-2"><AdminCataloguePicker value={catalogue} onChange={setCatalogue}/></div>
      <label className="text-sm font-semibold">Class<select className={input} value={details.class_level} onChange={e=>setDetails(d=>({...d,class_level:e.target.value}))}>{PPT_CLASSES.map(x=><option key={x}>{x}</option>)}</select></label>
      <label className="text-sm font-semibold">Subject<select className={input} value={customSubject?'':details.subject} onChange={e=>{const subject=e.target.value;setCustomSubject(!subject);setDetails(d=>({...d,subject}));}}>{subjectOptions.map(x=><option key={x}>{x}</option>)}<option value="">+ Add new subject</option></select>{customSubject&&<input aria-label="New subject name" className={input+' mt-2'} placeholder="Enter new subject name" required maxLength={100} value={details.subject} onChange={e=>setDetails(d=>({...d,subject:e.target.value}))}/>}</label>
      <label className="text-sm font-semibold">Chapter<input className={input} required maxLength={150} value={details.chapter} onChange={e=>setDetails(d=>({...d,chapter:e.target.value}))}/></label>
      <label className="text-sm font-semibold">Material title<input className={input} required maxLength={200} value={details.title} onChange={e=>setDetails(d=>({...d,title:e.target.value}))}/></label>
      {!editing&&<label className="text-sm font-semibold sm:col-span-2">{documentsAvailable?'PPTX, PDF or Word (.docx) file (max 50 MB)':'PPTX file (max 50 MB)'}<input key={fileKey} type="file" accept={documentsAvailable?".pptx,.pdf,.docx":".pptx"} required={!file} disabled={busy} onChange={e=>selectFile(e.target.files?.[0]||null)} className={input}/>{file&&<span className="mt-1 block break-all text-xs font-normal text-slate-600">{file.name} · {(file.size/1024/1024).toFixed(2)} MB</span>}</label>}
      {!editing&&importedSource&&<p className="text-xs font-semibold text-sky-900 sm:col-span-2">Imported teacher notes are uploaded privately. Review converted pages before using the existing Publish control.</p>}
      {!editing&&autoAvailable&&!importedSource&&<label className="flex items-start gap-2 text-sm font-semibold sm:col-span-2"><input type="checkbox" checked={autoPublish} disabled={busy} onChange={e=>setAutoPublish(e.target.checked)}/><span>Publish automatically after successful conversion <span className="block text-xs font-normal text-slate-600">Only select for material intended for public viewing. Original file download stays disabled.</span></span></label>}
      <div className="flex gap-2 sm:col-span-2"><button type="submit" disabled={busy} className="rounded-lg bg-sky-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy?'Working…':editing?'Save changes':'Upload Material'}</button>{editing&&<button type="button" className={btn} disabled={busy} onClick={reset}>Cancel</button>}</div>
    </form></div>
    {notice&&<p role="status" className="text-sm text-emerald-800">{notice}</p>}{error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
    {workspace==='videos'&&<AdminStudyVideoLinks key={user?.id}/>}
    {workspace==='public-pdfs'&&<section className="rounded border border-purple-200 p-3">
      <h3 className="font-bold text-purple-950">Public PDF catalogue · read-only</h3>
      <p className="mt-1 text-xs text-slate-600">Independent public copies only. Existing private originals and Download OFF materials are not eligible. Publication requires explicit owner approval and content review before a public repository commit; no upload from this panel.</p>
      <label className="mt-2 block text-xs font-bold">Class<select className={input} value={publicClass} onChange={e=>setPublicClass(e.target.value)}>{PPT_CLASSES.map(c=><option key={c}>{c}</option>)}</select></label>
      <PublicStudyPdfLibrary classLevel={publicClass} subject="all" search="" language="en"/>
      <a className="text-xs font-bold text-purple-900 underline" href="https://github.com/tcoe96096/krishansironline/blob/main/docs/KSOL-UNIVERSAL-STORAGE-V1.md" target="_blank" rel="noopener noreferrer">Public release procedure</a>
    </section>}
    <div hidden={workspace==='upload'||workspace==='videos'||workspace==='public-pdfs'} className="space-y-2"><div className="flex items-center justify-between bg-[#173e70] px-2 py-1.5 text-white"><h3 className="text-xs font-bold">Uploaded materials ({visibleItems.length}/{items.length})</h3><button type="button" className={btn} disabled={busy} onClick={()=>void run(async()=>{},'Refreshed.')}>Refresh</button></div>
    <div className="grid gap-2 sm:grid-cols-2"><label className="text-xs font-semibold">Search materials<input className={input} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Title, chapter, class, format…"/></label><label className="text-xs font-semibold">Publication status<select className={input} value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All</option><option value="published">Published</option><option value="draft">Ready drafts</option><option value="queued">Queued</option><option value="processing">Processing</option><option value="error">Failed</option><option value="deleting">Deletion pending</option></select></label></div>
    {!visibleItems.length&&<p className="text-sm text-slate-500">No matching study materials.</p>}
    {visibleItems.map(p=><article key={p.id} className="space-y-1 border-b border-blue-200 px-2 py-1.5 even:bg-blue-50/50"><div className="flex flex-wrap justify-between gap-2"><div><h4 className="font-bold">{p.title}</h4><p className="text-xs text-slate-600">Class {p.class_level} · {p.subject} · {p.chapter}</p></div><span className="text-xs font-bold">{materialFormat(p).toUpperCase()} · {p.status} · {p.published?'Published':'Draft'}{p.slide_count>0?' · '+p.slide_count+(materialFormat(p)==='pptx'?' slides':' pages'):''}</span></div>
      {p.auto_publish&&['queued','processing','error'].includes(p.status)&&<div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-sky-800">Automatic publication requested.<button type="button" className={btn} disabled={busy} onClick={()=>void run(()=>updatePresentation(p.id,{auto_publish:false}),'Automatic publication cancelled. Check the current publication status.')}>Cancel auto-publish</button></div>}
      {p.status==='queued'&&<p className="text-xs text-slate-500">Waiting for conversion. Use Start conversion if it has not started. Status refreshes every 15 seconds.</p>}
      {p.status==='deleting'&&<p className="text-xs text-slate-500">Deletion pending. Use Delete to retry cleanup.</p>}
      {p.status==='error'&&<p className="text-xs text-red-700">Conversion failed. Retry or upload a corrected file.</p>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-y border-blue-100 bg-blue-50 p-2"><div><p className="text-sm font-bold">Student download / विद्यार्थी डाउनलोड</p><p className="text-xs text-slate-600">{p.allow_download===true?'Online viewing and original file download allowed.':'View only · मूल फ़ाइल डाउनलोड बंद'}</p></div><button type="button" role="switch" aria-label={'Allow student download: '+p.title} aria-checked={p.allow_download===true} disabled={busy||p.status==='deleting'} onClick={()=>{const value=p.allow_download!==true;void run(()=>updatePresentation(p.id,{allow_download:value}),value?'Student/public download enabled.':'Student/public download disabled. View only.');}} className={'inline-flex min-h-10 items-center gap-2 rounded-full border px-3 py-2 text-xs font-extrabold disabled:opacity-50 '+(p.allow_download===true?'border-emerald-700 bg-emerald-700 text-white':'border-slate-300 bg-white text-slate-700')}><span aria-hidden="true" className={'relative h-5 w-9 rounded-full '+(p.allow_download===true?'bg-emerald-200':'bg-slate-300')}><span className={'absolute top-0.5 h-4 w-4 rounded-full bg-white shadow '+(p.allow_download===true?'right-0.5':'left-0.5')}/></span>{p.allow_download===true?'ON':'OFF'}</button></div>
      <div className="flex flex-wrap gap-2">
        <button className={btn} disabled={busy||p.status!=='ready'} onClick={()=>setPreview(p)}>Preview</button>
        <button className={btn} disabled={busy||p.status!=='ready'} onClick={()=>void run(()=>updatePresentation(p.id,{published:!p.published}),p.published?'Unpublished.':'Published.')}>{p.published?'Unpublish':'Publish'}</button>
        <button className={btn} disabled={busy} onClick={()=>void run(()=>downloadPresentation(p,true),'Download requested.')}>Admin download</button>
        <button className={btn} disabled={busy} onClick={()=>{setImportedSource(false);setFile(null);setFileKey(x=>x+1);setAutoPublish(false);setCustomSubject(false);setEditing(p.id);setWorkspace('upload');setDetails({class_level:p.class_level,subject:p.subject,chapter:p.chapter,title:p.title});}}>Edit</button>
        {p.status==='queued'&&<button type="button" className={btn+' text-sky-800'} disabled={busy} onClick={()=>void run(()=>requestConversion(p.id),'Conversion request accepted.')}>Start conversion</button>}
        {p.status==='error'&&<button className={btn} disabled={busy} onClick={()=>void run(()=>updatePresentation(p.id,{status:'queued'}),'Queued again.')}>Retry conversion</button>}
        <button className={btn+' text-red-700'} disabled={busy||p.status==='processing'} onClick={()=>{if(window.confirm('Delete this presentation and its files?'))void run(()=>archivePresentation(p),'Deleted.');}}>Delete</button>
      </div></article>)}</div>
    </>}
    {preview&&enabled&&<PresentationViewer item={preview} admin onClose={()=>setPreview(null)}/>}
  </section>;
}
