import React, {useEffect,useState,useRef} from 'react';
import {AdminResultLogo} from './AdminResultLogo';
import {useAuth} from '../context/AuthContext';
import {requireSupabase} from '../lib/supabase';
import {canPublishResultTemplate,getPublishedResultTemplate,publishResultTemplate,type ResultTemplateTheme,type ResultTemplateOptions} from '../services/resultTemplateService';

export function AdminResultTemplatePanel(){
  const {user}=useAuth();
  const owner=useRef(user?.id); owner.current=user?.id;
  const [allowed,setAllowed]=useState(false);
  const [readyOwner,setReadyOwner]=useState<string>();
  const [status,setStatus]=useState('Checking template permissions…');
  const [theme,setTheme]=useState<ResultTemplateTheme>('modern');
  const [options,setOptions]=useState<ResultTemplateOptions>({brandTitle:'KRISHAN SIR ONLINE LEARNING'});
  const [version,setVersion]=useState<number|null>(null);
  const [reason,setReason]=useState('');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    let alive=true;
    setAllowed(false);setReadyOwner(undefined);setVersion(null);setReason('');setBusy(false);
    setTheme('modern');setOptions({brandTitle:'KRISHAN SIR ONLINE LEARNING'});
    setStatus('Checking template permissions…');
    if(!user?.id)return;
    void (async()=>{
      try {
        const ok=await canPublishResultTemplate();
        if(!alive)return;
        if(!ok){setStatus('Template publication is limited to authorized Super Admins.');return;}
        const current=await getPublishedResultTemplate();
        if(!alive)return;
        if(current){setTheme(current.theme);setOptions(current.options);setVersion(current.version);}
        setAllowed(true);setReadyOwner(user.id);setStatus('');
      } catch {if(alive)setStatus('Template backend is not available. Existing results remain unchanged.');}
    })();
    return()=>{alive=false;};
  },[user?.id]);
  const checkPdf=async()=>{
    if(!allowed||!user||readyOwner!==user.id||busy)return;
    const actor=user.id;
    setBusy(true);setStatus('Checking live PDF engine with sample data…');
    try{
      const {data,error}=await requireSupabase().functions.invoke('ksol-result-pdf-generate/health',{body:{}});
      if(error||data?.status!=='HOSTED_SYNTHETIC_PDF_OK'||!Number.isSafeInteger(data.bytes)||data.bytes<8||data.bytes>10485760)throw new Error('Unconfirmed PDF check');
      if(owner.current===actor)setStatus('Live PDF engine passed with synthetic data. No student results were generated or published.');
    }catch{if(owner.current===actor)setStatus('Live PDF check was not confirmed. No student results were published.');}
    finally{if(owner.current===actor)setBusy(false);}
  };
  const setupOriginal=async()=>{
    if(!allowed||!user||readyOwner!==user.id||busy||version!==null)return;
    if(!confirm('Verify the live PDF engine and publish the original KSOL design as the initial template? No student result will be generated or released.'))return;
    const actor=user.id;
    const original:ResultTemplateOptions={brandTitle:'KRISHAN SIR ONLINE LEARNING',tagline:'Examination Report Card',showLogo:true,showPortrait:true,showInstitution:true,showMetrics:true,showSubjectTable:true,watermarkOpacity:6};
    setBusy(true);setStatus('Checking live PDF engine before initial publication…');
    try{
      const {data,error}=await requireSupabase().functions.invoke('ksol-result-pdf-generate/health',{body:{}});
      if(error||data?.status!=='HOSTED_SYNTHETIC_PDF_OK'||!Number.isSafeInteger(data.bytes)||data.bytes<8||data.bytes>10485760)throw new Error('Live PDF check not confirmed');
      if(owner.current!==actor)return;
      // Do not silently replace an existing design from another administrator.
      const existing=await getPublishedResultTemplate();
      if(owner.current!==actor)return;
      if(existing){setTheme(existing.theme);setOptions(existing.options);setVersion(existing.version);setStatus('A template already exists. Review it before changing the design.');return;}
      const next=await publishResultTemplate('modern',original,'Initial publication of original KSOL red navy design');
      if(owner.current!==actor)return;
      setTheme('modern');setOptions(original);setVersion(next);setReason('');
      setStatus('Live PDF engine verified and original design published. No student results were released.');
    }catch{if(owner.current===actor)setStatus('Setup not confirmed. Refresh to check whether a template exists before retrying.');}
    finally{if(owner.current===actor)setBusy(false);}
  };
  const save=async()=>{
    if(!allowed||!user||readyOwner!==user.id||busy||reason.trim().length<12)return;
    const actor=user.id;
    if(!confirm('Publish the shared report card design? This does not publish student results.'))return;
    setBusy(true);setStatus('');
    try{
      const next=await publishResultTemplate(theme,options,reason);
      if(owner.current!==actor)return;
      setVersion(next);setReason('');setStatus('Template published. Version '+next+'. No student results were sent.');
    }catch{if(owner.current===actor)setStatus('Publication was not confirmed. Refresh to check the current version before retrying.');}
    finally{if(owner.current===actor)setBusy(false);}
  };
  const field=(key:'brandTitle'|'tagline'|'footerNote',label:string,maxLength:number)=><label className="block text-xs font-semibold text-slate-700">{label}<input className="mt-1 block w-full rounded-lg border p-2 text-sm" value={options[key]??''} maxLength={maxLength} disabled={busy} onChange={e=>setOptions(prev=>({...prev,[key]:e.target.value}))}/></label>;
  const toggle=(key:'showInstitution'|'showMetrics'|'showLogo'|'showPortrait',label:string)=><label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={options[key]!==false} disabled={busy} onChange={e=>setOptions(prev=>({...prev,[key]:e.target.checked}))}/>{label}</label>;
  return <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
    <h3 className="font-bold text-slate-900">Report Card Template</h3>
    <p className="text-xs text-slate-600">Shared design only. Individual approved result PDFs and student publication are separate.</p>
    {status&&<p role="status" className="text-sm text-slate-600">{status}</p>}
    {allowed&&user&&readyOwner===user.id&&<><AdminResultLogo key={user.id} actor={user.id}/><div className="grid gap-4 md:grid-cols-2">
      <div className="space-y-3"><label className="block text-xs font-semibold">Theme<select value={theme} disabled={busy} onChange={e=>setTheme(e.target.value as ResultTemplateTheme)} className="mt-1 block w-full rounded-lg border p-2"><option value="modern">Original KSOL Red–Navy</option><option value="classic">Classic</option><option value="minimal">Minimal</option></select></label>
      {field('brandTitle','Institution heading',80)}{field('tagline','Tagline',110)}{field('footerNote','Footer note',180)}
      {toggle('showLogo','Show KSOL logo')}{theme==='modern'&&toggle('showPortrait','Show portrait watermark')}{toggle('showInstitution','Show school name')}{toggle('showMetrics','Show additional correct-answer count')}
      <label className="block text-xs font-semibold text-slate-700">Watermark opacity: {options.watermarkOpacity??6}%<input type="range" min={0} max={18} step={1} value={options.watermarkOpacity??6} disabled={busy} onChange={e=>setOptions(prev=>({...prev,watermarkOpacity:Number(e.target.value)}))} className="mt-1 block w-full"/></label>
      <label className="block text-xs font-semibold">Reason for publication (12–1000 characters)<textarea className="mt-1 block w-full rounded-lg border p-2" value={reason} maxLength={1000} disabled={busy} onChange={e=>setReason(e.target.value)}/></label>
      </div><div aria-label="Design sample with no student data" className={'rounded-xl border p-5 text-center '+(theme==='modern'?'border-[#082b62] bg-white ring-2 ring-[#082b62]/20':theme==='classic'?'border-amber-800 bg-amber-50':'border-slate-300 bg-white')}>
      <p className="text-xs uppercase tracking-wider">Design sample · No student data</p>{options.showLogo!==false&&<img src={`${import.meta.env.BASE_URL}images/file_0000000037ec8208af2a0ed280e2faf8.png`} alt="KSOL logo" className="mx-auto mt-3 h-12 w-12 rounded-full object-contain"/>}<h4 className="mt-3 text-xl font-bold">{options.brandTitle||'KRISHAN SIR ONLINE LEARNING'}</h4><p className="text-xs">{options.tagline}</p><div className="relative my-4 overflow-hidden rounded border bg-white p-4 text-left text-xs">{theme==='modern'&&options.showPortrait!==false?<img aria-hidden="true" alt="" src={`${import.meta.env.BASE_URL}images/krishan-sir.png`} className="pointer-events-none absolute left-1/2 top-1/2 h-4/5 w-4/5 -translate-x-1/2 -translate-y-1/2 object-contain" style={{opacity:(options.watermarkOpacity??6)/100}}/>:<span aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center text-4xl font-extrabold text-slate-700" style={{opacity:(options.watermarkOpacity??6)/100,transform:'rotate(-25deg)'}}>KSOL</span>}<p className={'relative rounded py-2 text-center font-bold '+(theme==='modern'?'bg-[#082b62] text-white':'')}>RESULT REPORT CARD / परीक्षा अंकपत्र</p><dl className="relative mt-3 grid grid-cols-2 gap-2 rounded border border-slate-200 p-2"><div>Student: Sample Student</div><div>Roll: SYN-01</div><div>Class: 10</div><div>Test: Sample Test</div>{options.showInstitution!==false&&<div className="col-span-2">School: Sample School</div>}</dl><table className="relative mt-3 w-full table-fixed border-collapse text-[10px]"><thead className={theme==='modern'?'bg-[#b90828] text-white':'bg-slate-100'}><tr>{['Subject','Max','Obtained','%'].map((label,i)=><th key={label} className={'border border-slate-300 p-1 '+(theme==='modern'&&i===0?'bg-[#082b62]':'')}>{label}</th>)}</tr></thead><tbody><tr>{['Social Science','10','8','80%'].map((value,i)=><td key={i} className="break-words border border-slate-300 p-1 text-center">{value}</td>)}</tr></tbody></table><div className="relative mt-3 flex flex-wrap justify-around gap-2 rounded border bg-slate-50 p-2 font-bold"><span>Total: 8/10</span><span>80%</span>{options.showMetrics!==false&&<span>Correct: 8</span>}</div><p className="relative mt-3 text-center text-[10px] text-slate-500">Single examination sample</p><p className={'relative mt-3 rounded py-2 text-center '+(theme==='modern'?'bg-[#082b62] text-white':'bg-slate-100')}>krishansir.online</p></div><p className="text-xs">{options.footerNote}</p></div>
      </div><div className="flex flex-wrap items-center gap-3"><button type="button" disabled={busy||reason.trim().length<12} onClick={()=>void save()} className="rounded-xl bg-sky-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy?'Publishing…':'Publish Design'}</button>{version===null&&<button type="button" disabled={busy} onClick={()=>void setupOriginal()} className="rounded-xl bg-[#082b62] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Verify &amp; Publish Original Design</button>}<button type="button" disabled={busy} onClick={()=>void checkPdf()} className="rounded-xl border border-sky-900 px-4 py-2 text-sm font-bold text-sky-900 disabled:opacity-50">Check Live PDF Engine</button><span className="text-xs text-slate-500">Published version: {version??'Not yet published'}</span></div></>}
  </section>;
}
