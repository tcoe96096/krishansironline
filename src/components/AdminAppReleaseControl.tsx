import React, {useEffect,useState} from 'react';
import {LockKeyhole, RefreshCw, Smartphone, ExternalLink, ShieldCheck} from 'lucide-react';

const repo='https://github.com/tcoe96096/krishansironline';
const api='https://api.github.com/repos/tcoe96096/krishansironline';
const branch='feature/ksol-global-mobile-design';
const releaseWorkflow=repo+'/actions/workflows/ksol-app-release-control.yml';
const checklist=[
 'Public pages, posters, announcements, study material and current affairs verified',
 'Student registration, Google login, profiles and secure sessions verified',
 'Official exam start, resume, auto-submit and result PDF verified',
 'Teacher portal, assignments and server-side permissions verified',
 'Website–App live synchronization and admin feature controls verified',
 'Approved launcher and header PNGs, permanent signing key and encrypted backup verified',
 'Real Android device: Wi-Fi update, mobile consent, signature checks and APK cleanup tested',
 'iOS native distribution or clearly labeled Safari web app verified',
];
type Run={id:number;head_sha:string;name:string;status:string;conclusion:string|null};
type Job={name:string;status:string;conclusion:string|null};
type Snapshot={sha:string;run:Run|null;jobs:Job[];logoReady:boolean;releases:number};
export function AdminAppReleaseControl({demoMode=false}:{demoMode?:boolean}){
 const [data,setData]=useState<Snapshot|null>(null);
 const [error,setError]=useState('');
 const [refresh,setRefresh]=useState(0);
 const [busy,setBusy]=useState(false);
 const [checked,setChecked]=useState<boolean[]>(()=>checklist.map(()=>false));
 useEffect(()=>{
  if(demoMode)return;
  let disposed=false;
  const controller=new AbortController();
  setBusy(true);setError('');setData(null);setChecked(checklist.map(()=>false));
  const timer=window.setTimeout(()=>controller.abort(),15000);
  const get=async(path:string)=>{const r=await fetch(api+path,{signal:controller.signal,credentials:'omit',cache:'no-store',headers:{Accept:'application/vnd.github+json'}});if(!r.ok)throw Error('GitHub HTTP '+r.status);return r.json();};
  void Promise.all([get('/branches/'+branch),get('/actions/runs?branch='+branch+'&per_page=20'),get('/contents/android/branding?ref='+branch),get('/releases?per_page=30')]).then(async ([head,history,branding,releases])=>{
   if(controller.signal.aborted)return;
   const sha=head?.commit?.sha;
   if(typeof sha!=='string'||!Array.isArray(history?.workflow_runs)||!Array.isArray(branding)||!Array.isArray(releases))throw Error('Invalid status response');
   const run=history.workflow_runs.find((r:Run)=>r.name==='KSOL mobile debug builds'&&r.head_sha===sha)||null;
   const jobs=run? (await get('/actions/runs/'+run.id+'/jobs?per_page=100'))?.jobs:[];
   if(!Array.isArray(jobs))throw Error('Invalid job status response');
   if(disposed||controller.signal.aborted)return;
   setData({sha,run,jobs,logoReady:['launcher.png','badge.png'].every(name=>branding.some((f:{name:string;size:number})=>f.name===name&&f.size>0)),releases:releases.filter((r:any)=>r?.draft===false&&/^android-v[1-9][0-9]*$/.test(r.tag_name)&&Array.isArray(r.assets)&&r.assets.some((a:any)=>a?.name==='KSOL.apk'&&a?.state==='uploaded')).length});
  }).catch(()=>{if(!disposed){setData(null);setError('Live status unavailable or timed out. Release readiness cannot be verified.');}}).finally(()=>{window.clearTimeout(timer);if(!disposed){if(controller.signal.aborted){setData(null);setError('Live status timed out. Refresh to retry.');}setBusy(false);}});
  return()=>{disposed=true;window.clearTimeout(timer);controller.abort();};
 },[demoMode,refresh]);
 const jobFor=(name:string)=>data?.jobs.find(j=>j.name===name);
 const jobPassed=(name:string)=>jobFor(name)?.status==='completed'&&jobFor(name)?.conclusion==='success';
 const jobStatus=(name:string)=>busy?'Checking…':jobFor(name)?.conclusion||jobFor(name)?.status||(data?.run?.status==='queued'?'Queued':data?.run?.status==='in_progress'?'Awaiting job':'Not verified');
 const candidateStatus=busy?'Checking…':error?'Unavailable':data?.run?.conclusion||data?.run?.status||(data?'No build for this commit':'Not verified');
 const buildOK=data?.run?.conclusion==='success'&&data.run.status==='completed'&&jobPassed('android')&&jobPassed('ios');
 const ready=Boolean(!demoMode&&!busy&&!error&&data?.logoReady&&buildOK&&checked.every(Boolean));
 const link='inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-purple-50';
 return <section className="space-y-4" aria-label="Mobile app release control">
  <header className="rounded-xl border border-purple-200 bg-white p-4 sm:p-5">
   <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><Smartphone className="h-7 w-7 text-[#4c117e]"/><div><h2 className="text-lg font-extrabold text-slate-900">KSOL App Release Control</h2><p className="text-xs text-slate-600">Android · iOS · website store</p></div></div><span className="inline-flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900"><LockKeyhole className="h-4 w-4"/>Owner approval required</span></div>
   <p className="mt-3 text-sm text-slate-600">Public APK publication is manual-only. The GitHub workflow refuses publication unless the owner explicitly approves the exact tested commit. This screen does not change release secrets or bypass GitHub permissions.</p>
  </header>
  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[['Android build',jobStatus('android')],['iOS simulator build',jobStatus('ios')],['Approved logo files',data?.logoReady?'Files present — hashes checked at release':'Missing / not verified'],['Published APK versions',data?String(data.releases):'Not verified']].map(([label,value])=><div key={label} className="rounded-xl border bg-white p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-base font-bold text-slate-900">{value}</p></div>)}</div>
  {data&&<div className="rounded-xl border border-slate-200 bg-white p-3 text-sm"><div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold text-slate-900">Exact mobile candidate: <a className="text-[#4c117e] underline" href={repo+'/commit/'+data.sha} target="_blank" rel="noopener noreferrer">{data.sha.slice(0,12)}</a></span><span className="font-semibold text-slate-700">Build: {candidateStatus}</span></div><p className="mt-1 text-xs text-slate-600">Previous successful builds do not approve this candidate. iOS simulator success is not an installable signed iPhone release.</p></div>}
  {error&&<p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{error}</p>}
  <div className="flex flex-wrap items-center gap-2"><button type="button" disabled={demoMode||busy} onClick={()=>setRefresh(n=>n+1)} className={link}><RefreshCw className="h-4 w-4"/>Refresh status</button>{data?.run&&<a className={link} href={repo+'/actions/runs/'+data.run.id} target="_blank" rel="noopener noreferrer">Build logs <ExternalLink className="h-4 w-4"/></a>}<a className={link} href={repo+'/actions?query=branch%3A'+branch} target="_blank" rel="noopener noreferrer">All mobile builds <ExternalLink className="h-4 w-4"/></a><a className={link} href={repo+'/releases'} target="_blank" rel="noopener noreferrer">Release history <ExternalLink className="h-4 w-4"/></a></div>
  <section className="rounded-xl border bg-white p-4 sm:p-5"><h3 className="flex items-center gap-2 font-extrabold text-slate-900"><ShieldCheck className="h-5 w-5 text-[#4c117e]"/>Release readiness</h3><p className="mt-1 text-xs text-slate-500">Owner review only. Both exact-commit Android and iOS simulator jobs must succeed; simulator success does not verify a real iPhone. Check each item after actual testing. These temporary checkboxes reset on refresh and are not server approval.</p><div className="mt-3 divide-y">{checklist.map((item,i)=><label key={item} className="flex items-start gap-3 py-3 text-sm"><input type="checkbox" disabled={demoMode||!data} className="mt-1 h-4 w-4 accent-[#4c117e]" checked={checked[i]} onChange={e=>setChecked(old=>old.map((value,index)=>index===i?e.target.checked:value))}/><span>{item}</span></label>)}</div><p className="mt-2 text-xs text-slate-600">{checked.filter(Boolean).length} / {checklist.length} owner-reviewed · {buildOK?'Current candidate build passed':'Current candidate build not verified'}</p></section>
  <section className="rounded-xl border bg-white p-4 sm:p-5"><h3 className="font-extrabold text-slate-900">Final release approval</h3><p className="mt-2 text-sm text-slate-600">Set the repository variable KSOL_ANDROID_RELEASE_GATE to GO and KSOL_ANDROID_RELEASE_APPROVED_SHA to the exact tested candidate only when every item is complete. Keep HOLD (or unset) during development. The workflow also requires permanent signing configuration and the typed confirmation RELEASE KSOL.</p>{data&&<code className="mt-3 block break-all rounded-lg bg-slate-100 p-2 text-xs">{data.sha}</code>}<div className="mt-4 flex flex-wrap gap-2"><a className={link} href={repo+'/settings/variables/actions'} target="_blank" rel="noopener noreferrer">Owner release settings <ExternalLink className="h-4 w-4"/></a><button type="button" disabled={!ready} onClick={()=>window.open(releaseWorkflow,'_blank','noopener,noreferrer')} className="rounded-lg bg-[#4c117e] px-4 py-2 text-sm font-bold text-white disabled:opacity-40">Release App · owner confirmation</button></div><p className="mt-3 text-xs text-slate-500">The release button opens GitHub’s authenticated Run workflow screen, where the repository owner confirms the exact SHA and version. No APK is published by merely checking boxes.</p></section>
 </section>;
}
