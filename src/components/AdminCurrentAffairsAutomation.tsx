import automationStatus from '../data/currentAffairsStatus.json';
import React from 'react';
import { requireSupabase } from '../lib/supabase';
import { AUTOMATIC_AFFAIRS } from '../data/automaticAffairsArchive';
import { AUTOMATIC_QUESTIONS } from '../data/automaticAwareness';
import { DAILY_AFFAIRS } from '../data/dailyCurrentAffairs';
import { GK_ENTRIES } from '../data/generalAwareness';
import { OBSERVANCE_GK } from '../data/observanceGK';
const formatAutomationTime=(value:string|null,locale:string='en-IN')=>value?new Intl.DateTimeFormat(locale,{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'}).format(new Date(value)):'—';
const repo='https://github.com/tcoe96096/krishansironline';
const workflow=repo+'/actions/workflows/current-affairs-rss.yml';
const variables=repo+'/settings/variables/actions';
const workflowApi='https://api.github.com/repos/tcoe96096/krishansironline/actions/workflows/current-affairs-rss.yml';
type WorkflowRun={id:number;status:string;conclusion:string|null;created_at:string;updated_at:string;event:string};
const istDate=(date:Date)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
const outcome=(run:WorkflowRun)=>run.status==='completed'?(run.conclusion||'unknown'):run.status;
const failed=(run:WorkflowRun)=>['failure','cancelled','timed_out','action_required','startup_failure'].includes(outcome(run));
export function AdminCurrentAffairsAutomation({demoMode=false}:{demoMode?:boolean}) {
 const coverage=React.useMemo(()=>{
  const unique=new Map<string,{languages:Set<string>;details:Set<string>}>();
  const dates=new Set<string>();
  const categories=new Set<string>();
  const months=new Map<string,number>();
  for(const item of AUTOMATIC_AFFAIRS){
   dates.add(item.date);
   categories.add(item.category);
   const month=item.date.slice(0,7);
   months.set(month,(months.get(month)||0)+1);
   const key=item.sourceLinks.en||item.sourceLinks.hi||item.sourceUrl;
   const entry=unique.get(key)||{languages:new Set<string>(),details:new Set<string>()};
   for(const lang of item.languages){
    entry.languages.add(lang);
    if(item.summary[lang].startsWith(lang==='en'?'Official source excerpt: ':'मूल सरकारी विज्ञप्ति का अंश: '))entry.details.add(lang);
   }
   unique.set(key,entry);
  }
  const editions=[...unique.values()];
  const sortedDates=[...dates].sort();
  return {oldest:sortedDates[0]||'',latest:sortedDates[sortedDates.length-1]||'',days:dates.size,categories:categories.size,records:unique.size,bilingual:editions.filter(x=>x.languages.size===2).length,details:editions.filter(x=>x.details.size>0).length,months:[...months].sort(([a],[b])=>a.localeCompare(b))};
 },[]);
 const bundleLatest=[coverage.latest,...DAILY_AFFAIRS.map(item=>item.date)].sort().at(-1)||'';
 const [published,setPublished]=React.useState<{latestSourceDate:string|null;automaticCount:number;reviewedCount:number}|null>(null);
 const [publishError,setPublishError]=React.useState('');
 const latest=published?.latestSourceDate??bundleLatest;
 const [runs,setRuns]=React.useState<WorkflowRun[]>([]);
 const [workflowState,setWorkflowState]=React.useState('');
 const [checking,setChecking]=React.useState(false);
 const [checkError,setCheckError]=React.useState('');
 const [checkedAt,setCheckedAt]=React.useState('');
 const [refresh,setRefresh]=React.useState(0);
 const [dispatching,setDispatching]=React.useState(false);
 const [notice,setNotice]=React.useState('');
 const [requestedAt,setRequestedAt]=React.useState(0);
 const today=istDate(new Date());
 const fresh=published?.latestSourceDate===today;
 const bundleBehind=Boolean(published&&(published.latestSourceDate!==bundleLatest||published.automaticCount!==AUTOMATIC_AFFAIRS.length||published.reviewedCount!==DAILY_AFFAIRS.length));
 const latestRun=runs[0];
 const activeRun=runs.find(run=>run.status!=='completed');
 const lastSuccess=runs.find(run=>outcome(run)==='success');
 const pendingRequest=requestedAt>0&&!runs.some(run=>Date.parse(run.created_at)>=requestedAt-5000)&&Date.now()-requestedAt<120000;
 React.useEffect(()=>{
  if(demoMode)return;
  let active=true;
  const controller=new AbortController();
  setChecking(true);setCheckError('');
  const timer=window.setTimeout(()=>controller.abort(),12000);
  const headers={Accept:'application/vnd.github+json'};
  void Promise.all([fetch(workflowApi+'/runs?branch=main&per_page=8',{headers,credentials:'omit',signal:controller.signal,cache:'no-store'}),fetch(workflowApi,{headers,credentials:'omit',signal:controller.signal,cache:'no-store'})]).then(async ([a,b])=>{
   if(!a.ok)throw new Error('GitHub status unavailable (HTTP '+a.status+').');
   const payload=await a.json();
   if(!Array.isArray(payload.workflow_runs))throw new Error('Unexpected workflow response.');
   const state=b.ok?(await b.json()).state:'';
   const valid=payload.workflow_runs.filter((run:WorkflowRun)=>Number.isSafeInteger(run.id)&&typeof run.status==='string'&&typeof run.created_at==='string');
   if(active){setRuns(valid);setWorkflowState(typeof state==='string'?state:'');setCheckedAt(new Date().toISOString());}
  }).catch((error:unknown)=>{if(active)setCheckError(error instanceof Error&&error.name!=='AbortError'?error.message:'Live GitHub status unavailable.');}).finally(()=>{window.clearTimeout(timer);if(active)setChecking(false);});
  return()=>{active=false;window.clearTimeout(timer);controller.abort();};
 },[demoMode,refresh]);
 React.useEffect(()=>{
  if(demoMode)return;
  const controller=new AbortController();
  let active=true;
  const timeout=window.setTimeout(()=>controller.abort(),10000);
  void fetch('/current-affairs-edition.json?t='+Date.now(),{cache:'no-store',credentials:'omit',signal:controller.signal}).then(async response=>{
   if(!response.ok)throw new Error('Published metadata unavailable (HTTP '+response.status+').');
   const data=await response.json();
   if(!(data.latestSourceDate===null||typeof data.latestSourceDate==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(data.latestSourceDate))||!Number.isSafeInteger(data.automaticCount)||!Number.isSafeInteger(data.reviewedCount))throw new Error('Invalid published metadata.');
   if(active){setPublished(data);setPublishError('');}
  }).catch(()=>{if(active){setPublished(null);setPublishError('Live edition verification unavailable. Showing loaded website data only.');}}).finally(()=>window.clearTimeout(timeout));
  return()=>{active=false;window.clearTimeout(timeout);controller.abort();};
 },[demoMode,refresh]);
 React.useEffect(()=>{
  if(demoMode)return;
  const timer=window.setInterval(()=>setRefresh(n=>n+1),activeRun||pendingRequest?20000:60000);
  return()=>window.clearInterval(timer);
 },[demoMode,Boolean(activeRun),pendingRequest]);
 const dispatch=async()=>{
  if(demoMode||dispatching||activeRun||pendingRequest)return;
  setDispatching(true);setNotice('');
  try{
   const client=requireSupabase();
   const {data:session,error:sessionError}=await client.auth.getSession();
   if(sessionError||!session.session?.access_token)throw new Error('Admin session expired. Sign in again.');
   const {data,error}=await client.functions.invoke('ksol-current-affairs-dispatch',{body:{action:'dispatch'},headers:{Authorization:'Bearer '+session.session.access_token}});
   if(error){let message='Unable to start workflow. Use GitHub fallback or check server configuration.';try{const result=await error.context?.json();if(typeof result?.error==='string')message=result.error;}catch{/* keep safe fallback */}throw new Error(message);}
   if(data?.dispatched===true){setRequestedAt(Date.now());setNotice('Update requested successfully. Waiting for GitHub run and Pages publication.');}
   else setNotice(typeof data?.reason==='string'?data.reason:'No new run was started.');
  }catch(error){setNotice(error instanceof Error?error.message:'Unable to start update.');}
  finally{setDispatching(false);setRefresh(n=>n+1);}
 };
 const metrics=[
  ['Independent official records',published?.automaticCount??AUTOMATIC_AFFAIRS.length],
  ['Reviewed current affairs',published?.reviewedCount??DAILY_AFFAIRS.length],
  ['Automatic practice questions',AUTOMATIC_QUESTIONS.length],
  ['Static GK questions',GK_ENTRIES.length+OBSERVANCE_GK.length],
 ];
 const linkClass='rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm font-bold text-sky-900 hover:bg-sky-100';
 return <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4" aria-label="Current Affairs & General Awareness automation">
  <header><h2 className="text-lg font-extrabold text-slate-900">Current Affairs &amp; General Awareness</h2><p className="text-xs text-slate-600 mt-1">Independent automation · GitHub Pages · No OpenAI API</p></header>
  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">{metrics.map(([label,value])=><div key={label} className="rounded-lg border border-slate-200 bg-slate-50 p-3"><p className="text-xs text-slate-600">{label}</p><p className="text-xl font-bold text-sky-900">{demoMode?'—':value}</p></div>)}</div>
  <dl className="grid grid-cols-2 gap-2 text-sm"><dt className="text-slate-600">Scheduled time</dt><dd className="font-bold">07:00 IST (daily)</dd><dt className="text-slate-600">Latest published source date</dt><dd className="font-bold">{demoMode?'—':latest||'No records'}</dd><dt className="text-slate-600">Last successful collection (IST)</dt><dd className="font-bold">{demoMode?'—':formatAutomationTime(automationStatus.lastSuccessfulAt)}</dd><dt className="text-slate-600">Latest attempt (IST)</dt><dd>{demoMode?'—':formatAutomationTime(automationStatus.lastAttemptAt)}{!demoMode&&' · '+automationStatus.status}</dd><dt className="text-slate-600">Workflow state</dt><dd>{demoMode?'—':workflowState?workflowState.replaceAll('_',' '):'Not verified'}</dd></dl>
  {!demoMode&&<div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-3">
   <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold text-slate-900">Automation control centre</h3><button type="button" disabled={checking} onClick={()=>setRefresh(n=>n+1)} className={linkClass+' disabled:opacity-50'}>{checking?'Checking…':'Refresh status'}</button></div>
   <div className="grid gap-2 sm:grid-cols-2">
    <div className={'rounded-lg border p-3 '+(fresh?'border-emerald-200 bg-emerald-50':'border-amber-200 bg-amber-50')}><p className="text-xs font-semibold">Published edition (IST)</p><p className="font-bold">{!published?'Live edition not verified':fresh?'Today’s source date available':'Today’s source date not published'}</p><p className="text-xs">Today: {today} · Website: {latest||'No records'}</p></div>
    <div className={'rounded-lg border p-3 '+(latestRun&&failed(latestRun)?'border-rose-200 bg-rose-50':'border-slate-200 bg-white')}><p className="text-xs font-semibold">Latest GitHub run</p><p className="font-bold">{checkError?'Live status unavailable':latestRun?outcome(latestRun).replaceAll('_',' '):checking?'Checking…':'No run returned'}</p>{latestRun&&<p className="text-xs">{formatAutomationTime(latestRun.updated_at)} · {latestRun.event}</p>}</div>
   </div>
   {publishError&&<p role="alert" className="text-xs text-amber-800">{publishError}</p>}
   {published&&<p className="text-xs text-slate-600">Live website verified: {published.automaticCount} automatic records · {published.reviewedCount} reviewed records.</p>}
   {bundleBehind&&<div className="flex flex-wrap items-center gap-2 text-xs text-amber-900"><span>New website edition is available; reload to load the latest archive and questions.</span><button type="button" className={linkClass} onClick={()=>window.location.reload()}>Reload latest edition</button></div>}
   {checkError&&<p role="alert" className="text-xs text-amber-800">{checkError} Previous run data may be stale. Use GitHub history to verify.</p>}
   {lastSuccess&&<p className="text-xs text-slate-600">Latest successful GitHub run in recent history: {formatAutomationTime(lastSuccess.updated_at)}</p>}
   <div className="flex flex-wrap gap-2"><button type="button" onClick={()=>void dispatch()} disabled={dispatching||Boolean(activeRun)||pendingRequest||Boolean(workflowState&&workflowState!=='active')} className="rounded-lg bg-sky-800 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{dispatching?'Requesting…':activeRun?'Update running / queued':pendingRequest?'Update requested':latestRun&&failed(latestRun)?'Retry update now':'Update now'}</button>
   {latestRun&&<a href={repo+'/actions/runs/'+latestRun.id} target="_blank" rel="noopener noreferrer" className={linkClass}>Latest run / error logs ↗</a>}</div>
   {notice&&<p role="status" className="text-sm font-semibold text-slate-800">{notice}</p>}
   {runs.length>0&&<details><summary className="cursor-pointer text-sm font-bold">Recent automation history ({runs.length})</summary><div className="mt-2 space-y-1">{runs.map(run=><a key={run.id} href={repo+'/actions/runs/'+run.id} target="_blank" rel="noopener noreferrer" className="flex flex-wrap justify-between gap-2 rounded border bg-white p-2 text-xs"><span>{formatAutomationTime(run.created_at)} · {run.event}</span><strong className={failed(run)?'text-rose-700':outcome(run)==='success'?'text-emerald-700':'text-slate-700'}>{outcome(run).replaceAll('_',' ')} ↗</strong></a>)}</div></details>}
   <p className="text-xs text-slate-600">{checkedAt?'Last checked: '+formatAutomationTime(checkedAt)+' · ':''}Automatically checks GitHub every minute (20 seconds during an update). Live website edition is verified independently of the workflow result. Archive detail counts reflect the currently loaded page.</p>
  </div>}
  {!demoMode&&<details open className="rounded-xl border border-slate-200 p-3 space-y-3">
   <summary className="font-bold text-sm cursor-pointer">Archive coverage &amp; content quality</summary>
   <dl className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
    {([['Date range',coverage.oldest+' — '+coverage.latest],['Dates covered',coverage.days],['Topic categories',coverage.categories],['Source-link groups',coverage.records],['Confirmed bilingual groups',coverage.bilingual],['Groups with source excerpts',coverage.details]] as const).map(([label,value])=><div key={label} className="bg-slate-50 rounded-lg p-2"><dt className="text-slate-600">{label}</dt><dd className="font-bold text-slate-900 mt-1">{value}</dd></div>)}
   </dl>
   <div><div className="flex justify-between text-xs mb-1"><span>Source excerpt coverage</span><span>{coverage.details}/{coverage.records}</span></div><progress aria-label="Source excerpt coverage" className="w-full h-2 accent-sky-800" value={coverage.details} max={Math.max(1,coverage.records)}/></div>
   <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">{coverage.months.map(([month,count])=><div key={month} className="border rounded p-2 text-xs flex justify-between"><span>{month}</span><strong>{count}</strong></div>)}</div>
   <p className="text-xs text-slate-600">Source-link groups merge known language pairs only; they are not a count of distinct events. Excerpts are short official source passages, not reviewed analytical summaries. Experimental machine translation is not displayed.</p>
  </details>}
  <p className="text-xs text-slate-600">Counts and automation timestamps reflect the published website bundle. The latest source date is separate from the last successful collection time.</p>
  {!demoMode&&<><div className="flex flex-wrap gap-2">
   <a href={workflow} target="_blank" rel="noopener noreferrer" className={linkClass}>GitHub manual fallback ↗</a>
   <a href={variables} target="_blank" rel="noopener noreferrer" className={linkClass}>ON / OFF Settings ↗</a>
   <a href={workflow} target="_blank" rel="noopener noreferrer" className={linkClass}>Run history &amp; errors ↗</a>
   <a href="/current-affairs/" className={linkClass}>Open published section ↗</a>
   <a href={repo+'/edit/main/src/data/dailyCurrentAffairs.ts'} target="_blank" rel="noopener noreferrer" className={linkClass}>Edit educational notes ↗</a>
   <a href={repo+'/edit/main/src/data/generalAwareness.ts'} target="_blank" rel="noopener noreferrer" className={linkClass}>Edit linked GK / MCQs ↗</a>
   <p className="w-full text-xs text-slate-600">Study capsules are generated automatically from official records, independently of these optional edits. GitHub-authorized editors may update the protected educational source files; the collector does not overwrite them. No review or approval step is required for scheduled news collection.</p>
  </div><p className="text-xs leading-relaxed text-slate-600">If direct update is unavailable, open Actions and select Run workflow on main. To pause only this collector, set repository Actions variable <code>KSOL_RSS_ENABLED</code> to <code>false</code>; set it to <code>true</code> to resume. These operations require GitHub authorization. No GitHub token is stored in the browser. Existing reviewed content remains visible when paused.</p></>}
  {demoMode&&<p className="text-xs text-slate-500">Demo mode: management links disabled.</p>}
 </section>;
}
