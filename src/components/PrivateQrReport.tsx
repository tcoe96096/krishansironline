import { downloadScoreCardImage, type ScoreCardImageFormat } from '../lib/scoreCardImage';
import React,{useEffect,useState} from 'react';
import {useAuth} from '../context/AuthContext';
import {requireSupabase} from '../lib/supabase';
import {getMyResultCardPdfDownload,previewAdminIssuedResultPdf} from '../services/resultCardBackend';

export function PrivateQrReport({token}:{token:string}){
 const {user}=useAuth();
 const [pdf,setPdf]=useState<{url:string;version:number;ownerId:string;token:string;attemptId:string;access:'owner'|'admin'}|null>(null);
 const [imageBusy,setImageBusy]=useState(false);
 const [imageError,setImageError]=useState('');
 const imageLock=React.useRef(false);
 const identity=React.useRef({uid:user?.id,token});identity.current={uid:user?.id,token};
 const mounted=React.useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const [status,setStatus]=useState('Checking access…');
 const [googleBusy,setGoogleBusy]=useState(false);
 const googleEnabled=import.meta.env.VITE_GOOGLE_STUDENT_REGISTRATION_ENABLED==='true';
 async function continueWithGoogle(){
  if(googleBusy||user||!googleEnabled||! /^[a-f0-9]{64}$/.test(token))return;
  setGoogleBusy(true);
  try{
   // Use the already configured Google OAuth callback, but do not start learner registration.
   sessionStorage.setItem('ksol.qr-google-return',JSON.stringify({token,expires:Date.now()+15*60*1000}));
   const base=import.meta.env.BASE_URL.replace(/\/$/,'');
   const redirectTo=new URL(base+'/student-dashboard/',window.location.origin).toString();
   const {error}=await requireSupabase().auth.signInWithOAuth({provider:'google',options:{redirectTo,queryParams:{prompt:'select_account'}}});
   if(error)throw error;
  }catch{
   try{sessionStorage.removeItem('ksol.qr-google-return');}catch{}
   setGoogleBusy(false);setStatus('Google sign-in unavailable. / Google लॉगिन उपलब्ध नहीं है।');
  }
 }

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
    url=URL.createObjectURL(blob);setPdf({url,version:data.version,ownerId:uid,token,attemptId:data.attemptId,access:data.access});setStatus('');
   }catch{if(active)setStatus('Original Score Card unavailable for this account. / इस खाते के लिए मूल स्कोर कार्ड उपलब्ध नहीं है।');}
  })();
  return()=>{active=false;if(url)URL.revokeObjectURL(url);};
 },[user?.id,token]);
 const visible=pdf&&pdf.ownerId===user?.id&&pdf.token===token?pdf:null;
 async function downloadImage(format:ScoreCardImageFormat){
  if(!visible||imageLock.current)return;
  const report=visible;
  const valid=()=>mounted.current&&identity.current.uid===report.ownerId&&identity.current.token===report.token;
  imageLock.current=true;setImageBusy(true);setImageError('');
  try{
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(report.token))),b=>b.toString(16).padStart(2,'0')).join('');
   const {data,error}=await requireSupabase().rpc('ksol_resolve_my_private_report',{p_token_sha256:hash});
   if(!valid())return;
   if(error||!data||data.access!==report.access||data.version!==report.version||data.attemptId!==report.attemptId)throw Error('Report changed');
   const blob=await (report.access==='owner'?getMyResultCardPdfDownload(report.attemptId,report.version):previewAdminIssuedResultPdf(report.attemptId,report.version));
   if(valid())await downloadScoreCardImage(blob,format,'KSOL-Report-Card-v'+report.version,valid);
  }catch{if(valid())setImageError('Image unavailable. Reopen the authorized report or use PDF.');}
  finally{imageLock.current=false;if(mounted.current)setImageBusy(false);}
 }
 return <section className="mx-auto my-5 max-w-4xl rounded-xl border border-sky-200 bg-white p-4">
  <h2 className="mb-3 text-lg font-bold text-purple-900">Original Score Card / मूल स्कोर कार्ड</h2>
  {status&&<p role="status" className="text-sm text-slate-700">{status}</p>}
  {!user&&googleEnabled&&<div className="mt-3 space-y-2">
   <button type="button" disabled={googleBusy} onClick={()=>void continueWithGoogle()} className="rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-bold disabled:opacity-50">{googleBusy?'Opening Google…':'Continue with Google / Google से आगे बढ़ें'}</button>
   <p className="text-xs text-slate-600">No separate student profile is required for this identity check. Google sign-in creates or resumes an authentication session; access to the original PDF still requires ownership or authorized admin access.</p>
  </div>}
  {user&&!visible&&<a href={'/verify-result/#'+token} rel="noreferrer" className="mt-3 inline-block text-sm font-semibold text-purple-900 underline">Return to public verification / सार्वजनिक सत्यापन पर लौटें</a>}
  {visible&&<><iframe title="Original authorized Score Card" src={visible.url} className="h-[70vh] w-full rounded border"/><div className="mt-3 flex flex-wrap gap-3"><a href={visible.url} download={'KSOL-Report-Card-v'+visible.version+'.pdf'} className="rounded-lg bg-purple-800 px-4 py-2 text-sm font-bold text-white">Download PDF</a>{(['png','jpg'] as const).map(format=><button key={format} type="button" disabled={imageBusy} onClick={()=>void downloadImage(format)} className="rounded-lg border border-purple-300 px-4 py-2 text-sm font-bold text-purple-900 disabled:opacity-50">Download Ultra HD {format.toUpperCase()}</button>)}<a href={visible.url} target="_blank" rel="noopener noreferrer" className="rounded-lg border px-4 py-2 text-sm font-bold">Open full PDF</a></div>{imageBusy&&<p role="status" className="text-xs">Preparing image…</p>}{imageError&&<p role="alert" className="text-xs text-rose-700">{imageError}</p>}</>}
 </section>;
}
