import { downloadScoreCardImage, type ScoreCardImageFormat } from '../lib/scoreCardImage';
import React,{useEffect,useRef,useState} from 'react';
import {useAuth} from '../context/AuthContext';
import {getMyReleasedResultCardVersion,getMyResultCardPdfDownload,isResultCardBackendEnabled} from '../services/resultCardBackend';

function AuthorizedDownload({attemptId,ownerId}:{attemptId:string;ownerId:string}){
  const {user}=useAuth();
  const active=useRef(false);
  const current=useRef(user?.id);current.current=user?.id;
  const lock=useRef(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [preview,setPreview]=useState<{url:string;version:number}|null>(null);
  useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview.url);},[preview]);
  useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
  async function openPdf(mode:'preview'|'download'|ScoreCardImageFormat){
    if(lock.current||current.current!==ownerId)return;
    lock.current=true;setBusy(true);setMessage('');setPreview(null);
    try{
      const version=await getMyReleasedResultCardVersion(attemptId);
      if(!active.current||current.current!==ownerId)return;
      if(version===null){setMessage('Official PDF अभी जारी नहीं हुई है।');return;}
      const pdf=await getMyResultCardPdfDownload(attemptId,version);
      if(!active.current||current.current!==ownerId)return;
      if(mode==='png'||mode==='jpg'){await downloadScoreCardImage(pdf,mode,'KSOL-Report-Card-v'+version,()=>active.current&&current.current===ownerId);if(active.current&&current.current===ownerId)setMessage('Image download requested.');return;}
      const url=URL.createObjectURL(pdf);
      if(mode==='preview'){setPreview({url,version});return;}
      try{
        const anchor=document.createElement('a');anchor.href=url;anchor.download='KSOL-Report-Card-v'+version+'.pdf';anchor.click();
      }finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
      setMessage('PDF download requested.');
    }catch{if(active.current&&current.current===ownerId)setMessage('डाउनलोड उपलब्ध नहीं है या अनुमति समाप्त हो गई है। फिर से प्रयास करें।');}
    finally{lock.current=false;if(active.current&&current.current===ownerId)setBusy(false);}
  }
  return <div className="mt-3 space-y-2">
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={busy} onClick={()=>void openPdf('preview')} className="rounded-lg border border-sky-200 bg-white px-3 py-2 text-xs font-semibold text-sky-900 disabled:opacity-50">{busy?'Checking…':'Preview official Score Card'}</button>
      <button type="button" disabled={busy} onClick={()=>void openPdf('download')} className="rounded-lg border border-sky-200 bg-white px-3 py-2 text-xs font-semibold text-sky-900 disabled:opacity-50">Download official Report Card (PDF)</button>
      {(['png','jpg'] as const).map(format=><button key={format} type="button" disabled={busy} onClick={()=>void openPdf(format)} className="rounded-lg border border-sky-200 bg-white px-3 py-2 text-xs font-semibold text-sky-900 disabled:opacity-50">Download Ultra HD {format.toUpperCase()}</button>)}
    </div>
    {preview&&<section aria-label="Official private Score Card preview" className="space-y-2 rounded-xl border border-sky-200 p-2">
      <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-bold">Official Score Card · v{preview.version}</span><button type="button" onClick={()=>setPreview(null)} className="text-xs font-semibold underline">Close</button></div>
      <iframe title="Original private Score Card PDF" src={preview.url} className="h-[65vh] w-full rounded border"/>
      <a href={preview.url} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold underline">Open full PDF</a>
    </section>}
    {message&&<p role="status" className="mt-2 text-xs text-slate-600">{message}</p>}
  </div>;
}
export function StudentResultPdfDownload({attemptId,studentId,submitted}:{attemptId:string;studentId:string;submitted:boolean}){
  const {user}=useAuth();
  if(!isResultCardBackendEnabled()||!submitted||!user?.id||user.id!==studentId)return null;
  return <AuthorizedDownload key={user.id+':'+attemptId} ownerId={user.id} attemptId={attemptId}/>;
}
