import React,{useEffect,useState} from 'react';
import {useAuth} from '../context/AuthContext';
import {requireSupabase} from '../lib/supabase';
import {getMyResultCardPdfDownload,previewAdminIssuedResultPdf} from '../services/resultCardBackend';

export function PrivateQrReport({token}:{token:string}){
 const {user}=useAuth();
 const [pdf,setPdf]=useState<{url:string;version:number;ownerId:string}|null>(null);
 const [status,setStatus]=useState('Checking access…');
 useEffect(()=>{
  let active=true;let url:string|undefined;
  setPdf(null);
  if(!user?.id){setStatus('Sign in using the student or authorized admin account to see the original Score Card.');return;}
  const uid=user.id;setStatus('Checking access…');
  void (async()=>{
   try{
    if(!/^[a-f0-9]{64}$/.test(token))throw Error('Invalid QR');
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('');
    const {data,error}=await requireSupabase().rpc('ksol_resolve_my_private_report',{p_token_sha256:hash});
    if(!active)return;
    if(error||!data||!['owner','admin'].includes(data.access)||!Number.isSafeInteger(data.version)||data.version<1||typeof data.attemptId!=='string')throw Error('Not available');
    const blob=await (data.access==='owner'?getMyResultCardPdfDownload(data.attemptId,data.version):previewAdminIssuedResultPdf(data.attemptId,data.version));
    if(!active)return;
    url=URL.createObjectURL(blob);setPdf({url,version:data.version,ownerId:uid});setStatus('');
   }catch{if(active)setStatus('Original Score Card unavailable for this account. / इस खाते के लिए मूल स्कोर कार्ड उपलब्ध नहीं है।');}
  })();
  return()=>{active=false;if(url)URL.revokeObjectURL(url);};
 },[user?.id,token]);
 const visible=pdf&&pdf.ownerId===user?.id?pdf:null;
 return <section className="mx-auto my-5 max-w-4xl rounded-xl border border-sky-200 bg-white p-4">
  <h2 className="mb-3 text-lg font-bold text-purple-900">Original Score Card / मूल स्कोर कार्ड</h2>
  {status&&<p role="status" className="text-sm text-slate-700">{status}</p>}
  {visible&&<><iframe title="Original authorized Score Card" src={visible.url} className="h-[70vh] w-full rounded border"/><div className="mt-3 flex flex-wrap gap-3"><a href={visible.url} download={'KSOL-Report-Card-v'+visible.version+'.pdf'} className="rounded-lg bg-purple-800 px-4 py-2 text-sm font-bold text-white">Download PDF</a><a href={visible.url} target="_blank" rel="noopener noreferrer" className="rounded-lg border px-4 py-2 text-sm font-bold">Open full PDF</a></div></>}
 </section>;
}
