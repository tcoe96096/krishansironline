import React,{useEffect,useState} from 'react';

const repo='tcoe96096/krishansironline';
const workflows=[
 {label:'Production database backup',file:'ksol-production-cloud-encrypted-backup.yml'},
 {label:'Production storage backup',file:'ksol-production-storage-backup.yml'},
 {label:'Hosted application database recovery',file:'ksol-hosted-application-database-restore.yml'},
 {label:'Hosted storage recovery',file:'ksol-hosted-storage-restore.yml'},
 {label:'Public website availability',file:'ksol-public-website-health.yml'},
] as const;
type Run={id:number;status:string;conclusion:string|null;created_at:string;updated_at:string};
type Result={file:string;run?:Run;error?:string};
const runStatus=(run:Run)=>run.status==='completed'?(run.conclusion||'unknown'):run.status;
export function AdminCloudWorkflowStatus({healthOnly=false,deploymentOnly=false}:{healthOnly?:boolean;deploymentOnly?:boolean}){
 const [results,setResults]=useState<Result[]>([]);
 const [busy,setBusy]=useState(false);
 const [refresh,setRefresh]=useState(0);
 const [checked,setChecked]=useState('');
 const items=deploymentOnly?[{label:'Production website deployment',file:'408256066'}]:workflows.filter(x=>healthOnly?x.file==='ksol-public-website-health.yml':x.file!=='ksol-public-website-health.yml');
 useEffect(()=>{
  const controller=new AbortController();
  let active=true;
  setBusy(true);
  const timer=window.setTimeout(()=>controller.abort(),12000);
  void Promise.all(items.map(async({file}):Promise<Result>=>{
   try{
    const response=await fetch('https://api.github.com/repos/'+repo+'/actions/workflows/'+file+'/runs?branch=main&per_page=1',{headers:{Accept:'application/vnd.github+json'},credentials:'omit',signal:controller.signal});
    if(!response.ok)return {file,error:response.status===403||response.status===429?'API access or rate limit; open workflow history.':'GitHub HTTP '+response.status};
    const data=await response.json();
    const run=data?.workflow_runs?.[0];
    if(!run)return {file,error:'No run returned for main.'};
    if(!Number.isSafeInteger(run.id)||typeof run.status!=='string'||typeof run.created_at!=='string'||typeof run.updated_at!=='string')return {file,error:'Unexpected GitHub response.'};
    return {file,run:{id:run.id,status:run.status,conclusion:typeof run.conclusion==='string'?run.conclusion:null,created_at:run.created_at,updated_at:run.updated_at}};
   }catch{return {file,error:'GitHub status unavailable; open workflow history.'};}
  })).then(rows=>{if(active){setResults(rows);setChecked(new Date().toLocaleString());setBusy(false);}}).finally(()=>window.clearTimeout(timer));
  return()=>{active=false;window.clearTimeout(timer);controller.abort();};
 },[healthOnly,deploymentOnly,refresh]);
 return <section className="min-w-0 border border-blue-200 bg-white">
  <div className="flex flex-wrap items-center justify-between gap-2 bg-[#173e70] px-2 py-1.5 text-white"><h3 className="text-xs font-bold">{deploymentOnly?'PRODUCTION DEPLOYMENT MONITOR':healthOnly?'SCHEDULED AVAILABILITY':'CLOUD WORKFLOW MONITOR'}</h3><button type="button" disabled={busy} className="border border-blue-300 bg-white px-2 py-1 text-xs font-bold text-blue-900 disabled:opacity-50" onClick={()=>setRefresh(n=>n+1)}>{busy?'Checking…':'↻ Refresh workflow status'}</button></div>
  <div className="overflow-x-auto"><table className="w-full min-w-[510px] text-left text-xs"><thead><tr className="bg-blue-50 text-blue-950"><th className="px-2">Workflow</th><th className="px-2">Latest status</th><th className="px-2">Updated</th><th className="px-2">Actions</th></tr></thead><tbody className="divide-y divide-blue-100">{items.map(item=>{
   const result=results.find(row=>row.file===item.file);const run=result?.run;const status=run?runStatus(run):null;
   return <tr key={item.file} className="even:bg-slate-50"><td className="px-2 font-semibold text-blue-950">{item.label}</td><td className="px-2"><span className={'font-bold '+(busy?'text-blue-700':status==='success'?'text-emerald-700':status==='failure'?'text-rose-700':'text-slate-600')}>{busy?'Checking…':status?status.replaceAll('_',' '):'Unavailable'}</span>{result?.error&&<p className="text-[10px] text-amber-800">{result.error}</p>}</td><td className="px-2 text-slate-600">{run?new Date(run.updated_at).toLocaleString('en-IN'):'—'}</td><td className="px-2"><div className="flex flex-wrap gap-2 font-semibold text-blue-800"><a target="_blank" rel="noopener noreferrer" href={'https://github.com/'+repo+(deploymentOnly?'/actions':'/actions/workflows/'+item.file)}>History ↗</a>{run&&<a target="_blank" rel="noopener noreferrer" href={'https://github.com/'+repo+'/actions/runs/'+run.id}>Run details ↗</a>}</div></td></tr>;
  })}</tbody></table></div>
  <p className="border-t border-blue-100 px-2 py-1.5 text-[10px] text-slate-600">{checked?'Last checked: '+checked+' · ':''}Public GitHub metadata, main branch. Successful runs alone do not attest full backup, restore or recovery readiness.</p>
 </section>;
}
