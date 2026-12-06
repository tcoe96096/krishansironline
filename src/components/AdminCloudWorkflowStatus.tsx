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
export function AdminCloudWorkflowStatus({healthOnly=false}:{healthOnly?:boolean}){
 const [results,setResults]=useState<Result[]>([]);
 const [busy,setBusy]=useState(false);
 const [refresh,setRefresh]=useState(0);
 const [checked,setChecked]=useState('');
 const items=workflows.filter(x=>healthOnly?x.file==='ksol-public-website-health.yml':x.file!=='ksol-public-website-health.yml');
 useEffect(()=>{
  const controller=new AbortController();
  let active=true;
  setBusy(true);
  const timer=window.setTimeout(()=>controller.abort(),12000);
  void Promise.all(workflows.filter(x=>healthOnly?x.file==='ksol-public-website-health.yml':x.file!=='ksol-public-website-health.yml').map(async({file}):Promise<Result>=>{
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
 },[healthOnly,refresh]);
 return <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
  <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold text-slate-900">{healthOnly?'Latest scheduled availability run':'Latest cloud workflow runs'}</h3><button type="button" disabled={busy} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-sky-900 disabled:opacity-50" onClick={()=>setRefresh(n=>n+1)}>{busy?'Checking…':'Refresh workflow status'}</button></div>
  <p className="my-2 text-xs text-slate-600">Public GitHub metadata only, no access token, archives or credentials. Latest run on main; success alone is not proof of complete backup, restore or recovery readiness.</p>
  <div className="grid gap-3 sm:grid-cols-2">{items.map(item=>{
   const result=results.find(row=>row.file===item.file);
   const run=result?.run;
   const status=run?runStatus(run):null;
   return <article key={item.file} className="rounded-xl border border-slate-200 p-3">
    <h4 className="text-sm font-bold">{item.label}</h4>
    <p className={'mt-1 text-sm font-semibold '+(status==='success'?'text-emerald-700':status==='failure'?'text-rose-700':'text-slate-600')}>{busy?'Refreshing…':status?status.replaceAll('_',' '):'Unavailable'}</p>
    {run&&<p className="mt-1 text-xs text-slate-500">Run updated: {new Date(run.updated_at).toLocaleString()}</p>}
    {result?.error&&<p className="mt-1 text-xs text-amber-800">{result.error}</p>}
    <div className="mt-2 flex flex-wrap gap-3 text-xs font-semibold text-sky-900">
     <a target="_blank" rel="noopener noreferrer" href={'https://github.com/'+repo+'/actions/workflows/'+item.file}>Workflow history ↗</a>
     {run&&<a target="_blank" rel="noopener noreferrer" href={'https://github.com/'+repo+'/actions/runs/'+run.id}>Run details ↗</a>}
    </div>
   </article>;
  })}</div>
  {checked&&<p className="mt-3 text-xs text-slate-500">Last checked: {checked}</p>}
 </section>;
}
