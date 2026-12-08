import React,{useEffect,useState} from 'react';
import {ShieldCheck,Search} from 'lucide-react';
import {teacherCall} from '../services/teacherManagement';
type Result={found:false}|{found:true;employee_id:string;name:string;active:boolean;status:string;checked_at:string};
const pattern=/^KSOL-T-[A-F0-9]{12}$/;
export function TeacherIdVerification({userId,onLogin,initialId='',loading=false}:{userId?:string|null;onLogin?:()=>void;initialId?:string;loading?:boolean}){
 const [id,setId]=useState(pattern.test(initialId)?initialId:''),[result,setResult]=useState<Result|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{setResult(null);setError('');setId(pattern.test(initialId)?initialId:'');},[userId,initialId]);
 const run=async()=>{
  if(!userId||busy||!pattern.test(id))return;
  setBusy(true);setResult(null);setError('');
  try{
   const v=await teacherCall<Result>('teacher_id_card_verify',{p_employee_id:id});
   if(!v||typeof v.found!=='boolean'||(v.found&&(v.employee_id!==id||typeof v.active!=='boolean'||typeof v.name!=='string'||typeof v.status!=='string'||!Number.isFinite(Date.parse(v.checked_at)))))throw Error('Invalid server response');
   setResult(v);
  }catch{setError('Verification unavailable. Check your access and try again.');}finally{setBusy(false);}
 };
 return <section className="rounded-xl border border-violet-200 bg-white p-4" aria-label="Faculty ID verification"><h2 className="flex items-center gap-2 font-bold text-violet-950"><ShieldCheck className="h-5 w-5 text-violet-700"/>Faculty ID Verification</h2><p className="mt-2 text-sm text-slate-600">Check current service status using the employee reference. Only Super Admin can verify other teachers; teachers can verify their own card. A printed code alone is not proof of identity.</p>
 {loading?<p role="status" className="mt-3 text-sm">Checking session…</p>:!userId?<><p className="mt-3 text-sm font-semibold text-violet-900">Sign in to verify. If the code is not retained after login, scan the card again.</p>{onLogin&&<button type="button" onClick={onLogin} className="mt-2 rounded-lg bg-[#57318e] px-3 py-2 text-sm font-bold text-white">Sign in</button>}</>:<form className="mt-3 flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();void run();}}><label className="min-w-0 flex-1 text-xs font-semibold text-slate-600">Employee ID<input value={id} maxLength={19} onChange={e=>{setId(e.target.value.toUpperCase().trim());setResult(null);setError('');}} disabled={busy} placeholder="KSOL-T-XXXXXXXXXXXX" className="mt-1 block w-full rounded-lg border border-violet-200 p-2 font-mono text-sm"/></label><button type="submit" disabled={busy||!pattern.test(id)} className="self-end rounded-lg bg-[#57318e] px-3 py-2 text-sm font-bold text-white disabled:opacity-50"><Search className="mr-1 inline h-4 w-4"/>{busy?'Checking…':'Verify ID'}</button></form>}
 {result&&userId&&<div role="status" className={'mt-3 rounded-lg border p-3 text-sm '+(result.found&&result.active?'border-emerald-200 bg-emerald-50 text-emerald-900':'border-amber-200 bg-amber-50 text-amber-900')}>{result.found?<><p className="font-bold">{result.active?'Active · Approved Faculty':'Not active · '+result.status}</p><p className="mt-1 break-words">{result.name}</p><p className="font-mono text-xs">{result.employee_id}</p><p className="mt-1 text-xs">Checked: {new Date(result.checked_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</p><p className="mt-1 text-xs">Compare the card with the authorized record; this result is not authentication of the holder.</p></>:<p>No matching record accessible to this account.</p>}</div>}
 {error&&<p role="alert" className="mt-2 text-sm text-rose-800">{error}</p>}
 </section>;
}
