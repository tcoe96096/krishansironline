import {canCopyDrivePart} from '../lib/universalStorageBudget';
import React, {useRef,useState,useEffect} from 'react';
import {requireSupabase} from '../lib/supabase';

type Overview = {inventory:{total:number;verified:number;review:number;remainingBytes:number};configured:boolean;enabled:boolean;serving:boolean;budget:boolean};
const labels:Record<string,string>={
  DENIED:'Super Admin access required.', FILES_SETUP_REQUIRED:'Connect the files account in server settings first.',
  WRONG_GOOGLE_ACCOUNT:'Drive account mismatch. Check the separate files login.',
  TWO_DISTINCT_ACCOUNTS_REQUIRED:'Files and backups must use different Google accounts.',
  PRIVATE_ITEM_REQUIRED:'Choose a private folder owned by the files account.',
  LOW_DRIVE_SPACE:'Insufficient Drive capacity.', DRIVE_BUSY:'A transfer is already in progress.',
  DRIVE_BUDGET:'Transfer paused. Verify the current free allowance.', FILES_LOGIN_REQUIRED:'Renew the files account authorization.',
  DRIVE_BINDING_CHANGED:'Storage configuration changed. Review the existing copies before continuing.',
  SOURCE_RANGE:'Source range could not be verified. Review the held part.'
};
async function control(action:'status'|'preflight'|'copy-next') {
  const body = action==='copy-next'?{action,confirm:'COPY_VERIFIED_PRIVATE_PART'}:{action};
  const {data,error}=await requireSupabase().functions.invoke('ksol-drive-files',{body});
  if(error||!data){
    let code='';
    try{code=(await error.context.json()).error;}catch{/* keep generic error */}
    throw new Error(labels[code]||'Drive check failed. Refresh the status before retrying.');
  }
  return data;
}
export function DriveFilesPanel(){
 const [summary,setSummary]=useState<Overview|null>(null);
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false),[ready,setReady]=useState(false);
 const stop=useRef(false),lock=useRef(false);
 useEffect(()=>()=>{stop.current=true;},[]);
 const run=async(action:'status'|'preflight'|'copy-next')=>{
   if(lock.current)return;
   lock.current=true;stop.current=false;setBusy(true);setMessage('');setReady(false);
   try{
     if(action==='preflight'){
       const response=await control('preflight');
       if(response.separateAccount!==true||response.privateFolder!==true||response.fits!==true)throw Error('Account verification failed.');
       setReady(true);setMessage('Separate account and private folder verified. The next part fits.');
     } else if(action==='copy-next'){
       let count=0;
       for(;count<8&&!stop.current;count++){
         setMessage('Copying and verifying part '+(count+1)+' of up to 8…');
         const result=await control('copy-next');
         if(result.copied!==true)break;
       }
       setMessage(count+' parts verified. Source files retained. Run the account check again for the next batch.');
     }
     const result=await control('status');
     if(!result.inventory)throw Error('Inventory unavailable.');
     setSummary(result);
   }catch(e){setMessage(e instanceof Error?e.message:'Drive unavailable.');setReady(false);setSummary(null);}
   finally{lock.current=false;setBusy(false);}
 };
 const inv=summary?.inventory;
 const btn='rounded border border-indigo-200 bg-white px-3 py-2 font-semibold text-indigo-950 disabled:opacity-50';
 return <section className="rounded border border-indigo-200 p-3" aria-label="Google Drive file storage">
   <h4 className="font-bold text-indigo-950">Google Drive · Working files</h4>
   <p className="mt-1 text-slate-700">Use the separate files login. The backup account stays isolated. Originals remain available.</p>
   {summary&&inv&&<div className="mt-2 grid grid-cols-2 gap-2 rounded bg-indigo-50 p-2 sm:grid-cols-4">
     <span>{summary.configured?'Login configured':'Setup required'}</span>
     <span>{inv.verified} / {inv.total} files verified</span>
     <span>{(inv.remainingBytes/1048576).toFixed(2)} MiB pending</span>
     <span>{inv.review} for review</span>
     <span>Transfers {summary.enabled&&summary.budget?'enabled':'paused'}</span>
     <span>Drive reads {summary.serving?'enabled':'off'}</span>
   </div>}
   <div className="mt-2 flex flex-wrap gap-2">
    <button className={btn} type="button" disabled={busy} onClick={()=>run('status')}>Check file status</button>
    <button className={btn} type="button" disabled={busy||!summary?.configured} onClick={()=>run('preflight')}>Verify account</button>
    <button className={btn} type="button" disabled={busy||!canCopyDrivePart(summary,ready)} onClick={()=>run('copy-next')}>Copy up to 8 parts</button>
    {busy&&<button className={btn} type="button" onClick={()=>{stop.current=true;}}>Stop after current part</button>}
   </div>
   {summary?.configured===false&&<p className="mt-2">A Super Admin must complete the separate Google sign-in and store the connection in server settings.</p>}
   <p aria-live="polite" className="mt-1 font-medium text-indigo-900">{message}</p>
 </section>;
}
