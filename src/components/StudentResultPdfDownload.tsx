import React,{useEffect,useRef,useState} from 'react';
import {useAuth} from '../context/AuthContext';
import {getMyReleasedResultCardVersion,getMyResultCardPdfDownload,isResultCardBackendEnabled,verifyMyResultCardBarcode} from '../services/resultCardBackend';

function AuthorizedDownload({attemptId,ownerId}:{attemptId:string;ownerId:string}){
  const {user}=useAuth();
  const active=useRef(false);
  const current=useRef(user?.id);current.current=user?.id;
  const lock=useRef(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [reference,setReference]=useState('');
  const [selectedPdf,setSelectedPdf]=useState<File|null>(null);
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
  async function verify(){
    if(lock.current||current.current!==ownerId||!selectedPdf||!/^\d{20}$/.test(reference))return;
    const hex=attemptId.replace(/-/g,'').slice(0,16);
    const expected=parseInt(hex.slice(0,8),16).toString().padStart(10,'0')+parseInt(hex.slice(8),16).toString().padStart(10,'0');
    if(reference!==expected){setMessage('Barcode does not match this examination.');return;}
    lock.current=true;setBusy(true);setMessage('');
    try{
      const version=await getMyReleasedResultCardVersion(attemptId);
      if(!active.current||current.current!==ownerId)return;
      if(version===null){setMessage('No currently released official PDF.');return;}
      const verified=await verifyMyResultCardBarcode(reference,version,selectedPdf);
      if(active.current&&current.current===ownerId)setMessage(verified?'Verified: exact bytes of the current released PDF.':'Not verified: PDF, barcode or release version does not match.');
    }catch{if(active.current&&current.current===ownerId)setMessage('Verification unavailable. Please retry later.');}
    finally{lock.current=false;if(active.current&&current.current===ownerId)setBusy(false);}
  }
  return <div className="mt-3"><button type="button" disabled={busy} onClick={()=>void download()} className="rounded-lg border border-sky-200 bg-white px-3 py-2 text-xs font-semibold text-sky-900 disabled:opacity-50">{busy?'Checking…':'Download official Report Card (PDF)'}</button><details className="mt-2 rounded-lg border border-slate-200 p-3 text-xs"><summary className="cursor-pointer font-semibold text-sky-900">Verify official PDF / बारकोड सत्यापन</summary><p className="mt-2 text-slate-600">Enter or scan the 20-digit barcode with a keyboard scanner and select the original PDF. Only its fingerprint is sent; the file is not uploaded.</p><label className="mt-2 block">Barcode reference<input type="text" inputMode="numeric" autoComplete="off" maxLength={20} value={reference} disabled={busy} onChange={e=>{setReference(e.target.value.replace(/\D/g,''));setMessage('');}} className="mt-1 block w-full rounded border p-2"/></label><label className="mt-2 block">Official PDF<input type="file" accept="application/pdf,.pdf" disabled={busy} onChange={e=>{setSelectedPdf(e.target.files?.[0]??null);setMessage('');}} className="mt-1 block w-full"/></label><button type="button" disabled={busy||!selectedPdf||!/^\d{20}$/.test(reference)} onClick={()=>void verify()} className="mt-2 rounded-lg bg-sky-900 px-3 py-2 font-semibold text-white disabled:opacity-50">Verify PDF</button></details>{message&&<p role="status" className="mt-2 text-xs text-slate-600">{message}</p>}</div>;
}
export function StudentResultPdfDownload({attemptId,studentId,submitted}:{attemptId:string;studentId:string;submitted:boolean}){
  const {user}=useAuth();
  if(!isResultCardBackendEnabled()||!submitted||!user?.id||user.id!==studentId)return null;
  return <AuthorizedDownload key={user.id+':'+attemptId} ownerId={user.id} attemptId={attemptId}/>;
}
