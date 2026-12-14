import React,{useEffect,useState} from 'react';

const repo='tcoe96096/krishansironline';
const workflows=[
 {label:'Production database backup',file:'ksol-production-cloud-encrypted-backup.yml'},
 {label:'Production storage backup',file:'ksol-production-storage-backup.yml'},
 {label:'Hosted application database recovery',file:'ksol-hosted-application-database-restore.yml'},
 {label:'Hosted storage byte recovery',file:'ksol-hosted-storage-restore.yml'},
 {label:'Hosted storage MIME recovery',file:'ksol-hosted-storage-mime-restore.yml'},
 {label:'Hosted storage custom metadata recovery',file:'ksol-hosted-storage-custom-restore.yml'},
 {label:'Public website availability',file:'ksol-public-website-health.yml'},
] as const;
type Run={id:number;status:string;conclusion:string|null;created_at:string;updated_at:string;event?:string};
type Job={id:number;name:string;status:string;conclusion:string|null;steps?:{number:number;name:string;status:string;conclusion:string|null}[]};
type Result={file:string;run?:Run;error?:string};
const runStatus=(run:Run)=>run.status==='completed'?(run.conclusion||'unknown'):run.status;
export function AdminCloudWorkflowStatus({healthOnly=false,deploymentOnly=false}:{healthOnly?:boolean;deploymentOnly?:boolean}){
 const [results,setResults]=useState<Result[]>([]);
 const [busy,setBusy]=useState(false);
 const [refresh,setRefresh]=useState(0);
 const [checked,setChecked]=useState('');
 const [selectedFile,setSelectedFile]=useState('');
 const [history,setHistory]=useState<Run[]>([]);
 const [historyState,setHistoryState]=useState<'idle'|'loading'|'ready'|'error'>('idle');
 const [filter,setFilter]=useState('all');
 const [selectedRun,setSelectedRun]=useState<number|null>(null);
 const [jobs,setJobs]=useState<Job[]>([]);
 const [jobState,setJobState]=useState<'idle'|'loading'|'ready'|'error'>('idle');
 const [detailRefresh,setDetailRefresh]=useState(0);
 const [scope,setScope]=useState<'all'|'backup'|'recovery'>('all');
 const allItems=deploymentOnly?[{label:'Production website deployment',file:'408256066'}]:workflows.filter(x=>healthOnly?x.file==='ksol-public-website-health.yml':x.file!=='ksol-public-website-health.yml');
 const items=allItems.filter(x=>healthOnly||deploymentOnly||scope==='all'||(scope==='backup'?x.file.includes('backup'):x.file.includes('restore')));
 const parseRun=(x:any):Run|null=>Number.isSafeInteger(x?.id)&&typeof x.status==='string'&&typeof x.created_at==='string'&&typeof x.updated_at==='string'?{id:x.id,status:x.status,conclusion:typeof x.conclusion==='string'?x.conclusion:null,created_at:x.created_at,updated_at:x.updated_at,event:typeof x.event==='string'?x.event:undefined}:null;
 useEffect(()=>{
  setSelectedFile('');setSelectedRun(null);setHistory([]);setJobs([]);setHistoryState('idle');setJobState('idle');
 },[healthOnly,deploymentOnly,scope]);
 useEffect(()=>{
  if(!selectedFile)return;
  const c=new AbortController();let active=true;const timer=window.setTimeout(()=>c.abort(),12000);
  setHistoryState('loading');setHistory([]);setSelectedRun(null);
  void fetch('https://api.github.com/repos/'+repo+'/actions/workflows/'+selectedFile+'/runs?branch=main&per_page=20',{headers:{Accept:'application/vnd.github+json'},credentials:'omit',signal:c.signal}).then(async response=>{if(!response.ok)throw Error('GitHub HTTP '+response.status);const data=await response.json();if(!Array.isArray(data.workflow_runs))throw Error('Invalid history');const list=data.workflow_runs.map(parseRun).filter((x:Run|null):x is Run=>x!==null);if(active){setHistory(list);setHistoryState('ready');}}).catch(()=>{if(active)setHistoryState('error')}).finally(()=>window.clearTimeout(timer));
  return()=>{active=false;window.clearTimeout(timer);c.abort()};
 },[selectedFile,detailRefresh]);
 useEffect(()=>{
  setJobs([]);if(!selectedRun){setJobState('idle');return;}
  const c=new AbortController();let active=true;const timer=window.setTimeout(()=>c.abort(),12000);setJobState('loading');
  void fetch('https://api.github.com/repos/'+repo+'/actions/runs/'+selectedRun+'/jobs?per_page=100',{headers:{Accept:'application/vnd.github+json'},credentials:'omit',signal:c.signal}).then(async response=>{if(!response.ok)throw Error('GitHub HTTP '+response.status);const data=await response.json();if(!Array.isArray(data.jobs))throw Error('Invalid jobs');if(active){setJobs(data.jobs.filter((j:any)=>Number.isSafeInteger(j?.id)&&typeof j.name==='string').map((j:any)=>({id:j.id,name:j.name,status:String(j.status||'unknown'),conclusion:typeof j.conclusion==='string'?j.conclusion:null,steps:Array.isArray(j.steps)?j.steps.map((st:any,i:number)=>({number:i+1,name:String(st.name||'Step'),status:String(st.status||'unknown'),conclusion:typeof st.conclusion==='string'?st.conclusion:null})):[]})));setJobState('ready');}}).catch(()=>{if(active)setJobState('error')}).finally(()=>window.clearTimeout(timer));
  return()=>{active=false;window.clearTimeout(timer);c.abort()};
 },[selectedRun]);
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
 },[healthOnly,deploymentOnly,scope,refresh]);
 return <section className="min-w-0 border border-blue-200 bg-white">
  <div className="flex flex-wrap items-center justify-between gap-2 bg-[#173e70] px-2 py-1.5 text-white"><h3 className="text-xs font-bold">{deploymentOnly?'PRODUCTION DEPLOYMENT MONITOR':healthOnly?'SCHEDULED AVAILABILITY':'CLOUD WORKFLOW MONITOR'}</h3><button type="button" disabled={busy} className="border border-blue-300 bg-white px-2 py-1 text-xs font-bold text-blue-900 disabled:opacity-50" onClick={()=>setRefresh(n=>n+1)}>{busy?'Checking…':'↻ Refresh workflow status'}</button></div>
  {!healthOnly&&!deploymentOnly&&<nav className="flex flex-wrap border-b border-blue-200 bg-blue-50" aria-label="Cloud workflow categories">{(["all","backup","recovery"] as const).map(v=><button key={v} type="button" aria-pressed={scope===v} onClick={()=>setScope(v)} className={"px-3 py-2 text-xs font-bold "+(scope===v?"bg-[#195ca5] text-white":"text-blue-900")}>{v==="all"?"All workflows":v==="backup"?"Backup history":"Cloud recovery"}</button>)}</nav>}
  {!healthOnly&&!deploymentOnly&&scope!=='backup'&&<p className="border-b border-blue-100 bg-blue-50/50 p-2 text-xs text-slate-700">Storage byte, MIME and custom metadata recovery are separate manual stages. Each row reports its own latest workflow outcome. A successful stage does not clear an earlier failure or verify full recovery, original ownership or restored-account access. Do not repeat a restore solely to change a status indicator.</p>}
  <div className="overflow-x-auto"><table className="w-full min-w-[510px] text-left text-xs"><thead><tr className="bg-blue-50 text-blue-950"><th className="px-2">Workflow</th><th className="px-2">Latest status</th><th className="px-2">Updated (IST)</th><th className="px-2">Actions</th></tr></thead><tbody className="divide-y divide-blue-100">{items.map(item=>{
   const result=results.find(row=>row.file===item.file);const run=result?.run;const status=run?runStatus(run):null;
   return <tr key={item.file} className="even:bg-slate-50"><td className="px-2 font-semibold text-blue-950">{item.label}</td><td className="px-2"><span className={'font-bold '+(busy?'text-blue-700':status==='success'?'text-emerald-700':status==='failure'?'text-rose-700':'text-slate-600')}>{busy?'Checking…':status?status.replaceAll('_',' '):'Unavailable'}</span>{result?.error&&<p className="text-[10px] text-amber-800">{result.error}</p>}</td><td className="px-2 text-slate-600">{run?new Date(run.updated_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}):'—'}</td><td className="px-2"><div className="flex flex-wrap gap-2 font-semibold text-blue-800"><button type="button" onClick={()=>{setFilter('all');if(selectedFile===item.file)setDetailRefresh(n=>n+1);else setSelectedFile(item.file);}} className="font-bold text-blue-800 hover:underline">Inspect history ›</button><a target="_blank" rel="noopener noreferrer" href={'https://github.com/'+repo+(deploymentOnly?'/actions':'/actions/workflows/'+item.file)}>GitHub fallback ↗</a>{run&&<a target="_blank" rel="noopener noreferrer" href={'https://github.com/'+repo+'/actions/runs/'+run.id}>Latest run #{run.id} ↗</a>}</div></td></tr>;
  })}</tbody></table></div>
  {selectedFile&&<section className="border-t border-blue-200"><header className="flex flex-wrap items-center justify-between gap-2 bg-[#173e70] px-2 py-2 text-xs font-bold text-white"><span>{allItems.find(x=>x.file===selectedFile)?.label} · RUN HISTORY</span><div className="flex gap-2"><button type="button" disabled={historyState==='loading'} onClick={()=>setDetailRefresh(n=>n+1)}>Refresh</button><button type="button" onClick={()=>{setSelectedFile('');setSelectedRun(null);setHistory([])}}>Close ×</button></div></header><div className="flex flex-wrap gap-1 bg-blue-50 p-2">{['all','success','failure','running','skipped','cancelled'].map(x=><button key={x} type="button" aria-pressed={filter===x} onClick={()=>setFilter(x)} className={'border border-blue-200 px-2 py-1 text-xs '+(filter===x?'bg-[#195ca5] font-bold text-white':'bg-white text-blue-900')}>{x}</button>)}</div>{historyState==='loading'?<p className="p-2 text-xs">Loading history…</p>:historyState==='error'?<p role="alert" className="p-2 text-xs text-rose-700">History unavailable. GitHub API access or rate limit may be the cause. Retry or use fallback.</p>:<div className="max-h-[40vh] overflow-auto"><table className="w-full min-w-[480px] text-left text-xs"><thead><tr className="bg-blue-100"><th className="p-1">Run</th><th>Event</th><th>Updated (IST)</th><th>Outcome</th><th>Action</th></tr></thead><tbody className="divide-y divide-blue-100">{history.filter(x=>filter==='all'||(filter==='running'?x.status!=='completed':runStatus(x)===filter)).map(x=><tr key={x.id} className={selectedRun===x.id?'bg-blue-100':'even:bg-blue-50/50'}><td className="p-1">#{x.id}</td><td>{x.event||'—'}</td><td>{new Date(x.updated_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})}</td><td>{runStatus(x)}</td><td><button type="button" className="font-bold text-blue-800" onClick={()=>setSelectedRun(x.id)}>Inspect jobs ›</button></td></tr>)}</tbody></table><p className="p-1 text-[10px] text-slate-600">{history.length} recent runs loaded; filters apply to this window.</p></div>}
  {selectedRun&&<div className="border-t border-blue-200 bg-[#102d54] p-2 text-xs text-blue-100"><div className="flex justify-between"><strong>Run #{selectedRun} · Job diagnostics</strong><button type="button" onClick={()=>setSelectedRun(null)}>Close ×</button></div>{jobState==='loading'?<p>Loading job metadata…</p>:jobState==='error'?<p className="text-amber-200">Job diagnostics unavailable.</p>:jobs.length?jobs.map(j=><details key={j.id} className="border-b border-blue-800 py-1.5" open={j.conclusion==='failure'}><summary className="cursor-pointer font-bold">{j.name} · {j.conclusion||j.status}</summary>{j.steps?.map(st=><p key={st.number} className={'pl-2 '+(st.conclusion==='failure'?'text-red-300':'')}>{st.number}. {st.name} · {st.conclusion||st.status}</p>)}</details>):<p>No jobs returned (queued or unavailable).</p>}<a className="underline" href={'https://github.com/'+repo+'/actions/runs/'+selectedRun} target="_blank" rel="noopener noreferrer">Full authorized GitHub logs ↗</a><p className="text-[10px]">Read-only job and step metadata. Raw logs and backup credentials are not exposed.</p></div>}</section>}
  <p className="border-t border-blue-100 px-2 py-1.5 text-[10px] text-slate-600">{checked?'Last checked: '+checked+' · ':''}Public GitHub metadata, main branch. Successful runs alone do not attest full backup, restore or recovery readiness.</p>
 </section>;
}
