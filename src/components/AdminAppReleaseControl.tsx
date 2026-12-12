import React, {useEffect,useState} from 'react';
import {LockKeyhole, RefreshCw, Smartphone, ExternalLink, ShieldCheck, Download} from 'lucide-react';

const repo='https://github.com/tcoe96096/krishansironline';
const api='https://api.github.com/repos/tcoe96096/krishansironline';
const branch='feature/ksol-global-mobile-design';
const releaseWorkflow=repo+'/actions/workflows/ksol-app-release-control.yml';
const checklist=[
 'Public pages, posters, announcements, study material and current affairs verified',
 'Student registration, Google login, profiles and secure sessions verified through the official website; native pilot is not approved',
 'Official website exam start, resume, auto-submit and result PDF verified; app opens published tests through the website',
 'Teacher website portal, assignments and server-side permissions verified; native teacher login remains disabled',
 'Website–App live synchronization and admin feature controls verified',
 'Approved launcher and header PNGs, permanent signing key and encrypted backup verified',
 'Real Android device: Wi-Fi update, mobile consent, APK SHA-256 mismatch rejection, signature checks and APK/checksum cleanup tested',
 'Real Android device: rejected or withdrawn release cannot be installed through the updater; existing account data survives a signed update',
 'Protected browser services tested; native authentication, exam, result and inbox pilots and FCM/APNs push delivery remain off',
 'iOS native distribution or clearly labeled Safari web app verified',
];
type Run={id:number;head_sha:string;name:string;status:string;conclusion:string|null;run_attempt?:number};
type Job={name:string;status:string;conclusion:string|null;steps?:{name:string;status:string;conclusion:string|null}[]};
type Artifact={id:number;name:string;expired:boolean;expires_at:string;size_in_bytes:number};
type Snapshot={verifiedAt:number;sha:string;run:Run|null;jobs:Job[];logoReady:boolean;releases:number;artifacts:Artifact[];artifactStatus:'available'|'unavailable'|'not-built'};
export function AdminAppReleaseControl({demoMode=false}:{demoMode?:boolean}){
 const [data,setData]=useState<Snapshot|null>(null);
 const [error,setError]=useState('');
 const [refresh,setRefresh]=useState(0);
 const [busy,setBusy]=useState(false);
 const [checked,setChecked]=useState<boolean[]>(()=>checklist.map(()=>false));
 const [now,setNow]=useState(()=>Date.now());
 const [opening,setOpening]=useState(false);
 useEffect(()=>{if(demoMode)return;const timer=window.setInterval(()=>setNow(Date.now()),1000);return()=>window.clearInterval(timer);},[demoMode]);
 useEffect(()=>{
  if(demoMode)return;
  let disposed=false;
  const controller=new AbortController();
  setBusy(true);setError('');setData(null);setChecked(checklist.map(()=>false));
  const timer=window.setTimeout(()=>controller.abort(),15000);
  const get=async(path:string)=>{const r=await fetch(api+path,{signal:controller.signal,credentials:'omit',cache:'no-store',headers:{Accept:'application/vnd.github+json'}});if(!r.ok)throw Error('GitHub HTTP '+r.status);return r.json();};
  void Promise.all([get('/branches/'+branch),get('/actions/runs?branch='+branch+'&per_page=20'),get('/releases?per_page=30')]).then(async ([head,history,releases])=>{
   if(controller.signal.aborted)return;
   const sha=head?.commit?.sha;
   if(typeof sha!=='string'||!/^[a-f0-9]{40}$/.test(sha)||!Array.isArray(history?.workflow_runs)||!Array.isArray(releases))throw Error('Invalid status response');
   const run=history.workflow_runs.find((r:Run)=>r.name==='KSOL mobile debug builds'&&r.head_sha===sha)||null;
   const [branding,jobResponse,artifactResponse]=await Promise.all([
    get('/contents/android/branding?ref='+sha),
    run?get('/actions/runs/'+run.id+'/jobs?per_page=100'):Promise.resolve({jobs:[]}),
    run?.status==='completed'&&run.conclusion==='success'?get('/actions/runs/'+run.id+'/artifacts?per_page=100').catch(()=>null):Promise.resolve(null)
   ]);
   const jobs=jobResponse?.jobs;
   if(!Array.isArray(jobs)||!Array.isArray(branding))throw Error('Invalid build or branding status response');
   const artifacts:Artifact[]=Array.isArray(artifactResponse?.artifacts)?artifactResponse.artifacts.filter((a:Artifact)=>Number.isSafeInteger(a.id)&&a.id>0&&['ksol-debug-apk','ksol-ios-simulator'].includes(a.name)&&a.expired===false&&Date.parse(a.expires_at)>Date.now()&&a.size_in_bytes>0):[];
   const artifactStatus:Snapshot['artifactStatus']=run?.status==='completed'&&run.conclusion==='success'?(Array.isArray(artifactResponse?.artifacts)?'available':'unavailable'):'not-built';
   if(disposed||controller.signal.aborted)return;
   setData({verifiedAt:Date.now(),sha,run,jobs,artifacts,artifactStatus,logoReady:['launcher.png','badge.png'].every(name=>branding.some((f:{name:string;size:number})=>f.name===name&&f.size>0)),releases:releases.filter((r:any)=>r?.draft===false&&/^android-v[1-9][0-9]*$/.test(r.tag_name)&&Array.isArray(r.assets)&&Number(r.tag_name.slice(9))>=3&&['KSOL.apk','KSOL.apk.sha256'].every(name=>r.assets.filter((a:any)=>a?.name===name&&a?.state==='uploaded'&&Number(a.size)>0&&a?.browser_download_url===repo+'/releases/download/'+r.tag_name+'/'+name).length===1)).length});
  }).catch(()=>{if(!disposed){setData(null);setError('Live status unavailable or timed out. Release readiness cannot be verified.');}}).finally(()=>{window.clearTimeout(timer);if(!disposed){if(controller.signal.aborted){setData(null);setError('Live status timed out. Refresh to retry.');}setBusy(false);}});
  return()=>{disposed=true;window.clearTimeout(timer);controller.abort();};
 },[demoMode,refresh]);
 const jobFor=(name:string)=>data?.jobs.find(j=>j.name===name);
 const jobPassed=(name:string)=>jobFor(name)?.status==='completed'&&jobFor(name)?.conclusion==='success';
 const jobStatus=(name:string)=>busy?'Checking…':jobFor(name)?.conclusion||jobFor(name)?.status||(data?.run?.status==='queued'?'Queued':data?.run?.status==='in_progress'?'Awaiting job':'Not verified');
 const candidateStatus=busy?'Checking…':error?'Unavailable':data?.run?.conclusion||data?.run?.status||(data?'No build for this commit':'Not verified');
 const buildOK=data?.run?.conclusion==='success'&&data.run.status==='completed'&&jobPassed('android')&&jobPassed('ios');
 const packagedLogoVerified=jobPassed('android')&&jobFor('android')?.steps?.some(step=>step.name==='Verify packaged logo assets and APK identity'&&step.status==='completed'&&step.conclusion==='success')===true;
 const exactAttempt=data?.run?.run_attempt;
 const debugVersion=packagedLogoVerified&&data&&typeof exactAttempt==='number'&&Number.isSafeInteger(exactAttempt)&&exactAttempt>0?'0.2.0-debug-'+data.sha.slice(0,12)+'-'+exactAttempt:null;
 const debugBuildId=debugVersion&&data?.run?'debug-'+data.run.id+'-'+exactAttempt:null;
 const fresh=Boolean(data&&now-data.verifiedAt<5*60*1000);
 const ready=Boolean(!demoMode&&!busy&&!opening&&!error&&fresh&&data?.logoReady&&buildOK&&checked.every(Boolean));
 async function openRelease(){
  if(!ready||!data)return;
  setOpening(true);
  const expected=data.sha;
  const controller=new AbortController();
  const timer=window.setTimeout(()=>controller.abort(),10000);
  try{
   const result=await fetch(api+'/branches/'+branch,{signal:controller.signal,credentials:'omit',cache:'no-store',headers:{Accept:'application/vnd.github+json'}});
   if(!result.ok)throw Error('Candidate unavailable');
   const head=await result.json();
   if(head?.commit?.sha!==expected||Date.now()-data.verifiedAt>=5*60*1000)throw Error('Candidate changed or expired');
   // Same-tab navigation avoids popup blockers after asynchronous verification.
   window.location.assign(releaseWorkflow);
  }catch{setData(null);setChecked(checklist.map(()=>false));setError('The candidate changed, expired or could not be reverified. Refresh and review the current build before release.');}
  finally{window.clearTimeout(timer);setOpening(false);}
 }
 const [workspace,setWorkspace]=useState<'builds'|'readiness'|'approval'>(()=>{const v=new URLSearchParams(window.location.search).get('sub');return ["builds","readiness","approval"].includes(v||'')?v as 'builds'|'readiness'|'approval':'builds';});
 const link='inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700 hover:bg-blue-50';
 return <section className="min-w-0 space-y-2" aria-label="Mobile app release control">
  <header className="border border-blue-200 bg-white p-4 sm:p-5">
   <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><Smartphone className="h-7 w-7 text-[#195ca5]"/><div><h2 className="text-lg font-extrabold text-slate-900">KSOL App Release Control</h2><p className="text-xs text-slate-600">Android · iOS · website store</p></div></div><span className="inline-flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900"><LockKeyhole className="h-4 w-4"/>Owner approval required</span></div>
   <p className="mt-3 text-sm text-slate-600">Public APK publication is manual-only. The GitHub workflow refuses publication unless the owner explicitly approves the exact tested commit. This screen does not change release secrets or bypass GitHub permissions.</p>
  </header>
  <div className="admin-metrics grid grid-cols-2 divide-x divide-white/20 lg:grid-cols-4">{[['Android build',jobStatus('android')],['iOS simulator build',jobStatus('ios')],['Approved logo files',packagedLogoVerified?'Both APK logos verified':data?.logoReady?'Source files present — APK not verified':'Missing / not verified'],['Published APK versions',data?String(data.releases):'Not verified']].map(([label,value])=><div key={label} className="px-2 py-2"><p className="text-[10px] text-blue-100">{label}</p><p className="text-sm font-bold text-white">{value}</p></div>)}</div>
  {data&&<div className="border border-slate-200 bg-white p-3 text-sm"><div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold text-slate-900">Exact mobile candidate: <a className="text-[#195ca5] underline" href={repo+'/commit/'+data.sha} target="_blank" rel="noopener noreferrer">{data.sha.slice(0,12)}</a></span><span className="font-semibold text-slate-700">Build: {candidateStatus}</span></div><p className="mt-1 text-xs text-slate-600">Previous successful builds do not approve this candidate. iOS simulator success is not an installable signed iPhone release.</p></div>}
  {data&&!fresh&&<p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Release status is older than five minutes. Refresh and review the checklist before proceeding.</p>}
  {error&&<p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{error}</p>}
  <div className="flex flex-wrap items-center gap-2"><button type="button" disabled={demoMode||busy} onClick={()=>setRefresh(n=>n+1)} className={link}><RefreshCw className="h-4 w-4"/>Refresh status</button>{data?.run&&<a className={link} href={repo+'/actions/runs/'+data.run.id} target="_blank" rel="noopener noreferrer">Build logs <ExternalLink className="h-4 w-4"/></a>}<a className={link} href={repo+'/actions?query=branch%3A'+branch} target="_blank" rel="noopener noreferrer">All mobile builds <ExternalLink className="h-4 w-4"/></a><a className={link} href={repo+'/releases'} target="_blank" rel="noopener noreferrer">Release history <ExternalLink className="h-4 w-4"/></a></div>
  <nav aria-label="App release workspaces" className="flex flex-wrap border-b border-blue-200 bg-white">{([["builds","Builds & Downloads"],["readiness","Release Readiness"],["approval","Signing & Owner Approval"]] as const).map(([id,label])=><button key={id} type="button" aria-pressed={workspace===id} onClick={()=>setWorkspace(id)} className={"border-b-2 px-3 py-2 text-xs font-bold "+(workspace===id?"border-blue-600 bg-blue-50 text-blue-900":"border-transparent text-slate-600")}>{label}</button>)}</nav>
  <section hidden={workspace!=="builds"} className="border border-blue-200 bg-white p-2" aria-label="Owner test build downloads">
   <h3 className="flex items-center gap-2 font-extrabold text-slate-900"><Download className="h-5 w-5 text-[#195ca5]"/>Owner test builds</h3>
   <p className="mt-1 text-xs text-slate-600">Exact candidate only. These are GitHub Actions ZIP artifacts, not public signed releases. GitHub sign-in may be required. Android debug signing is not the permanent production signer; iOS simulator builds cannot be installed on a real iPhone.</p>
   {debugVersion&&debugBuildId&&data&&<div className="mt-3 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm">
    <p className="font-bold text-slate-900">Verify installed native Android app</p>
    <p className="mt-1 text-xs text-slate-700">Both original logo images were verified in this APK. Extract app-debug.apk from the exact candidate ZIP. In the native app open Settings → Installed app build and compare these values. A browser home-screen shortcut will not have this native build information.</p>
    <dl className="mt-2 space-y-1 break-all text-xs"><dt className="font-semibold">Version name</dt><dd>{debugVersion}</dd><dt className="font-semibold">Build ID</dt><dd>{debugBuildId}</dd><dt className="font-semibold">Commit</dt><dd><code>{data.sha}</code></dd></dl>
    <p className="mt-2 text-xs text-slate-700">Debug version code stays at 2 to avoid blocking future signed releases. If Android rejects the update because the installed signer or version differs, do not uninstall or clear app data. Use a separately owner-approved signed device-test APK with the matching permanent signer.</p>
   </div>}
   {buildOK&&data?.run?<div className="mt-3 grid gap-2 sm:grid-cols-2">{[['ksol-debug-apk','Android debug APK'],['ksol-ios-simulator','iOS simulator app']].map(([name,label])=>{
    const artifact=data.artifacts.find(a=>a.name===name&&Date.parse(a.expires_at)>Date.now());
    return <div key={name} className="rounded-lg border p-3"><p className="text-sm font-bold">{label}</p>{artifact?<><p className="my-1 text-xs text-slate-600">{(artifact.size_in_bytes/1000000).toFixed(1)} MB ZIP · expires {new Date(artifact.expires_at).toLocaleDateString()}</p><a className={link} href={repo+'/actions/runs/'+data.run!.id+'/artifacts/'+artifact.id} target="_blank" rel="noopener noreferrer"><Download className="h-4 w-4"/>Download test build</a></>:<p className="mt-1 text-xs text-slate-600">{data.artifactStatus==='unavailable'?'Artifact status unavailable. Open build logs.':'Artifact missing or expired. Check build logs.'}</p>}</div>;
   })}</div>:<p className="mt-3 text-sm text-slate-600">Downloads appear after both exact-candidate builds pass.</p>}
  </section>
  <section hidden={workspace!=="readiness"} className="border border-blue-200 bg-white p-2"><h3 className="flex items-center gap-2 font-extrabold text-blue-950"><ShieldCheck className="h-5 w-5 text-[#195ca5]"/>Release readiness</h3><p className="mt-1 text-xs text-slate-500">Owner review only. Both exact-commit Android and iOS simulator jobs must succeed; simulator success does not verify a real iPhone. The current release candidate uses native public learning content and official browser portals for protected services. Native student, result, notification and teacher authentication pilots are not enabled by the signed release workflow. Check each item after actual testing. These temporary checkboxes reset on refresh and are not server approval.</p><div className="mt-3 divide-y">{checklist.map((item,i)=><label key={item} className="flex items-start gap-2 py-1.5 text-xs"><input type="checkbox" disabled={demoMode||!data} className="mt-1 h-4 w-4 accent-[#195ca5]" checked={checked[i]} onChange={e=>setChecked(old=>old.map((value,index)=>index===i?e.target.checked:value))}/><span>{item}</span></label>)}</div><p className="mt-2 text-xs text-slate-600">{checked.filter(Boolean).length} / {checklist.length} owner-reviewed · {buildOK?'Current candidate build passed':'Current candidate build not verified'}</p></section>
  <section hidden={workspace!=="approval"} className="border border-blue-200 bg-white p-2"><h3 className="font-extrabold text-blue-950">Final release approval</h3><div className="mt-3 rounded-lg border border-blue-200 bg-blue-50 p-3"><p className="text-sm font-bold text-blue-950">Signed Android device test — no public release</p><p className="mt-1 text-xs text-slate-700">After both exact-candidate builds pass and signing is configured, set KSOL_ANDROID_DEVICE_TEST_APPROVED_SHA to the candidate. Open the workflow, select device_test, enter the candidate SHA and a new version code, then type TEST KSOL. The signed APK and checksum are a GitHub Actions artifact for three days, not a store release. This public repository's artifacts may be accessible to other signed-in GitHub users with repository access; do not treat them as confidential. Keep the public release gate on HOLD.</p><a className={link+' mt-2'} href={releaseWorkflow} target="_blank" rel="noopener noreferrer">Open signed device-test workflow <ExternalLink className="h-4 w-4"/></a></div><p className="mt-2 text-sm text-slate-600">Set the repository variable KSOL_ANDROID_RELEASE_GATE to GO and KSOL_ANDROID_RELEASE_APPROVED_SHA to the exact tested candidate only when every item is complete. Keep HOLD (or unset) during development. After real-device acceptance, set KSOL_ANDROID_TESTED_RUN_ID to the successful signed device-test run and KSOL_ANDROID_TESTED_APK_SHA256 to the checksum of the tested APK. Select publish with the same candidate and version code before the artifact expires. The workflow verifies and publishes the exact tested signed APK, without rebuilding it, and requires the typed confirmation RELEASE KSOL.</p>{data&&<code className="mt-3 block break-all rounded-lg bg-slate-100 p-2 text-xs">{data.sha}</code>}<div className="mt-4 flex flex-wrap gap-2"><a className={link} href={repo+'/settings/variables/actions'} target="_blank" rel="noopener noreferrer">Owner release settings <ExternalLink className="h-4 w-4"/></a><button type="button" disabled={!ready} onClick={()=>void openRelease()} className="rounded-lg bg-[#195ca5] px-4 py-2 text-sm font-bold text-white disabled:opacity-40">{opening?'Rechecking candidate…':'Release App · owner confirmation'}</button></div><p className="mt-3 text-xs text-slate-500">The release button opens GitHub’s authenticated Run workflow screen, where the repository owner confirms the exact SHA and version. The exact branch head is checked again before opening GitHub. No APK is published by merely checking boxes.</p></section>
 </section>;
}
