import React,{useEffect,useState} from 'react';
import {AdminResultLogo} from './AdminResultLogo';
import {useAuth} from '../context/AuthContext';
import {canPublishResultTemplate} from '../services/resultTemplateService';

const artwork=import.meta.env.BASE_URL+'images/ksol-result-report-template-final.png';

export function AdminResultTemplatePanel(){
 const {user}=useAuth();
 const [allowed,setAllowed]=useState<string|null>(null);
 const [status,setStatus]=useState('Checking template permissions…');
 useEffect(()=>{
  let live=true;setAllowed(null);setStatus('Checking template permissions…');
  if(!user?.id)return;
  const actor=user.id;
  void canPublishResultTemplate().then(ok=>{if(live){setAllowed(ok?actor:null);setStatus(ok?'':'Only authorized Super Admins may manage result branding.');}}).catch(()=>{if(live)setStatus('Branding permissions could not be verified.');});
  return()=>{live=false;};
 },[user?.id]);
 return <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
  <h3 className="font-bold text-slate-900">Standard KSOL Result Card</h3>
  <p className="text-xs text-slate-600">One fixed online report design, with up to five examinations per page. Student information and scores come from private account records. Official PDF publication remains a separate workflow.</p>
  {status&&<p role="status" className="text-sm text-slate-600">{status}</p>}
  {user&&allowed===user.id&&<><AdminResultLogo key={user.id} actor={user.id}/><figure className="mx-auto max-w-md"><img src={artwork} alt="Standard KSOL result card artwork" className="w-full rounded-xl border"/><figcaption className="text-xs text-slate-500">Fixed artwork preview — no actual student data.</figcaption></figure></>}
 </section>;
}
