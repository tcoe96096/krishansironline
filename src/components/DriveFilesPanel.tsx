import {canCopyDrivePart,driveBatchCapacity,DRIVE_PART_BYTES} from '../lib/universalStorageBudget';
import {assessManualEgress,type EgressReading} from '../lib/manualEgressReading';
import React, {useRef,useState,useEffect} from 'react';
import {requireSupabase} from '../lib/supabase';

type Overview = {inventory:{total:number;verified:number;review:number;remainingBytes:number};configured:boolean;enabled:boolean;serving:boolean;budget:boolean};
const labels:Record<string,string>={
  DENIED:'Super Admin access required.', FILES_SETUP_REQUIRED:'Connect the files account in server settings first.',
  WRONG_GOOGLE_ACCOUNT:'Drive account mismatch. Check the separate files login.',
  TWO_DISTINCT_ACCOUNTS_REQUIRED:'Files and backups must use different Google accounts.',
  PRIVATE_ITEM_REQUIRED:'Choose a private folder owned by the files account.',
  LOW_DRIVE_SPACE:'Insufficient Drive capacity.', DRIVE_BUSY:'A transfer is already in progress.',
  QUOTA_UNKNOWN:'Drive did not confirm the available space. Check the files account.',
  QUOTA_SETUP_REQUIRED:'Confirm the free Drive API tier in the private server configuration.',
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
export function DriveFilesPanel({reading}:{reading:EgressReading}){
 const currentReading=useRef(reading);
 currentReading.current=reading;
 const egress=assessManualEgress(reading);
 const [summary,setSummary]=useState<Overview|null>(null);
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false),[capacity,setCapacity]=useState(0);
 const [copying,setCopying]=useState(false);
 const stop=useRef(false),lock=useRef(false);
 useEffect(()=>()=>{stop.current=true;},[]);
 const run=async(action:'status'|'preflight'|'copy-next',parts=1)=>{
   if(lock.current)return;
   if(action==='copy-next'&&(!canCopyDrivePart(summary,capacity>0,assessManualEgress(currentReading.current).status)||parts<1||parts>capacity||!Number.isInteger(parts)))return;
   lock.current=true;stop.current=false;setBusy(true);setMessage('');setCapacity(0);
   setCopying(action==='copy-next');
   try{
     if(action==='preflight'){
       const response=await control('preflight');
       const max=driveBatchCapacity(response);
       if(!max)throw Error('Could not verify the account, private folder and space for a full part.');
       const space=response.usableBytes===undefined?'One part checked.':
         (response.usableBytes/1048576).toFixed(2)+' MiB available after the 1 GiB reserve.';
       setCapacity(response.writesEnabled===true?max:0);
       setMessage('Separate account and private folder verified. '+space);
     } else if(action==='copy-next'){
       let count=0;
       for(;count<parts&&!stop.current;count++){
         // A reading may expire or be cleared while the current part is being verified.
         if(assessManualEgress(currentReading.current).status!=='review')break;
         setMessage('Copying and verifying part '+(count+1)+' of '+parts+'…');
         const result=await control('copy-next');
         if(result.copied===false)break;
         if(result.copied!==true)throw Error('Unconfirmed copy. Check the inventory before retrying.');
       }
       const next=assessManualEgress(currentReading.current).status==='review'?
         'Verify the account again before continuing.':'Transfer paused. Check the current Supabase usage reading.';
       setMessage(count+(count===1?' part':' parts')+' verified. Originals retained. '+next);
     }
     const result=await control('status');
     if(!result.inventory)throw Error('Inventory unavailable.');
     setSummary(result);
   }catch(e){setMessage(e instanceof Error?e.message:'Drive unavailable.');setCapacity(0);setSummary(null);}
   finally{lock.current=false;setBusy(false);setCopying(false);}
 };
 const inv=summary?.inventory;
 const canCopy=!busy&&canCopyDrivePart(summary,capacity>0,egress.status);
 const btn='rounded border border-indigo-200 bg-white px-3 py-2 font-semibold text-indigo-950 disabled:opacity-50';
 return <section className="rounded border border-indigo-200 p-3" aria-label="Google Drive file storage">
   <h4 className="font-bold text-indigo-950">Google Drive · Working files</h4>
   <p className="mt-1 text-slate-700">Use the separate files login. The backup account stays isolated. Originals remain available.</p>
   {summary&&inv&&<div className="mt-2 grid grid-cols-2 gap-2 rounded bg-indigo-50 p-2 sm:grid-cols-4">
     <span>{summary.configured?'Login configured':'Setup required'}</span>
     <span>{inv.verified} / {inv.total} files verified</span>
     <span>{(inv.remainingBytes/1048576).toFixed(2)} MiB pending</span>
     <span>{inv.review} for review</span>
     <span>Transfer switch {summary.enabled?'on':'off'}</span>
     <span>Source budget {summary.budget?'configured':'missing or expired'}</span>
     <span>Drive reads {summary.configured&&summary.serving?'enabled':'off'}</span>
   </div>}
   <div className="mt-2 flex flex-wrap gap-2">
    <button className={btn} type="button" disabled={busy} onClick={()=>run('status')}>Check file status</button>
    <button className={btn} type="button" disabled={busy||!summary?.configured} onClick={()=>run('preflight')}>Verify account</button>
    <button className={btn} type="button" disabled={!canCopy} onClick={()=>run('copy-next')}>Copy 1 part</button>
    {capacity>1&&<button className={btn} type="button" disabled={!canCopy} onClick={()=>run('copy-next',capacity)}>Copy up to {capacity} parts</button>}
    {copying&&<button className={btn} type="button" onClick={()=>{stop.current=true;}}>Stop after current part</button>}
   </div>
   {summary?.configured===false&&<p className="mt-2">A Super Admin must complete the separate Google sign-in and store the connection in server settings.</p>}
   {egress.status!=='review'&&<p className="mt-2 text-amber-900">{egress.status==='hold'?'Copying paused. The current Supabase usage leaves too little free transfer capacity.':'Copying paused. Save a current Supabase usage reading above to check the transfer allowance.'}</p>}
   {canCopy&&<p className="mt-2">Each part copies up to {DRIVE_PART_BYTES/1048576} MiB of real files. Confirm the remaining free Supabase transfer allowance before copying. The server checks the configured budget for each part.</p>}
   <p aria-live="polite" className="mt-1 font-medium text-indigo-900">{message}</p>
 </section>;
}
