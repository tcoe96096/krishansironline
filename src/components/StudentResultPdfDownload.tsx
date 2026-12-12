import React,{useEffect,useRef,useState} from 'react';
import {useAuth} from '../context/AuthContext';
import {getMyReleasedResultCardVersion,getMyResultCardPdfDownload,isResultCardBackendEnabled,getMyResultPublicSharingStatus,withdrawMyResultPublicSharing,type ResultPublicSharingStatus} from '../services/resultCardBackend';

function AuthorizedDownload({attemptId,ownerId}:{attemptId:string;ownerId:string}){
  const {user}=useAuth();
  const active=useRef(false);
  const current=useRef(user?.id);current.current=user?.id;
  const lock=useRef(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [sharing,setSharing]=useState<ResultPublicSharingStatus|null>(null);
  const [sharingMessage,setSharingMessage]=useState('');
  const [sharingBusy,setSharingBusy]=useState(false);
  const sharingLock=useRef(false);
  async function sharingAction(withdraw=false){
    if(sharingLock.current||current.current!==ownerId)return;
    if(withdraw&&!window.confirm('Stop public QR sharing for this report? Your private PDF remains available.'))return;
    sharingLock.current=true;setSharingBusy(true);setSharingMessage('');
    try{
      if(withdraw){
        await withdrawMyResultPublicSharing(attemptId);
        if(!active.current||current.current!==ownerId)return;
        setSharing('withdrawn');setSharingMessage('QR sharing stopped. Your private PDF is unchanged.');
      }else{
        const status=await getMyResultPublicSharingStatus(attemptId);
        if(!active.current||current.current!==ownerId)return;
        setSharing(status);
      }
    }catch{if(active.current&&current.current===ownerId){setSharing(null);setSharingMessage('Sharing status could not be confirmed. Try again.');}}
    finally{sharingLock.current=false;if(active.current&&current.current===ownerId)setSharingBusy(false);}
  }

  useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
  async function download(){
    if(lock.current||current.current!==ownerId)return;
    lock.current=true;setBusy(true);setMessage('');
    try{
      const version=await getMyReleasedResultCardVersion(attemptId);
      if(!active.current||current.current!==ownerId)return;
      if(version===null){setMessage('Official PDF अभी जारी नहीं हुई है।');return;}
      const pdf=await getMyResultCardPdfDownload(attemptId,version);
      if(!active.current||current.current!==ownerId)return;
      const url=URL.createObjectURL(pdf);
      try{
        const anchor=document.createElement('a');anchor.href=url;anchor.download='KSOL-Report-Card-v'+version+'.pdf';anchor.click();
      }finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
      setMessage('PDF download requested.');
    }catch{if(active.current&&current.current===ownerId)setMessage('PDF उपलब्ध नहीं है या अनुमति समाप्त हो गई है। फिर से प्रयास करें।');}
    finally{lock.current=false;if(active.current&&current.current===ownerId)setBusy(false);}
  }
  return <div className="mt-3"><button type="button" disabled={busy} onClick={()=>void download()} className="rounded-lg border border-sky-200 bg-white px-3 py-2 text-xs font-semibold text-sky-900 disabled:opacity-50">{busy?'Checking…':'Download official Report Card (PDF)'}</button>{message&&<p role="status" className="mt-2 text-xs text-slate-600">{message}</p>}
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <button type="button" disabled={sharingBusy} onClick={()=>void sharingAction()} className="text-xs font-medium text-slate-600 underline disabled:opacity-50">{sharingBusy?'Checking…':'QR sharing settings'}</button>
      {sharing==='authorized'&&<span className="text-xs text-slate-600">Sharing authorization recorded</span>}
      {sharing==='disabled'&&<span className="text-xs text-slate-600">Sharing not authorized</span>}
      {sharing==='withdrawn'&&<span className="text-xs text-slate-600">Sharing stopped</span>}
      {sharing==='unavailable'&&<span className="text-xs text-slate-600">No shareable QR on this report</span>}
      {(sharing==='authorized'||sharing==='disabled')&&<button type="button" disabled={sharingBusy} onClick={()=>void sharingAction(true)} className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700 disabled:opacity-50">Stop QR sharing</button>}
    </div>
    {sharingMessage&&<p role="status" className="mt-1 text-xs text-slate-600">{sharingMessage}</p>}
  </div>;
}
export function StudentResultPdfDownload({attemptId,studentId,submitted}:{attemptId:string;studentId:string;submitted:boolean}){
  const {user}=useAuth();
  if(!isResultCardBackendEnabled()||!submitted||!user?.id||user.id!==studentId)return null;
  return <AuthorizedDownload key={user.id+':'+attemptId} ownerId={user.id} attemptId={attemptId}/>;
}
