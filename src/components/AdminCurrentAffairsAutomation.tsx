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
 const [tab,setTab]=React.useState<'overview'|'archive'|'history'|'quality'|'tools'>('overview');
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
 const linkClass='inline-flex items-center border border-blue-200 bg-white px-2 py-1.5 text-xs font-bold text-blue-900 hover:bg-blue-50';
 const runLabel=demoMode?'Demo':checkError?'Unavailable':checking?'Checking':activeRun?outcome(activeRun).replaceAll('_',' '):latestRun?outcome(latestRun).replaceAll('_',' '):'Not verified';
 const monitorColor=demoMode||checkError?'#a9b9ce':checking||activeRun?'#72c4ff':workflowState==='active'&&latestRun&&outcome(latestRun)==='success'&&fresh?'#65e3b7':latestRun&&failed(latestRun)?'#ff8585':'#f7cb75';
 const monitorLabel=demoMode?'DEMO':checkError?'UNAVAILABLE':checking?'CHECKING':activeRun?'RUNNING':workflowState&&workflowState!=='active'?'PAUSED / DISABLED':latestRun&&failed(latestRun)?'FAILED':workflowState==='active'&&latestRun&&outcome(latestRun)==='success'&&fresh?'ACTIVE':'CHECK REQUIRED';
 const maxMonth=Math.max(1,...coverage.months.map(([,count])=>count));
 const tabs=[['overview','Automation Overview'],['archive','Archive Analytics'],['history','Run History'],['quality','Content Quality'],['tools','Settings & Tools']] as const;
 const monthChart=<div className="min-w-0 overflow-x-auto border border-blue-200 bg-white"><h3 className="bg-[#173e70] px-2 py-1.5 text-xs font-bold text-white">MONTHLY ARCHIVE DISTRIBUTION · Loaded official records</h3><div className="flex min-w-[480px] items-end gap-1 px-2 pt-2">{coverage.months.map(([month,count])=><div key={month} className="flex min-w-0 flex-1 flex-col items-center"><span className="text-[10px] font-bold text-blue-900">{count}</span><div className="flex h-28 w-full items-end justify-center border-b border-blue-200"><div className="w-3/4 max-w-9 bg-gradient-to-t from-[#195ca5] to-[#72bdff]" style={{height:(count/maxMonth*100)+'%'}} title={month+': '+count}/></div><span className="py-1 text-[9px] text-slate-600">{month.slice(2)}</span></div>)}</div><p className="px-2 py-1 text-[10px] text-slate-600">{coverage.days} dates · {coverage.categories} categories · {coverage.records} source-link groups</p></div>;
 const ring=(label:string,n:number,total:number)=>{const ratio=total?Math.min(1,n/total):0;return <div key={label} className="flex flex-col items-center gap-1 px-2 py-2"><svg viewBox="0 0 100 100" className="h-24 w-24" role="img" aria-label={label+': '+n+' of '+total}><circle cx="50" cy="50" r="39" stroke="#d6e4f4" strokeWidth="9" fill="none"/><circle cx="50" cy="50" r="39" stroke="#2676bf" strokeWidth="9" fill="none" strokeDasharray={(ratio*245.04)+' 245.04'} transform="rotate(-90 50 50)"/><text x="50" y="54" textAnchor="middle" fontSize="16" fontWeight="bold" fill="#173e70">{total?(ratio*100).toFixed(1)+'%':'—'}</text></svg><strong className="text-xs text-blue-950">{label}</strong><span className="text-[10px] text-slate-600">{n} / {total}</span></div>};
 return <section className="min-w-0 space-y-2" aria-label="Current Affairs & General Awareness automation">
  <header className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-200 bg-white px-2 py-1.5"><div><h2 className="text-base font-extrabold text-blue-950">Current Affairs &amp; General Awareness</h2><p className="text-[10px] uppercase tracking-wide text-blue-700">Digital Automation Control Room · GitHub Pages · No OpenAI API</p></div>{!demoMode&&<button type="button" disabled={checking} onClick={()=>setRefresh(n=>n+1)} className={linkClass+' disabled:opacity-50'}>{checking?'Checking…':'↻ Refresh status'}</button>}</header>
  <div className="admin-metrics grid grid-cols-2 divide-x divide-white/20 lg:grid-cols-4">{metrics.map(([label,value])=><div key={label} className="min-w-0 px-3 py-2"><p className="text-[10px] font-semibold text-blue-100">{label}</p><p className="text-2xl font-bold text-white">{demoMode?'—':value.toLocaleString('en-IN')}</p></div>)}</div>
  <nav aria-label="Automation workspaces" className="flex flex-wrap border-b border-blue-200 bg-white">{tabs.map(([id,label])=><button type="button" key={id} aria-pressed={tab===id} onClick={()=>setTab(id)} className={'border-b-2 px-3 py-2 text-xs font-bold '+(tab===id?'border-blue-600 bg-blue-50 text-blue-900':'border-transparent text-slate-600 hover:bg-blue-50')}>{label}</button>)}</nav>
  {demoMode?<p className="border border-blue-200 bg-white p-2 text-xs text-slate-600">Demo mode: live reads and management links disabled.</p>:<>
  {publishError&&<p role="alert" className="border-l-2 border-amber-500 bg-amber-50 p-2 text-xs text-amber-900">{publishError}</p>}
  {checkError&&<p role="alert" className="border-l-2 border-amber-500 bg-amber-50 p-2 text-xs text-amber-900">{checkError} Previous run data may be stale. Use GitHub history to verify.</p>}
  {bundleBehind&&<div className="flex flex-wrap items-center gap-2 bg-amber-50 p-2 text-xs text-amber-900"><span>New website edition is available; reload to load the latest archive and questions.</span><button type="button" className={linkClass} onClick={()=>window.location.reload()}>Reload latest edition</button></div>}
  {tab==='overview'&&<><div className="grid min-w-0 border border-blue-200 lg:grid-cols-[270px_minmax(0,1fr)]"><div className="flex flex-col items-center bg-gradient-to-br from-[#0a2547] to-[#1d4d80] px-2 py-2 text-white"><h3 className="self-start text-[10px] font-bold tracking-widest text-blue-200">AUTOMATION MONITOR</h3><svg viewBox="0 0 200 150" className="h-40 w-full max-w-[235px]" role="img" aria-label={'Automation: '+monitorLabel}>{[46,55,65].map(r=><circle key={r} cx="100" cy="70" r={r} stroke="#487eac" strokeWidth="1" fill="none"/>)}{Array.from({length:36},(_,i)=><line key={i} x1={100+60*Math.cos(i*Math.PI/18)} y1={70+60*Math.sin(i*Math.PI/18)} x2={100+65*Math.cos(i*Math.PI/18)} y2={70+65*Math.sin(i*Math.PI/18)} stroke="#80b2df"/>)}<circle cx="100" cy="70" r="47" stroke={monitorColor} strokeWidth="5" fill="#102e51"/><text x="100" y="69" textAnchor="middle" fontSize="22" fontWeight="bold" fill={monitorColor}>{monitorLabel==='ACTIVE'?'✓':activeRun?'↻':'•'}</text><text x="100" y="86" textAnchor="middle" fontSize="9" fontWeight="bold" fill={monitorColor}>{monitorLabel}</text></svg><p className="text-xs font-bold text-blue-100">07:00 IST · Daily schedule</p><p className="text-center text-[10px] text-blue-200">Last collection: {formatAutomationTime(automationStatus.lastSuccessfulAt)}</p></div>{monthChart}</div>
  <div className="grid divide-y divide-blue-100 border border-blue-200 bg-white sm:grid-cols-2 sm:divide-x sm:divide-y-0"><div className="p-2"><h3 className="text-xs font-bold text-blue-950">Published edition (IST)</h3><p className={'text-sm font-bold '+(published&&fresh?'text-emerald-700':'text-amber-800')}>{!published?'Live edition not verified':fresh?'Today’s source date available':'Today’s source date not published'}</p><p className="text-[10px] text-slate-600">Today: {today} · Website: {latest||'No records'}</p>{published&&<p className="text-[10px] text-slate-600">Verified metadata: {published.automaticCount} automatic · {published.reviewedCount} reviewed</p>}</div><div className="p-2"><h3 className="text-xs font-bold text-blue-950">Latest GitHub run</h3><p className="text-sm font-bold text-blue-900">{runLabel}</p>{latestRun&&<p className="text-[10px] text-slate-600">{formatAutomationTime(latestRun.updated_at)} · {latestRun.event}</p>}<p className="text-[10px] text-slate-600">Workflow: {workflowState||'Not verified'} · Last attempt: {formatAutomationTime(automationStatus.lastAttemptAt)} · {automationStatus.status}</p></div></div>
  <div className="grid grid-cols-2 divide-x divide-blue-200 border border-blue-200 bg-[#e0ebf8] lg:grid-cols-4">{[['Official sources',coverage.days+' dates (loaded)'],['Content archive',coverage.records+' source groups (loaded)'],['GitHub workflow',runLabel],['Live website',!published?'Not verified':fresh?'Today available':'Earlier edition']].map(([label,val],i)=><div key={label} className="px-2 py-2"><p className="text-[10px] font-bold text-blue-700">{i+1} → {label}</p><p className="text-xs font-bold text-blue-950">{val}</p></div>)}</div></>}
  {tab==='archive'&&<>{monthChart}<dl className="grid grid-cols-2 divide-x divide-blue-200 border border-blue-200 bg-white sm:grid-cols-3">{[['Date range',coverage.oldest+' — '+coverage.latest],['Dates covered',coverage.days],['Topic categories',coverage.categories]].map(([label,value])=><div key={label} className="p-2 text-xs"><dt className="text-slate-600">{label}</dt><dd className="font-bold text-blue-950">{value}</dd></div>)}</dl></>}
  {tab==='quality'&&<div className="border border-blue-200 bg-white"><h3 className="bg-[#173e70] px-2 py-2 text-xs font-bold text-white">CONTENT QUALITY · Loaded archive</h3><div className="grid grid-cols-2 divide-x divide-blue-100">{ring('Source excerpt coverage',coverage.details,coverage.records)}{ring('Confirmed bilingual groups',coverage.bilingual,coverage.records)}</div><p className="border-t border-blue-100 p-2 text-xs text-slate-600">Source-link groups merge known language pairs only; they are not a count of distinct events. Excerpts are short official source passages, not reviewed analytical summaries. Experimental machine translation is not displayed.</p></div>}
  {tab==='history'&&<div className="border border-blue-200 bg-white"><h3 className="bg-[#173e70] px-2 py-2 text-xs font-bold text-white">RECENT AUTOMATION HISTORY ({runs.length})</h3>{runs.length?runs.map(run=><a key={run.id} href={repo+'/actions/runs/'+run.id} target="_blank" rel="noopener noreferrer" className="flex flex-wrap justify-between gap-2 border-b border-blue-100 px-2 py-2 text-xs hover:bg-blue-50"><span>{formatAutomationTime(run.created_at)} · {run.event}</span><strong className={failed(run)?'text-rose-700':outcome(run)==='success'?'text-emerald-700':'text-slate-700'}>{outcome(run).replaceAll('_',' ')} ↗</strong></a>):<p className="p-2 text-xs text-slate-600">No run data returned.</p>}{lastSuccess&&<p className="p-2 text-xs text-slate-600">Latest successful run in recent history: {formatAutomationTime(lastSuccess.updated_at)}</p>}</div>}
  {tab==='tools'&&<div className="border border-blue-200 bg-white"><h3 className="bg-[#173e70] px-2 py-2 text-xs font-bold text-white">AUTHORIZED TOOLS</h3><div className="flex flex-wrap gap-1 p-2">{[[workflow,'GitHub manual fallback'],[variables,'ON / OFF Settings'],[workflow,'Run history & errors'],['/current-affairs/','Open published section'],[repo+'/edit/main/src/data/dailyCurrentAffairs.ts','Edit educational notes'],[repo+'/edit/main/src/data/generalAwareness.ts','Edit linked GK / MCQs']].map(([url,label])=><a key={label} href={url} target="_blank" rel="noopener noreferrer" className={linkClass}>{label} ↗</a>)}</div><p className="p-2 text-xs text-slate-600">Study capsules are automatically generated from official records. GitHub-authorized editors may update protected educational source files; the collector does not overwrite them. No review or approval is required for scheduled collection.</p><p className="p-2 text-xs text-slate-600">If direct update is unavailable, run the workflow on main. Set <code>KSOL_RSS_ENABLED</code> to false to pause this collector or true to resume. GitHub authorization is required. No GitHub token is stored in the browser. Reviewed content remains visible when paused.</p></div>}
  <div className="flex flex-wrap items-center gap-1 bg-[#102d54] px-2 py-1.5"><button type="button" onClick={()=>void dispatch()} disabled={dispatching||Boolean(activeRun)||pendingRequest||Boolean(workflowState&&workflowState!=='active')} className="bg-[#327dcc] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">{dispatching?'Requesting…':activeRun?'Update running / queued':pendingRequest?'Update requested':latestRun&&failed(latestRun)?'Retry update now':'Update now'}</button>{latestRun&&<a href={repo+'/actions/runs/'+latestRun.id} target="_blank" rel="noopener noreferrer" className={linkClass}>Latest run / error logs ↗</a>}<button type="button" onClick={()=>setTab('tools')} className="px-2 py-1 text-xs font-bold text-blue-100">Settings &amp; tools</button><span className="ml-auto text-[10px] text-blue-100">{checkedAt?'Last checked: '+formatAutomationTime(checkedAt):'Not checked'} · 60s / 20s during update</span></div>
  {notice&&<p role="status" className="border-l-2 border-blue-500 bg-white p-2 text-xs font-semibold text-slate-800">{notice}</p>}
  <p className="text-[10px] text-slate-600">Live edition verification is independent of workflow results. Archive and question counts reflect the loaded bundle; latest source date differs from collection time.</p>
  </>}
 </section>;
}
