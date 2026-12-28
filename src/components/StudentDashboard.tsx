import {usePublicExamCatalog} from './CompetitiveExamPage';
import {activeExamTargets,examTargetLabel} from '../lib/teacherManagementValidation';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, ClipboardCheck, RefreshCw, UserRound, MapPin, Trophy, PlayCircle, Clock3, GraduationCap, Sparkles, ArrowRight, Target, Bookmark, Brain, CalendarCheck, Settings, LayoutDashboard, Bell } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {indiaDistricts} from '../data/indiaDistricts';
import {hasVerifiedGoogle} from './LegacyStudentGoogleVerification';
import { requireSupabase } from '../lib/supabase';
import { useLanguage } from '../context/LanguageContext';
import { PresentationLibrary } from './PresentationLibrary';
import { getMyTestAttempts, getPublishedTestSummaries, type TestAttempt, type PublishedTestSummary } from '../services/testService';
import { getMyLearningProgress, type StudentLearningProgress } from '../services/learningProgressService';
import { StudentNotificationCenter } from './StudentNotificationCenter';
import { StudentProLearningTools } from './StudentProLearningTools';
import {StudentCompleteTestReview} from './StudentCompleteTestReview';
import { StudentMockTestSeries } from './StudentMockTestSeries';
import { getMyBookmarks, saveBookmark } from '../services/proLearningService';

function RegistrationContactSettings({owner,school,en}:{owner:string;school:boolean;en:boolean}){
  const [status,setStatus]=useState<{masked_mobile:string;contact_kind:string}|null>(null);
  const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(false),[retry,setRetry]=useState(0);
  const [mobile,setMobile]=useState(''),[kind,setKind]=useState<'guardian'|'adult_self'|''>(school?'guardian':''),[authorized,setAuthorized]=useState(false);
  useEffect(()=>{
    let current=true;setLoading(true);setError(false);
    void (async()=>{try{
      const {data,error}=await requireSupabase().rpc('ksol_registration_contact_status',{p_student_id:owner});
      if(error||!Array.isArray(data))throw Error('Contact status unavailable');
      if(current)setStatus(data[0]||null);
    }catch{if(current)setError(true);}finally{if(current)setLoading(false);}})();
    return()=>{current=false;};
  },[owner,retry]);
  async function save(e:React.FormEvent){
    e.preventDefault();
    if(busy||loading||error||status||!authorized||!kind||!/^[6-9][0-9]{9}$/.test(mobile)||(school&&kind!=='guardian'))return;
    setBusy(true);
    try{
      const client=requireSupabase();
      const {data:userData,error:userError}=await client.auth.getUser();
      if(userError||userData.user?.id!==owner)throw Error('Account changed');
      const {error}=await client.rpc('ksol_complete_my_registration_contact',{p_mobile:'+91'+mobile,p_kind:kind,p_authorized:true});
      if(error)throw error;
      setMobile('');setAuthorized(false);setRetry(x=>x+1);
    }catch{setError(true);}finally{setBusy(false);}
  }
  return <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
    <h5 className="font-bold text-slate-900">{en?'Educational contact':'शैक्षणिक संपर्क'}</h5>
    {loading?<p role="status" className="text-xs">{en?'Checking contact…':'संपर्क की जाँच…'}</p>:error?<div><p role="alert" className="text-xs text-rose-700">{en?'Could not confirm contact.':'संपर्क की पुष्टि नहीं हुई।'}</p><button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={()=>setRetry(x=>x+1)}>{en?'Retry':'फिर प्रयास करें'}</button></div>:status?<p className="text-sm text-slate-600">{status.masked_mobile} · {status.contact_kind==='guardian'?(en?'Guardian':'अभिभावक'):(en?'Adult learner':'वयस्क विद्यार्थी')}</p>:<form onSubmit={save} className="space-y-2">
      <p className="text-xs text-slate-600">{en?'An authorized adult may add their own contact number. Do not enter a child’s number. WhatsApp consent is separate.':'अधिकृत वयस्क अपना संपर्क नंबर दर्ज करें। बच्चे का नंबर न दें। WhatsApp सहमति अलग है।'}</p>
      <label className="block text-sm">{en?'Contact owner':'संपर्क स्वामी'}<select value={kind} disabled={busy||school} onChange={e=>{setKind(e.target.value as typeof kind);setAuthorized(false);}} className="mt-1 block w-full rounded-lg border p-2"><option value="">{en?'Choose':'चुनें'}</option><option value="guardian">{en?'Parent / guardian':'अभिभावक'}</option>{!school&&<option value="adult_self">{en?'My number (18+)':'मेरा नंबर (18+)'}</option>}</select></label>
      <label className="block text-sm">{en?'Adult mobile (+91)':'वयस्क मोबाइल (+91)'}<input required type="tel" inputMode="numeric" maxLength={10} autoComplete="off" disabled={busy} value={mobile} onChange={e=>{setMobile(e.target.value.replace(/\D/g,'').slice(0,10));setAuthorized(false);}} className="mt-1 block w-full rounded-lg border p-2"/></label>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" disabled={busy} checked={authorized} onChange={e=>setAuthorized(e.target.checked)}/>{en?'I am the authorized adult owner and agree to provide this number for educational contact.':'मैं अधिकृत वयस्क नंबर स्वामी हूँ और शैक्षणिक संपर्क के लिए नंबर देने पर सहमत हूँ।'}</label>
      <button type="submit" disabled={busy||!authorized||!kind||!/^[6-9][0-9]{9}$/.test(mobile)} className="rounded-lg bg-teal-800 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">{busy?(en?'Saving…':'सेव हो रहा है…'):(en?'Save contact':'संपर्क सेव करें')}</button>
    </form>}
  </section>;
}

const studentThemes = [
  {name:'Aurora Spectrum',nav:'#172554',end:'#3730a3',accent:'#4338ca',second:'#0e7490',hot:'#c2410c',surface:'#f3f5ff',wash:'#e0e7ff'},
  {name:'Solar Flare',nav:'#701a35',end:'#9a3412',accent:'#be123c',second:'#b45309',hot:'#9a3412',surface:'#fff7f2',wash:'#ffe4e6'},
  {name:'Cyber Ocean',nav:'#083344',end:'#155e75',accent:'#0369a1',second:'#0f766e',hot:'#b45309',surface:'#eef9fa',wash:'#cffafe'},
  {name:'Cosmic Fusion',nav:'#3b0764',end:'#831843',accent:'#7e22ce',second:'#be185d',hot:'#0e7490',surface:'#faf5ff',wash:'#f3e8ff'},
  {name:'Prism Platinum',nav:'#1e3a8a',end:'#3730a3',accent:'#1d4ed8',second:'#047857',hot:'#be123c',surface:'#f3f6fb',wash:'#dbeafe'}
] as const;
type StudentDisplayMode='day'|'night'|'system';
const studentThemeKey=(ownerId:string)=>'ksol-student-theme-v2:'+ownerId;
const readStudentTheme=(ownerId:string)=>{try{const raw=localStorage.getItem(studentThemeKey(ownerId));const n=Number(raw);return raw!==null&&Number.isInteger(n)&&n>=0&&n<studentThemes.length?n:0;}catch{return 0;}};
const readStudentMode=(ownerId:string):StudentDisplayMode=>{try{const mode=localStorage.getItem(studentThemeKey(ownerId)+':mode');return mode==='day'||mode==='night'||mode==='system'?mode:'day';}catch{return 'day';}};
const nightAccents=['#a5b4fc','#fda4af','#7dd3fc','#d8b4fe','#93c5fd'];

// Personal planner stores only self-reported checklist and study minutes on this browser.
// No exam results, private profile fields or server-side activity metrics are modified.
const plannerDay=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const focusDurations=[15,25,45,60];
type FocusSession={duration:number;remaining:number;endsAt:number|null};
type PlannerState={goal:number;minutes:number;done:string[];focus:FocusSession|null};
const focusRemaining=(focus:FocusSession,now:number)=>focus.endsAt===null?focus.remaining:Math.max(0,Math.min(focus.remaining,Math.ceil((focus.endsAt-now)/1000)));
function readFocus(v:any):FocusSession|null{
 if(!v||!focusDurations.includes(v.duration)||!Number.isInteger(v.remaining)||v.remaining<0||v.remaining>v.duration*60||!(v.endsAt===null||(Number.isSafeInteger(v.endsAt)&&v.endsAt>0&&v.endsAt<=Date.now()+v.duration*60000)))return null;
 return {duration:v.duration,remaining:v.remaining,endsAt:v.endsAt};
}
const plannerTasks=[{id:'material',en:'Review study material',hi:'अध्ययन सामग्री पढ़ें'},{id:'test',en:'Practise an online test',hi:'ऑनलाइन टेस्ट का अभ्यास करें'},{id:'review',en:'Revise answers and explanations',hi:'उत्तर एवं व्याख्याएँ दोहराएँ'}] as const;
const plannerGoals=[15,30,45,60,90,120,180];
function readPlanner(key:string):PlannerState{
 const fallback:PlannerState={goal:60,minutes:0,done:[],focus:null};
 try{
  const v=JSON.parse(localStorage.getItem(key)||'null');
  if(!v||typeof v!=='object')return fallback;
  return {goal:plannerGoals.includes(v.goal)?v.goal:60,minutes:Number.isInteger(v.minutes)&&v.minutes>=0&&v.minutes<=1440?v.minutes:0,done:Array.isArray(v.done)?[...new Set<string>(v.done.filter((id:unknown)=>plannerTasks.some(t=>t.id===id)))]:[],focus:readFocus(v.focus)};
 }catch{return fallback;}
}
function StudentDailyPlanner({ownerId,en,cloudEnabled}:{ownerId:string;en:boolean;cloudEnabled:boolean}){
 const [day,setDay]=useState(plannerDay);
 useEffect(()=>{const sync=()=>setDay(plannerDay());const timer=window.setInterval(sync,30000);window.addEventListener('focus',sync);return()=>{window.clearInterval(timer);window.removeEventListener('focus',sync);};},[]);
 return <DailyPlan key={ownerId+':'+day} ownerId={ownerId} day={day} en={en} cloudEnabled={cloudEnabled}/>;
}
type CloudPlan={goal_minutes:number;completed_minutes:number;completed_tasks:string[];revision:string};
type StudyHistoryRow=CloudPlan&{study_date:string};
const historyDate=(date:Date)=>{const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);return ['year','month','day'].map(type=>parts.find(p=>p.type===type)?.value).join('-');};
const historyLocalKey=(ownerId:string,date:Date)=>'ksol-study-plan-v1:'+ownerId+':'+new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
function WeeklyStudyReport({ownerId,day,en,cloudEnabled,plan,cloudToday,cloudReady}:{ownerId:string;day:string;en:boolean;cloudEnabled:boolean;plan:PlannerState;cloudToday:CloudPlan|null;cloudReady:boolean}){
 const tr=(a:string,b:string)=>en?a:b;
 const [period,setPeriod]=useState<7|30>(7);
 const dates=useMemo(()=>Array.from({length:period},(_,index)=>{const date=new Date(Date.now()-(period-1-index)*86400000);return {iso:historyDate(date),key:historyLocalKey(ownerId,date),label:new Intl.DateTimeFormat(en?'en-IN':'hi-IN',{timeZone:'Asia/Kolkata',weekday:'short',day:'numeric',month:'short'}).format(date)};}),[ownerId,day,en,period]);
 const [remote,setRemote]=useState<StudyHistoryRow[]>([]);
 const [status,setStatus]=useState<'loading'|'ready'|'error'|'local'>('local');
 const [refresh,setRefresh]=useState(0);
 useEffect(()=>{
  let active=true;setRemote([]);
  if(!cloudEnabled){setStatus('local');return;}
  setStatus('loading');
  void (async()=>{try{
   const db=requireSupabase();const identity=await db.auth.getUser();
   if(!active||identity.error||identity.data.user?.id!==ownerId)throw Error('Session changed');
   const result=await db.from('student_daily_study_plans').select('study_date,goal_minutes,completed_minutes,completed_tasks,revision').eq('student_id',ownerId).gte('study_date',dates[0].iso).lt('study_date',dates[dates.length-1].iso).order('study_date');
   if(result.error)throw result.error;
   if(active){setRemote((result.data??[]) as StudyHistoryRow[]);setStatus('ready');}
  }catch{if(active)setStatus('error');}})();
  return()=>{active=false;};
 },[ownerId,day,cloudEnabled,refresh,dates]);
 const rows=dates.map((date,index)=>{
  let local:PlannerState|null=null;
  if(index===dates.length-1){try{if(localStorage.getItem(date.key)!==null||plan.minutes>0||plan.done.length>0||plan.goal!==60)local=plan;}catch{if(plan.minutes>0||plan.done.length>0||plan.goal!==60)local=plan;}}
  else try{if(localStorage.getItem(date.key)!==null)local=readPlanner(date.key);}catch{}
  const cloud=index===dates.length-1?(cloudReady?cloudToday:null):remote.find(r=>r.study_date===date.iso)??null;
  const conflict=!!local&&!!cloud&&(local.goal!==cloud.goal_minutes||local.minutes!==cloud.completed_minutes||[...local.done].sort().join(',')!==[...cloud.completed_tasks].sort().join(','));
  // Never sum two records for the same date. Today displays the active local plan;
  // earlier days prefer the cloud snapshot and disclose differing browser records.
  const useCloud=index!==dates.length-1&&!!cloud;
  const selected=useCloud?{goal:cloud!.goal_minutes,minutes:cloud!.completed_minutes,done:[...new Set(cloud!.completed_tasks)]}:local??(cloud?{goal:cloud.goal_minutes,minutes:cloud.completed_minutes,done:[...new Set(cloud.completed_tasks)]}:null);
  return {...date,selected,conflict,local,cloud,source:useCloud?'cloud':local?'local':cloud?'cloud':'none'};
 });
 const recorded=rows.filter(r=>r.selected!==null);
 const total=recorded.reduce((n,r)=>n+(r.selected?.minutes??0),0);
 const average=recorded.length?Math.round(total/recorded.length):null;
 const tasks=recorded.reduce((n,r)=>n+(r.selected?.done.length??0),0);
 const positiveDays=recorded.filter(r=>(r.selected?.minutes??0)>0).length;
 const reached=recorded.filter(r=>r.selected&&r.selected.minutes>=r.selected.goal).length;
 const scale=Math.max(1,...rows.map(r=>Math.max(r.selected?.goal??0,r.selected?.minutes??0)));
 return <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3" aria-label={tr('Study history report','अध्ययन इतिहास रिपोर्ट')}>
  <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-[10px] font-extrabold uppercase tracking-widest text-indigo-700">STUDY ANALYTICS</p><h4 className="text-lg font-extrabold text-slate-900">{period===7?tr('Last 7 days','पिछले 7 दिन'):tr('Last 30 days','पिछले 30 दिन')}</h4></div><div className="flex flex-wrap items-center gap-2"><label className="text-xs font-semibold">{tr('Period','अवधि')} <select value={period} onChange={e=>setPeriod(e.target.value==='30'?30:7)} className="rounded-lg border border-slate-300 bg-white p-2 text-xs"><option value={7}>{tr('7 days','7 दिन')}</option><option value={30}>{tr('30 days','30 दिन')}</option></select></label><button type="button" disabled={status==='loading'} onClick={()=>setRefresh(n=>n+1)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold disabled:opacity-50">{tr('Refresh history','इतिहास रिफ्रेश')}</button></div></div>
  <div className="grid grid-cols-3 gap-2 text-center"><div className="rounded-lg bg-slate-50 p-2"><p className="text-xl font-black text-slate-900">{total}</p><p className="text-[11px] text-slate-600">{tr('Recorded minutes','दर्ज मिनट')}</p></div><div className="rounded-lg bg-indigo-50 p-2"><p className="text-xl font-black text-indigo-800">{recorded.length}/{period}</p><p className="text-[11px] text-slate-600">{tr('Days with plan','योजना वाले दिन')}</p></div><div className="rounded-lg bg-emerald-50 p-2"><p className="text-xl font-black text-emerald-800">{reached}</p><p className="text-[11px] text-slate-600">{tr('Goals reached','लक्ष्य पूर्ण')}</p></div></div>
  <div className="grid grid-cols-3 gap-2 text-center text-xs"><div className="rounded-lg border border-slate-200 p-2"><p className="font-black text-slate-900">{average??'—'}</p><p className="text-[11px] text-slate-600">{tr('Avg. min / recorded day','औसत मिनट / दर्ज दिन')}</p></div><div className="rounded-lg border border-slate-200 p-2"><p className="font-black text-slate-900">{positiveDays}</p><p className="text-[11px] text-slate-600">{tr('Days with study minutes','अध्ययन मिनट वाले दिन')}</p></div><div className="rounded-lg border border-slate-200 p-2"><p className="font-black text-slate-900">{tasks}</p><p className="text-[11px] text-slate-600">{tr('Tasks checked','पूर्ण चेकलिस्ट कार्य')}</p></div></div>
  <div className={'space-y-2 '+(period===30?'max-h-80 overflow-y-auto pr-1':'')} aria-label={tr('Study minutes by day','दिनवार अध्ययन मिनट')}>{rows.map(row=><div key={row.iso} className="grid grid-cols-[4.5rem_minmax(0,1fr)_3.5rem] items-center gap-2 text-xs"><span className="text-slate-600">{row.label}</span><div className="relative h-4 rounded bg-slate-100" aria-hidden="true">{row.selected&&<><div className="h-full rounded" style={{width:row.selected.minutes/scale*100+'%',backgroundColor:'var(--student-accent)'}}/><span className="absolute inset-y-0 w-0.5 bg-amber-600" style={{left:Math.min(99,row.selected.goal/scale*100)+'%'}}/></>}</div><span className="text-right font-bold text-slate-700">{row.selected?row.selected.minutes+' / '+row.selected.goal:'—'}</span></div>)}</div>
  <p className="text-[11px] text-slate-500">{tr('Bar = recorded minutes; marker = daily goal. Dash = no available record.','बार = दर्ज मिनट; निशान = दैनिक लक्ष्य। डैश = रिकॉर्ड उपलब्ध नहीं।')}</p>
  <details className="rounded-lg border border-slate-200 p-2"><summary className="cursor-pointer text-xs font-bold text-slate-700">{tr('Daily history and sources','दिनवार इतिहास एवं स्रोत')}</summary><div className="mt-2 divide-y divide-slate-100">{rows.map(row=><div key={row.iso} className="py-2 text-xs text-slate-700"><div className="flex flex-wrap justify-between gap-1"><span>{row.iso}</span><span>{row.selected?row.selected.done.length+'/3 · '+(row.source==='cloud'?tr('Cloud','क्लाउड'):tr('This browser','यह ब्राउज़र')):tr('No record','कोई रिकॉर्ड नहीं')}</span></div>{row.conflict&&<p className="mt-1 text-amber-700">{tr('Different snapshots — not added together.','अलग रिकॉर्ड — दोनों को जोड़ा नहीं गया।')} {tr('Browser','ब्राउज़र')}: {row.local?.minutes} · {tr('Cloud','क्लाउड')}: {row.cloud?.completed_minutes} {tr('min','मिनट')}</p>}</div>)}</div></details>
  <p role="status" className="text-[11px] text-slate-500">{status==='loading'?tr('Loading cloud history…','क्लाउड इतिहास लोड हो रहा है…'):status==='error'?tr('Cloud history unavailable; showing available browser records.','क्लाउड इतिहास उपलब्ध नहीं; उपलब्ध ब्राउज़र रिकॉर्ड दिख रहे हैं।'):status==='local'?tr('Browser history only.','केवल ब्राउज़र इतिहास।'):tr('Cloud and browser history loaded.','क्लाउड और ब्राउज़र इतिहास उपलब्ध है।')} {tr('Self-reported plans, not verified study time.','स्वयं दर्ज योजना, सत्यापित अध्ययन समय नहीं।')}</p>
 </section>;
}
function DailyPlan({ownerId,day,en,cloudEnabled}:{ownerId:string;day:string;en:boolean;cloudEnabled:boolean}){
 const storageKey='ksol-study-plan-v1:'+ownerId+':'+day;
 const [plan,setPlan]=useState(()=>readPlanner(storageKey));
 const planRef=useRef(plan);
 const plannerMounted=useRef(false);
 const [storageError,setStorageError]=useState(false);
 const [minutesInput,setMinutesInput]=useState(String(plan.minutes));
 const [focusDuration,setFocusDuration]=useState(plan.focus?.duration??25);
 const [now,setNow]=useState(Date.now);
 useEffect(()=>{if(plan.focus?.endsAt==null)return;const tick=()=>setNow(Date.now());tick();const id=window.setInterval(tick,1000);return()=>window.clearInterval(id);},[plan.focus?.endsAt]);
 const tr=(a:string,b:string)=>en?a:b;
 function applyPlan(next:PlannerState){
  const previous=planRef.current;planRef.current=next;setPlan(next);
  if(previous.minutes!==next.minutes)setMinutesInput(String(next.minutes));
 }
 useEffect(()=>{
  plannerMounted.current=true;
  const sync=(event:StorageEvent)=>{if(event.key===storageKey||event.key===null)applyPlan(readPlanner(storageKey));};
  window.addEventListener('storage',sync);
  return()=>{plannerMounted.current=false;window.removeEventListener('storage',sync);};
 },[storageKey]);
 function save(update:(current:PlannerState)=>PlannerState){
  const write=()=>{
   if(!plannerMounted.current||plannerDay()!==day)return;
   let current=planRef.current;
   try{if(localStorage.getItem(storageKey)!==null)current=readPlanner(storageKey);}catch{/* temporary in-memory mode */}
   const next=update(current);
   try{localStorage.setItem(storageKey,JSON.stringify(next));setStorageError(false);}catch{setStorageError(true);}
   applyPlan(next);
  };
  // Serialize same-account/day writes across browser tabs where Web Locks is supported.
  // The storage event keeps other tabs synchronized without polling.
  if(typeof navigator.locks?.request==='function')void navigator.locks.request(storageKey,write).catch(()=>{if(plannerMounted.current)setStorageError(true);});
  else write();
 }
 const [cloudPlan,setCloudPlan]=useState<CloudPlan|null>(null);
 const [cloudReady,setCloudReady]=useState(false);
 // Auto-sync only after the local plan and a confirmed cloud revision agree.
 const [cloudBaseline,setCloudBaseline]=useState<string|null>(null);
 const planFingerprint=(value:PlannerState)=>JSON.stringify([value.goal,value.minutes,[...value.done].sort()]);
 const cloudFingerprint=(value:CloudPlan)=>JSON.stringify([value.goal_minutes,value.completed_minutes,[...value.completed_tasks].sort()]);
 const localFingerprint=planFingerprint(plan);
 const [cloudBusy,setCloudBusy]=useState(false);
 const [cloudNotice,setCloudNotice]=useState<'none'|'error'|'conflict'|'saved'>('none');
 const cloudLock=useRef(false);
 const cloudActive=useRef(false);
 const cloudGeneration=useRef(0);
 const cloudDate=()=>{const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(type=>parts.find(p=>p.type===type)?.value).join('-');};
 async function syncCloud(action:'read'|'write'){
  if(!cloudEnabled||!cloudActive.current||cloudLock.current||plannerDay()!==day)return;
  if(action==='write'&&!cloudReady)return;
  const generation=cloudGeneration.current;
  const active=()=>cloudActive.current&&cloudGeneration.current===generation&&plannerDay()===day;
  cloudLock.current=true;setCloudBusy(true);setCloudNotice('none');
  try{
   const db=requireSupabase();const identity=await db.auth.getUser();
   if(!active()||identity.error||identity.data.user?.id!==ownerId)throw Error('Session changed');
   const date=cloudDate();
   if(action==='read'){
    const result=await db.from('student_daily_study_plans').select('goal_minutes,completed_minutes,completed_tasks,revision').eq('student_id',ownerId).eq('study_date',date).maybeSingle();
    if(result.error)throw result.error;
    if(active()){
     const remote=result.data as CloudPlan|null;
     setCloudPlan(remote);setCloudReady(true);
     const fingerprint=remote?cloudFingerprint(remote):null;
     setCloudBaseline(fingerprint===planFingerprint(planRef.current)?fingerprint:null);
    }
   }else{
    const local=planRef.current;
    const payload={goal_minutes:local.goal,completed_minutes:local.minutes,completed_tasks:local.done,revision:crypto.randomUUID()};
    const result=cloudPlan?await db.from('student_daily_study_plans').update(payload).eq('student_id',ownerId).eq('study_date',date).eq('revision',cloudPlan.revision).select('goal_minutes,completed_minutes,completed_tasks,revision').maybeSingle():await db.from('student_daily_study_plans').insert({student_id:ownerId,study_date:date,...payload}).select('goal_minutes,completed_minutes,completed_tasks,revision').maybeSingle();
    if(!active())return;
    if(result.error?.code==='23505'||(!result.error&&!result.data)){setCloudReady(false);setCloudBaseline(null);setCloudNotice('conflict');return;}
    if(result.error)throw result.error;
    if(result.data?.revision!==payload.revision)throw Error('Save unconfirmed');
    setCloudPlan(result.data as CloudPlan);setCloudReady(true);setCloudBaseline(cloudFingerprint(result.data as CloudPlan));setCloudNotice('saved');
   }
  }catch{if(active()){setCloudReady(false);setCloudBaseline(null);setCloudNotice('error');}}
  finally{if(cloudGeneration.current===generation){cloudLock.current=false;if(active())setCloudBusy(false);}}
 }
 useEffect(()=>{
  cloudGeneration.current++;cloudLock.current=false;cloudActive.current=cloudEnabled;setCloudReady(false);setCloudBaseline(null);setCloudPlan(null);setCloudBusy(false);setCloudNotice('none');
  if(cloudEnabled)void syncCloud('read');
  return()=>{cloudActive.current=false;cloudGeneration.current++;cloudLock.current=false;};
 },[ownerId,day,cloudEnabled]);
 const cloudMatches=!!cloudPlan&&cloudFingerprint(cloudPlan)===localFingerprint;
 useEffect(()=>{
  if(cloudEnabled&&cloudReady&&!cloudBusy&&cloudMatches&&cloudPlan)setCloudBaseline(cloudFingerprint(cloudPlan));
 },[cloudEnabled,cloudReady,cloudBusy,cloudMatches,cloudPlan]);
 useEffect(()=>{
  // Debounce only real changes to a previously matched snapshot. A conflict or
  // uncertain write clears the baseline and requires explicit reconciliation.
  if(!cloudEnabled||!cloudReady||cloudBusy||!cloudPlan||cloudBaseline===null||cloudMatches||cloudBaseline!==cloudFingerprint(cloudPlan)||cloudBaseline===localFingerprint)return;
  const timer=window.setTimeout(()=>{if(planFingerprint(planRef.current)===localFingerprint)void syncCloud('write');},900);
  return()=>window.clearTimeout(timer);
 },[cloudEnabled,cloudReady,cloudBusy,cloudPlan,cloudBaseline,cloudMatches,localFingerprint]);
 const focus=plan.focus;
 const remaining=focus?focusRemaining(focus,now):focusDuration*60;
 const complete=!!focus&&remaining===0;
 const running=!!focus&&focus.endsAt!==null&&!complete;
 const displayTime=String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0');
 function startFocus(){
  const stamp=Date.now();setNow(stamp);
  save(current=>{
   const session=current.focus;
   if(session){const left=focusRemaining(session,stamp);if(left===0||session.endsAt!==null)return current;return {...current,focus:{...session,remaining:left,endsAt:stamp+left*1000}};}
   return {...current,focus:{duration:focusDuration,remaining:focusDuration*60,endsAt:stamp+focusDuration*60000}};
  });
 }
 function pauseFocus(){
  if(!focus||focus.endsAt===null)return;
  const stamp=Date.now();setNow(stamp);save(current=>{
   const session=current.focus;if(!session||session.endsAt!==focus.endsAt||session.duration!==focus.duration)return current;
   return {...current,focus:{...session,remaining:focusRemaining(session,stamp),endsAt:null}};
  });
 }
 function creditFocus(){
  if(!focus||focusRemaining(focus,Date.now())!==0||plannerDay()!==day)return;
  // Credit only on explicit confirmation; the completed session is cleared in the same saved record.
  save(current=>{
   const session=current.focus;
   if(!session||session.endsAt!==focus.endsAt||session.duration!==focus.duration||session.remaining!==focus.remaining||focusRemaining(session,Date.now())!==0)return current;
   return {...current,minutes:Math.min(1440,current.minutes+session.duration),focus:null};
  });
 }
 const percent=Math.min(100,Math.round(plan.minutes/plan.goal*100));
 const inputValid=/^\d{1,4}$/.test(minutesInput)&&Number(minutesInput)<=1440;
 return <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4" aria-label={tr('Personal study planner','व्यक्तिगत अध्ययन योजना')}>
  <div className="flex flex-wrap items-center justify-between gap-2">
   <div className="flex items-center gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white" style={{backgroundColor:'var(--student-accent)'}}><CalendarCheck className="h-5 w-5"/></span><div><p className="text-[10px] font-extrabold uppercase tracking-widest" style={{color:'var(--student-accent)'}}>DAILY STUDY PLAN</p><h3 className="text-lg font-extrabold text-slate-900">{tr('Personal study planner','व्यक्तिगत अध्ययन योजना')}</h3></div></div>
   <span className="text-xs font-bold text-slate-500">{new Date().toLocaleDateString(en?'en-IN':'hi-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',year:'numeric'})}</span>
  </div>
  <div className="grid gap-3 sm:grid-cols-2">
   <div className="space-y-2 rounded-xl bg-slate-50 p-3"><label htmlFor="daily-study-goal" className="block text-xs font-bold text-slate-700">{tr('Daily study target','दैनिक अध्ययन लक्ष्य')}</label><select id="daily-study-goal" value={plan.goal} onChange={e=>{const goal=Number(e.target.value);if(plannerGoals.includes(goal))save(current=>({...current,goal}));}} className="w-full rounded-lg border border-slate-200 bg-white p-2 text-sm font-bold">{plannerGoals.map(n=><option key={n} value={n}>{n} {tr('minutes','मिनट')}</option>)}</select></div>
   <form className="space-y-2 rounded-xl bg-slate-50 p-3" onSubmit={e=>{e.preventDefault();if(inputValid){const minutes=Number(minutesInput);save(current=>({...current,minutes}));}}}><label htmlFor="daily-study-minutes" className="block text-xs font-bold text-slate-700">{tr('Study minutes completed (self-reported)','पढ़ाई के पूरे मिनट (स्वयं दर्ज करें)')}</label><div className="flex gap-2"><input id="daily-study-minutes" type="number" min={0} max={1440} step={1} value={minutesInput} onChange={e=>setMinutesInput(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white p-2 text-sm"/><button type="submit" disabled={!inputValid} className="rounded-lg px-3 text-xs font-bold text-white disabled:opacity-50" style={{backgroundColor:'var(--student-accent)'}}>{tr('Save','सेव')}</button></div></form>
  </div>
  <div className="space-y-1"><div className="flex justify-between text-xs font-bold text-slate-700"><span>{plan.minutes}/{plan.goal} {tr('minutes','मिनट')}</span><span>{percent}%</span></div><progress aria-label={tr('Study goal progress','अध्ययन लक्ष्य प्रगति')} value={percent} max={100} className="h-2 w-full" style={{accentColor:'var(--student-accent)'}}/></div>
  <div className="space-y-1"><div className="flex items-center justify-between"><h4 className="text-sm font-extrabold text-slate-900">{tr('Today’s checklist','आज की चेकलिस्ट')}</h4><span className="text-xs font-bold text-slate-500">{plan.done.length}/{plannerTasks.length}</span></div>{plannerTasks.map(task=><label key={task.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-100 p-2.5 text-sm text-slate-700"><input type="checkbox" checked={plan.done.includes(task.id)} onChange={e=>{const checked=e.target.checked;save(current=>({...current,done:checked?[...new Set([...current.done,task.id])]:current.done.filter(id=>id!==task.id)}));}} style={{accentColor:'var(--student-accent)'}}/><span className={plan.done.includes(task.id)?'line-through text-slate-500':''}>{en?task.en:task.hi}</span></label>)}</div>
  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3" aria-label={tr('Focus mode','एकाग्र अध्ययन मोड')}>
   <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><Clock3 className="h-5 w-5" style={{color:'var(--student-accent)'}}/><h4 className="text-sm font-extrabold text-slate-900">{tr('Focus timer','फोकस टाइमर')}</h4></div><label className="flex items-center gap-2 text-xs font-bold text-slate-600">{tr('Session','सत्र')}<select value={focus?.duration??focusDuration} disabled={!!focus} onChange={e=>setFocusDuration(Number(e.target.value))} className="rounded-lg border border-slate-200 bg-white p-1.5">{focusDurations.map(n=><option key={n} value={n}>{n} {tr('min','मिनट')}</option>)}</select></label></div>
   <div className="text-center"><p className="text-4xl font-black tabular-nums tracking-tight" style={{color:'var(--student-accent)'}} role="timer" aria-label={tr('Remaining time','शेष समय')}>{displayTime}</p><p role="status" className="mt-1 text-xs font-semibold text-slate-600">{complete?tr('Session complete. Add it to your daily plan.','सत्र पूरा। इसे दैनिक योजना में जोड़ें।'):running?tr('Focus session running','अध्ययन सत्र जारी है'):focus?tr('Paused','रुका हुआ'):tr('Ready to study','अध्ययन के लिए तैयार')}</p></div>
   <progress max={(focus?.duration??focusDuration)*60} value={(focus?.duration??focusDuration)*60-remaining} className="h-2 w-full" aria-label={tr('Focus session progress','अध्ययन सत्र प्रगति')} style={{accentColor:'var(--student-accent)'}}/>
   <div className="flex flex-wrap justify-center gap-2">{complete?<button type="button" onClick={creditFocus} className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white">{tr('Add completed minutes','पूरे मिनट जोड़ें')}</button>:running?<button type="button" onClick={pauseFocus} className="rounded-lg px-4 py-2 text-xs font-bold text-white" style={{backgroundColor:'var(--student-accent)'}}>{tr('Pause','रोकें')}</button>:<button type="button" onClick={startFocus} className="rounded-lg px-4 py-2 text-xs font-bold text-white" style={{backgroundColor:'var(--student-accent)'}}>{focus?tr('Resume','जारी रखें'):tr('Start focus','शुरू करें')}</button>}{focus&&<button type="button" onClick={()=>save(current=>{const session=current.focus;return session&&focus&&session.endsAt===focus.endsAt&&session.duration===focus.duration&&session.remaining===focus.remaining?{...current,focus:null}:current;})} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700">{tr('Discard session','सत्र रद्द करें')}</button>}</div>
   <p className="text-[11px] text-slate-500">{tr('This timer uses elapsed wall-clock time, including while this tab is hidden. It does not verify active study. Confirm completed sessions to add minutes; only today’s sessions can be added.','यह टाइमर टैब छिपा होने पर भी बीता समय मापता है; वास्तविक पढ़ाई का सत्यापन नहीं करता। पूरे सत्र के मिनट स्वयं पुष्टि करके जोड़ें; केवल आज का सत्र जोड़ा जा सकता है।')}</p>
  </div>
  {cloudEnabled&&<div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3"><h4 className="text-sm font-extrabold text-slate-900">{tr('Daily plan cloud sync','दैनिक योजना क्लाउड सिंक')}</h4>
   <p role="status" className="text-xs text-slate-600">{cloudBusy?tr('Connecting to cloud…','क्लाउड से जुड़ रहे हैं…'):cloudNotice==='conflict'?tr('Another device changed the cloud plan. Refresh before saving. Your local plan is unchanged.','दूसरे डिवाइस से क्लाउड योजना बदली है। सेव करने से पहले रिफ्रेश करें। स्थानीय योजना सुरक्षित है।'):cloudNotice==='error'?tr('Cloud operation unconfirmed. Refresh and retry.','क्लाउड कार्य की पुष्टि नहीं हुई। रिफ्रेश करके दोबारा प्रयास करें।'):cloudMatches?tr('Local and cloud plans match. Auto-sync is active.','स्थानीय और क्लाउड योजना समान हैं। ऑटो सिंक सक्रिय है।'):cloudNotice==='saved'?tr('Cloud snapshot saved; local changes may be newer.','क्लाउड में सेव हुआ; स्थानीय बदलाव नए हो सकते हैं।'):cloudReady&&!cloudPlan?tr('No cloud plan for today. Save your local plan.','आज की क्लाउड योजना नहीं है। स्थानीय योजना सेव करें।'):cloudReady&&cloudBaseline!==null?tr('Local changes will sync automatically.','स्थानीय बदलाव स्वतः सिंक होंगे।'):cloudReady?tr('Local and cloud plans differ. Choose which version to keep.','स्थानीय और क्लाउड योजना अलग हैं। चुनें किसे रखना है।'):tr('Refresh to check cloud plan.','क्लाउड योजना देखने के लिए रिफ्रेश करें।')}</p>
   {cloudReady&&cloudPlan&&<p className="text-xs font-semibold text-slate-700">{tr('Cloud','क्लाउड')}: {cloudPlan.completed_minutes}/{cloudPlan.goal_minutes} {tr('min','मिनट')} · {cloudPlan.completed_tasks.length}/3 {tr('tasks','कार्य')}</p>}
   <div className="flex flex-wrap gap-2"><button type="button" disabled={cloudBusy} onClick={()=>void syncCloud('read')} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold disabled:opacity-50">{tr('Refresh cloud','क्लाउड रिफ्रेश')}</button><button type="button" disabled={cloudBusy||!cloudReady||cloudMatches} onClick={()=>void syncCloud('write')} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{tr('Save this device’s plan to cloud','इस डिवाइस की योजना क्लाउड में सेव करें')}</button>{cloudReady&&cloudPlan&&!cloudMatches&&<button type="button" disabled={cloudBusy} onClick={()=>save(current=>({...current,goal:cloudPlan.goal_minutes,minutes:cloudPlan.completed_minutes,done:[...new Set(cloudPlan.completed_tasks)]}))} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold">{tr('Use cloud plan on this device','इस डिवाइस पर क्लाउड योजना अपनाएँ')}</button>}</div>
   <p className="text-[11px] text-slate-500">{tr('Daily goal, self-reported minutes and checklist sync automatically after a matching cloud snapshot is confirmed. Running focus timers remain local. Conflicts require an explicit choice.','क्लाउड और स्थानीय योजना समान होने की पुष्टि के बाद दैनिक लक्ष्य, स्वयं दर्ज मिनट और चेकलिस्ट स्वतः सिंक होंगे। चल रहा टाइमर स्थानीय रहेगा। अलग योजना मिलने पर स्वयं विकल्प चुनें।')}</p>
  </div>}
  <WeeklyStudyReport ownerId={ownerId} day={day} en={en} cloudEnabled={cloudEnabled} plan={plan} cloudToday={cloudPlan} cloudReady={cloudReady}/>
  {storageError&&<p role="alert" className="text-xs text-rose-700">{tr('Browser storage is unavailable. Changes are temporary.','ब्राउज़र स्टोरेज उपलब्ध नहीं है। बदलाव अस्थायी हैं।')}</p>}
  <p className="text-[11px] text-slate-500">{tr('Saved on this browser for your account and today’s date. Use cloud sync above to share the daily plan.','यह योजना इस ब्राउज़र में आपके खाते और आज की तारीख के अनुसार सेव होती है। दूसरे डिवाइस के लिए ऊपर क्लाउड सिंक चुनें।')}</p>
 </section>;
}
function StudentAchievements({en,attempts,progress,progressAvailable}:{en:boolean;attempts:TestAttempt[];progress:StudentLearningProgress[];progressAvailable:boolean}){
 const tr=(a:string,b:string)=>en?a:b;
 const graded=attempts.filter(a=>a.status==='submitted'&&a.submitted_at&&a.score!=null&&Number(a.total_marks)>0&&Number.isFinite(Number(a.score)));
 const uniqueTests=new Set(graded.map(a=>a.test_id)).size;
 const highScores=new Set(graded.filter(a=>Number(a.score)/Number(a.total_marks)>=.9).map(a=>a.test_id)).size;
 const completedMaterials=new Set(progress.filter(p=>Number(p.progress_percent)>=100).map(p=>p.material_id)).size;
 const badges=[
  {id:'first',title:tr('First milestone','पहली उपलब्धि'),detail:tr('Complete 1 distinct test','1 अलग टेस्ट पूरा करें'),value:uniqueTests,target:1,icon:ClipboardCheck,known:true},
  {id:'five',title:tr('Practice champion','अभ्यास चैंपियन'),detail:tr('Complete 5 distinct tests','5 अलग टेस्ट पूरे करें'),value:uniqueTests,target:5,icon:Target,known:true},
  {id:'high',title:tr('High achiever','उत्कृष्ट प्रदर्शन'),detail:tr('Score 90% or more on 1 test','1 टेस्ट में 90% या अधिक अंक'),value:highScores,target:1,icon:Trophy,known:true},
  {id:'revision',title:tr('Dedicated learner','समर्पित विद्यार्थी'),detail:tr('Finish 5 study materials','5 अध्ययन सामग्री पूरी करें'),value:completedMaterials,target:5,icon:BookOpen,known:progressAvailable}
 ];
 const earned=badges.filter(b=>b.known&&b.value>=b.target).length;
 return <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3 sm:p-4" aria-label={tr('Learning achievements','अध्ययन उपलब्धियाँ')}>
  <div className="flex items-center justify-between gap-2"><div><p className="text-[10px] font-extrabold uppercase tracking-widest" style={{color:'var(--student-accent)'}}>ACHIEVEMENT GALLERY</p><h4 className="text-lg font-extrabold text-slate-900">{tr('Your learning milestones','आपकी अध्ययन उपलब्धियाँ')}</h4></div><span className="text-xs font-bold text-slate-600">{earned}/{badges.length} {tr('earned','प्राप्त')}</span></div>
  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{badges.map(b=>{const earned=b.known&&b.value>=b.target;const Icon=b.icon;return <article key={b.id} className={'min-w-0 rounded-xl border p-3 '+(earned?'border-emerald-200 bg-emerald-50':'border-slate-200 bg-slate-50')}><span className={'mb-2 grid h-9 w-9 place-items-center rounded-xl '+(earned?'bg-emerald-700 text-white':'bg-slate-200 text-slate-600')}><Icon className="h-5 w-5"/></span><p className="text-sm font-extrabold text-slate-900">{b.title}</p><p className="mt-1 text-[11px] text-slate-600">{b.detail}</p><p className="mt-2 text-xs font-bold text-slate-700">{!b.known?tr('Unavailable','डेटा उपलब्ध नहीं'):earned?tr('Earned','प्राप्त'):Math.min(b.value,b.target)+'/'+b.target}</p>{b.known&&<progress className="h-1.5 w-full accent-emerald-700" max={b.target} value={Math.min(b.value,b.target)} aria-label={b.title}/>}</article>;})}</div>
  <p className="text-[11px] text-slate-500">{tr('Calculated from your submitted results and saved material progress. These are learning milestones, not official certificates.','आपके जमा किए गए परिणामों और सेव की गई अध्ययन प्रगति से गणना। ये अध्ययन उपलब्धियाँ हैं, आधिकारिक प्रमाणपत्र नहीं।')}</p>
 </section>;
}
export const StudentDashboard: React.FC = () => {
  const {user,profile,profileLoading,refreshProfile,signOut}=useAuth();
  const {language}=useLanguage();
  const en=language==='en';
  const [action,setAction]=useState<'idle'|'retry'|'signout'>('idle');
  const [actionError,setActionError]=useState(false);
  const tr=(english:string,hindi:string)=>en?english:hindi;
  const retry=async()=>{
    if(action!=='idle')return;
    setAction('retry');setActionError(false);
    try{await refreshProfile();}catch{setActionError(true);}finally{setAction('idle');}
  };
  const leave=async()=>{
    if(action!=='idle')return;
    setAction('signout');setActionError(false);
    try{await signOut();}catch{setActionError(true);}finally{setAction('idle');}
  };
  const shell='mx-auto max-w-lg space-y-4 rounded-2xl border border-violet-200 bg-white p-4 text-slate-900 shadow-sm sm:p-6';
  const button='min-h-[48px] w-full rounded-xl bg-violet-800 px-4 py-3 text-sm font-bold text-white hover:bg-violet-900 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-violet-300 disabled:opacity-60';
  const secondary='min-h-[48px] w-full rounded-xl border border-violet-300 px-4 py-3 text-sm font-bold text-violet-900 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-violet-300 disabled:opacity-60';
  if(!user)return <p className={shell}>{tr('Please sign in to open your student dashboard.','विद्यार्थी डैशबोर्ड खोलने के लिए लॉगिन करें।')}</p>;
  if(profileLoading||(profile&&profile.user_id!==user.id))return <section role="status" className={shell}><div className="flex items-center gap-3"><RefreshCw className="h-6 w-6 animate-spin text-violet-700 motion-reduce:animate-none" aria-hidden="true"/><p className="font-semibold">{tr('Loading your student profile…','आपकी विद्यार्थी प्रोफाइल लोड हो रही है…')}</p></div></section>;
  if(!profile||profile.approval_status!=='approved'||profile.account_status!=='active'||profile.deleted_at){
    const pending=profile?.approval_status==='pending'&&profile.account_status==='active'&&!profile.deleted_at;
    const title=pending?tr('Approval pending','स्वीकृति बाकी है'):tr('Dashboard unavailable','डैशबोर्ड उपलब्ध नहीं है');
    const detail=pending?tr('Your registration is awaiting approval. The dashboard will be available once your account is approved and active.','आपका पंजीकरण स्वीकृति की प्रतीक्षा में है। खाता स्वीकृत और सक्रिय होने पर डैशबोर्ड उपलब्ध होगा।'):tr('We could not confirm access to your student dashboard. Check your account status or contact support.','विद्यार्थी डैशबोर्ड की पहुँच की पुष्टि नहीं हुई। खाते की स्थिति जाँचें या सहायता से संपर्क करें।');
    return <section className={shell} aria-label={title}><span className="grid h-12 w-12 place-items-center rounded-xl bg-violet-100"><GraduationCap className="h-7 w-7 text-violet-800" aria-hidden="true"/></span><h2 className="text-xl font-extrabold text-violet-950">{title}</h2><p role="status" className="text-sm leading-relaxed text-slate-700">{detail}</p>{actionError&&<p role="alert" className="text-sm text-rose-700">{tr('Action failed. Please try again.','कार्य पूरा नहीं हुआ। कृपया दोबारा प्रयास करें।')}</p>}<button type="button" className={button} onClick={()=>void retry()} disabled={action!=='idle'}>{action==='retry'?tr('Checking…','जाँच जारी है…'):tr('Check status again','स्थिति फिर जाँचें')}</button><button type="button" className={secondary} onClick={()=>void leave()} disabled={action!=='idle'}>{tr('Sign out','लॉगआउट')}</button></section>;
  }
  return <StudentDashboardAccount key={user.id} ownerId={user.id}/>;
};
const StudentDashboardAccount: React.FC<{ownerId:string}> = ({ownerId}) => {
  const { user, profile, profileLoading, refreshProfile, isAdmin } = useAuth();
  const [helpdeskUnread,setHelpdeskUnread]=useState<number|null>(null);
  useEffect(()=>{setHelpdeskUnread(null);if(!user?.id)return;const id=user.id;let active=true;let running=false;
    const check=async()=>{if(!active||running||document.visibilityState!=='visible')return;running=true;try{const r=await requireSupabase().from('support_ticket_messages').select('id,support_tickets!inner(requester_id),support_ticket_message_reads(message_id)',{count:'exact',head:true}).eq('support_tickets.requester_id',id).neq('sender_id',id).is('support_ticket_message_reads',null);const notifications=await requireSupabase().from('student_notifications').select('id').order('published_at',{ascending:false}).limit(50);const notificationIds=(notifications.data??[]).map(n=>n.id);const receipts=notificationIds.length?await requireSupabase().from('student_notification_reads').select('notification_id').eq('student_id',id).in('notification_id',notificationIds):{data:[],error:null};const seen=new Set((receipts.data??[]).map(x=>x.notification_id));const general=notifications.error||receipts.error?null:(notifications.data??[]).filter(x=>!seen.has(x.id)).length;if(active)setHelpdeskUnread(r.error&&general===null?null:(r.error?0:r.count??0)+(general??0));}catch{if(active)setHelpdeskUnread(null);}finally{running=false;}};
    const resume=()=>void check();const startup=window.setTimeout(resume,2000);const timer=window.setInterval(resume,60000);window.addEventListener('ksol-support-read',resume);window.addEventListener('ksol-notification-read',resume);document.addEventListener('visibilitychange',resume);return()=>{active=false;window.clearTimeout(startup);window.clearInterval(timer);window.removeEventListener('ksol-support-read',resume);window.removeEventListener('ksol-notification-read',resume);document.removeEventListener('visibilitychange',resume);};
  },[user?.id]);
  const {language}=useLanguage();
  const [attempts, setAttempts] = useState<TestAttempt[]>([]);
  const [tests, setTests] = useState<PublishedTestSummary[]>([]);
  const [learningProgress, setLearningProgress] = useState<StudentLearningProgress[]>([]);
  const [progressAvailable,setProgressAvailable]=useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savedTests, setSavedTests] = useState<string[]>([]);
  const [savingTest, setSavingTest] = useState<string | null>(null);
  const [regionEditor,setRegionEditor]=useState<{state:string;district:string;other:boolean;version:string}|null>(null);
  const [regionBusy,setRegionBusy]=useState(false);
  const [regionMessage,setRegionMessage]=useState('');
  const [regionError,setRegionError]=useState(false);
  const regionEligible=!!profile&&profile.user_id===ownerId&&profile.account_status==='active'&&profile.approval_status==='approved'&&!profile.deleted_at&&!isAdmin&&hasVerifiedGoogle(user);
  const regionValid=!!regionEditor&&(!regionEditor.state?(!regionEditor.district.trim()):Object.prototype.hasOwnProperty.call(indiaDistricts,regionEditor.state))&&regionEditor.district.trim().length<=80&&!/[0-9@/\\\u0000-\u001f\u007f]/.test(regionEditor.district);
  const openRegionEditor=()=>{
    if(!regionEligible||!profile)return;
    const state=profile.state||'',district=profile.district||'';
    setRegionEditor({state,district,other:!!district&&!(indiaDistricts[state]||[]).includes(district),version:profile.updated_at});setRegionMessage('');setRegionError(false);
  };
  const saveRegion=async()=>{
    if(!regionEditor||!regionValid||regionBusy||!regionEligible)return;
    setRegionBusy(true);setRegionMessage('');setRegionError(false);
    try{
      const client=requireSupabase();const {data:identity,error:identityError}=await client.auth.getUser();
      if(identityError||identity.user?.id!==ownerId)throw new Error('Session changed');
      const state=regionEditor.state||null,district=regionEditor.district.trim()||null;
      const {data,error}=await client.rpc('ksol_update_my_region',{p_state:state,p_district:district,p_expected_updated_at:regionEditor.version});
      if(error)throw error;if(data?.state!==state||data?.district!==district)throw new Error('Save not confirmed');
      await refreshProfile();setRegionEditor(null);setRegionMessage(language==='en'?'Regional details saved.':'क्षेत्रीय विवरण सेव हो गए।');
    }catch(cause){setRegionError(true);setRegionMessage((cause as {code?:string})?.code==='40001'?(language==='en'?'Profile changed. Cancel and reopen the editor.':'प्रोफाइल बदल गई। रद्द करके दोबारा खोलें।'):(language==='en'?'Could not confirm the update. Please retry.':'अपडेट की पुष्टि नहीं हुई। फिर प्रयास करें।'));if((cause as {code?:string})?.code==='40001')await refreshProfile().catch(()=>{});}
    finally{setRegionBusy(false);}
  };
  const [examEditor,setExamEditor]=useState<{choices:string[];version:string}|null>(null);
  const [examBusy,setExamBusy]=useState(false);
  const [examMessage,setExamMessage]=useState('');
  const [examError,setExamError]=useState(false);
  const [settingsOpen,setSettingsOpen]=useState(false);
  const [passwordSetupBusy,setPasswordSetupBusy]=useState(false);
  const [passwordSetupError,setPasswordSetupError]=useState('');
  const openPasswordSetup=async()=>{
    setPasswordSetupBusy(true);setPasswordSetupError('');
    try{
      const {startStudentGoogle,hasGooglePasswordEmail}=await import('./GoogleStudentRegistration');
      if(!user||!hasGooglePasswordEmail(user))throw Error('Verified login email required');
      await startStudentGoogle(user.id);
    }catch{
      setPasswordSetupError(language==='en'?'Could not open Google sign-in. Please try again or use Forgot password on the login page.':'Google लॉगिन नहीं खुला। दोबारा प्रयास करें या लॉगिन पेज पर पासवर्ड भूल गए विकल्प का उपयोग करें।');
      setPasswordSetupBusy(false);
    }
  };

  type SchoolTab='overview'|'study'|'tests'|'results'|'updates'|'profile';
  const readPanel=():SchoolTab=>{const value=new URLSearchParams(window.location.search).get('panel');return value&&['overview','study','tests','results','updates','profile'].includes(value)?value as SchoolTab:'overview';};
  const [schoolTab,setSchoolTab]=useState<SchoolTab>(readPanel);
  useEffect(()=>{
    const sync=()=>{setSchoolTab(readPanel());setSettingsOpen(new URLSearchParams(window.location.search).get('panel')==='settings');};
    sync();window.addEventListener('popstate',sync);window.addEventListener('ksol:student-panel',sync);
    return()=>{window.removeEventListener('popstate',sync);window.removeEventListener('ksol:student-panel',sync);};
  },[]);
  const choosePanel=(panel:SchoolTab)=>{setSchoolTab(panel);setSettingsOpen(false);if(window.location.pathname.endsWith('/student-dashboard/')){const url=new URL(window.location.href);url.searchParams.set('panel',panel);window.history.replaceState(null,'',url.toString());}};
  const [themeIndex,setThemeIndex]=useState(()=>readStudentTheme(ownerId));
  const [displayMode,setDisplayMode]=useState<StudentDisplayMode>(()=>readStudentMode(ownerId));
  const appearanceEligible=!!profile&&profile.user_id===ownerId&&profile.account_status==='active'&&profile.approval_status==='approved'&&!profile.deleted_at;
  const appearanceActive=useRef(false);
  const appearanceRevision=useRef({theme:0,mode:0});
  const appearanceQueue=useRef<Promise<void>>(Promise.resolve());
  const [appearanceStatus,setAppearanceStatus]=useState<'local'|'loading'|'ready'|'saving'|'saved'|'error'>('local');
  useEffect(()=>{
   appearanceActive.current=appearanceEligible;
   if(!appearanceEligible){setAppearanceStatus('local');return;}
   let current=true;
   const revision={...appearanceRevision.current};
   setAppearanceStatus('loading');
   void (async()=>{
    try{
     const db=requireSupabase();const identity=await db.auth.getUser();
     if(identity.error||identity.data.user?.id!==ownerId)throw Error('Session changed');
     const result=await db.from('student_display_preferences').select('preference,value').eq('student_id',ownerId);
     if(result.error)throw result.error;
     if(!current)return;
     const rows=result.data??[];
     for(const row of rows){
      if(row.preference==='theme'&&appearanceRevision.current.theme===revision.theme&&['0','1','2','3','4'].includes(row.value)){
       setThemeIndex(Number(row.value));try{localStorage.setItem(studentThemeKey(ownerId),row.value);}catch{}
      }
      if(row.preference==='mode'&&appearanceRevision.current.mode===revision.mode&&['day','night','system'].includes(row.value)){
       setDisplayMode(row.value as StudentDisplayMode);try{localStorage.setItem(studentThemeKey(ownerId)+':mode',row.value);}catch{}
      }
     }
     if(appearanceRevision.current.theme===revision.theme&&appearanceRevision.current.mode===revision.mode)setAppearanceStatus(rows.length===2?'saved':'ready');
    }catch{if(current&&appearanceRevision.current.theme===revision.theme&&appearanceRevision.current.mode===revision.mode)setAppearanceStatus('error');}
   })();
   return()=>{current=false;appearanceActive.current=false;};
  },[ownerId,appearanceEligible]);
  function saveAppearance(preference:'theme'|'mode',value:string){
   if(!appearanceEligible){setAppearanceStatus('local');return;}
   const rev=++appearanceRevision.current[preference];
   setAppearanceStatus('saving');
   appearanceQueue.current=appearanceQueue.current.catch(()=>{}).then(async()=>{
    if(!appearanceActive.current||appearanceRevision.current[preference]!==rev)return;
    try{
     const db=requireSupabase();const identity=await db.auth.getUser();
     if(!appearanceActive.current||identity.error||identity.data.user?.id!==ownerId)throw Error('Session changed');
     const result=await db.from('student_display_preferences').upsert({student_id:ownerId,preference,value},{onConflict:'student_id,preference'}).select('preference,value').single();
     if(result.error||result.data?.preference!==preference||result.data?.value!==value)throw Error('Save unconfirmed');
     if(appearanceActive.current&&appearanceRevision.current[preference]===rev)setAppearanceStatus('saved');
    }catch{if(appearanceActive.current&&appearanceRevision.current[preference]===rev)setAppearanceStatus('error');}
   });
  }
  const [systemNight,setSystemNight]=useState(()=>typeof window.matchMedia==='function'&&window.matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(()=>{if(typeof window.matchMedia!=='function')return;const query=window.matchMedia('(prefers-color-scheme: dark)');const sync=()=>setSystemNight(query.matches);sync();query.addEventListener?.('change',sync);return()=>query.removeEventListener?.('change',sync);},[]);
  const night=displayMode==='night'||(displayMode==='system'&&systemNight);
  const theme=studentThemes[themeIndex];
  const changeDisplayMode=(mode:StudentDisplayMode)=>{if(!['day','night','system'].includes(mode))return;setDisplayMode(mode);try{localStorage.setItem(studentThemeKey(ownerId)+':mode',mode);}catch{/* optional preference */}saveAppearance('mode',mode);};
  const [testSearch,setTestSearch]=useState('');
  const [testAudience,setTestAudience]=useState<'all'|'school'|'competitive'>('all');
  const selectTheme=(index:number)=>{if(!Number.isInteger(index)||index<0||index>=studentThemes.length)return;setThemeIndex(index);try{localStorage.setItem(studentThemeKey(ownerId),String(index));}catch{/* preference is optional */}saveAppearance('theme',String(index));};
  const [subjectFilter,setSubjectFilter]=useState('all');
  const [browseClass,setBrowseClass]=useState('');
  const activeBrowseClass=browseClass||(['6','7','8','9','10','11','12'].includes(String(profile?.class_level))?String(profile?.class_level):'10');
  const [contact,setContact]=useState<{opted_in:boolean;masked_mobile:string;contact_kind:string}|null>(null);
  const [contactBusy,setContactBusy]=useState(false);
  const [contactMessage,setContactMessage]=useState('');
  const [consentPrompt,setConsentPrompt]=useState(false);
  const [consentForm,setConsentForm]=useState(false);
  const [consentMobile,setConsentMobile]=useState('');
  const [consentKind,setConsentKind]=useState<'guardian'|'adult_self'|''>('');
  const [consentAccepted,setConsentAccepted]=useState(false);
  const [consentError,setConsentError]=useState('');
  const schoolContact=!profile?.learner_type||profile.learner_type==='school';
  const consentValid=consentAccepted&&/^[6-9][0-9]{9}$/.test(consentMobile)&&!!consentKind&&(!schoolContact||consentKind==='guardian');
  useEffect(()=>{
    let current=true;
    if(!profile||profile.user_id!==ownerId||profile.account_status!=='active'||profile.approval_status!=='approved'||profile.deleted_at)return;
    void Promise.resolve(requireSupabase().rpc('ksol_my_whatsapp_prompt_pending')).then(({data,error})=>{if(current&&!error)setConsentPrompt(data===true);}).catch(()=>{});
    return()=>{current=false;};
  },[ownerId,profile?.user_id,profile?.account_status,profile?.approval_status,profile?.deleted_at]);
  const finishConsentPrompt=async(save:boolean)=>{
    if(contactBusy||(save&&!consentValid))return;
    setContactBusy(true);setConsentError('');
    try{
      const client=requireSupabase();const {data,error}=await client.auth.getUser();
      if(error||data.user?.id!==ownerId)throw new Error('Session changed');
      if(save){
        const {error:failure}=await client.rpc('ksol_set_my_whatsapp_contact',{p_mobile:'+91'+consentMobile,p_kind:consentKind,p_consent:true});
        if(failure)throw failure;
        const {data:rows,error:statusError}=await client.rpc('ksol_whatsapp_contact_status',{p_student_id:ownerId});
        if(!statusError&&Array.isArray(rows))setContact(rows[0]||null);
      }
      const {error:failure}=await client.rpc('ksol_dismiss_my_whatsapp_prompt');if(failure&&!save)throw failure;
      setConsentPrompt(false);setConsentForm(false);setConsentMobile('');setConsentAccepted(false);setConsentKind('');
      if(save)setContactMessage(language==='en'?'WhatsApp preference saved. No automatic group joining.':'WhatsApp सहमति सेव हुई। स्वतः समूह में नहीं जोड़ा जाएगा।');
    }catch{setConsentError(language==='en'?'Could not save your choice. Please try again. You can continue using your dashboard.':'चयन सेव नहीं हुआ। फिर प्रयास करें। डैशबोर्ड का उपयोग जारी रख सकते हैं।');}finally{setContactBusy(false);}
  };
  const [invitationTopics,setInvitationTopics]=useState<string[]>([]);
  useEffect(()=>{
    setInvitationTopics([]);
    if(!contact?.opted_in||profile?.user_id!==ownerId)return;
    let current=true;
    void Promise.resolve(requireSupabase().rpc('ksol_my_whatsapp_invitation_topics')).then(({data,error})=>{
      if(current&&!error&&Array.isArray(data))setInvitationTopics(data.map(x=>String(x.scope)));
    }).catch(()=>{});
    return()=>{current=false;};
  },[ownerId,contact?.opted_in,profile?.user_id,profile?.updated_at]);
  useEffect(()=>{
    let current=true;
    if(!profile||profile.user_id!==ownerId||profile.account_status!=='active'||profile.approval_status!=='approved')return;
    void requireSupabase().rpc('ksol_whatsapp_contact_status',{p_student_id:ownerId}).then(({data,error})=>{if(current&&!error&&Array.isArray(data))setContact(data[0]||null);});
    return()=>{current=false;};
  },[ownerId,profile?.user_id,profile?.account_status,profile?.approval_status]);
  const withdrawContact=async()=>{
    if(contactBusy||!window.confirm(language==='en'?'Withdraw WhatsApp consent and remove its separate contact record?':'WhatsApp सहमति वापस लें और उसका अलग संपर्क रिकॉर्ड हटाएँ?'))return;
    setContactBusy(true);setContactMessage('');
    try{
      const client=requireSupabase();const {data,error}=await client.auth.getUser();if(error||data.user?.id!==ownerId)throw new Error('Session changed');
      const {error:failure}=await client.rpc('ksol_set_my_whatsapp_contact',{p_mobile:null,p_kind:null,p_consent:false});if(failure)throw failure;
      setContact(null);setContactMessage(language==='en'?'WhatsApp consent withdrawn and its separate contact record removed. Essential registration contact remains. Leave any joined group separately.':'WhatsApp सहमति वापस ली गई और उसका अलग रिकॉर्ड हट गया। आवश्यक पंजीकरण संपर्क बरकरार है। जुड़े समूह से अलग से निकलें।');
    }catch{setContactMessage(language==='en'?'Could not confirm removal. Please retry.':'नंबर हटाने की पुष्टि नहीं हुई। फिर प्रयास करें।');}finally{setContactBusy(false);}
  };
  const publicExams=usePublicExamCatalog();
  const activeTargets=publicExams.loading||publicExams.error?[]:activeExamTargets(publicExams.catalog);
  const existingTargets=[profile?.target_exam,...(profile?.additional_target_exams||[])].filter((x):x is string=>typeof x==='string'&&!!x);
  const examOptions=Array.from(new Set([...activeTargets,...existingTargets]));
  const openExamEditor=()=>{
    if(!profile||profile.user_id!==ownerId||profile.learner_type!=='competitive')return;
    const choices=Array.from(new Set([profile.target_exam,...(profile.additional_target_exams||[])].filter((x):x is string=>typeof x==='string'&&examOptions.includes(x))));
    setExamEditor({choices,version:profile.updated_at});setExamMessage('');setExamError(false);
  };
  const saveExamTargets=async()=>{
    if(!examEditor||!examEditor.choices.length||examBusy||profile?.user_id!==ownerId)return;
    setExamBusy(true);setExamMessage('');setExamError(false);
    try{
      const client=requireSupabase();
      const {data:identity,error:identityError}=await client.auth.getUser();
      if(identityError||identity.user?.id!==ownerId)throw new Error('Session changed');
      const {data,error}=await client.rpc('ksol_update_my_target_exams',{p_exams:examEditor.choices,p_expected_updated_at:examEditor.version});
      if(error)throw error;
      if(!Array.isArray(data)||JSON.stringify(data)!==JSON.stringify(examEditor.choices))throw new Error('Save not confirmed');
      await refreshProfile();
      setExamEditor(null);setExamMessage(language==='en'?'Exam choices saved. Your previous attempts and results are retained.':'परीक्षाओं का चयन सुरक्षित हो गया। पुराने प्रयास और परिणाम सुरक्षित हैं।');
    }catch(cause){
      const code=(cause as {code?:string})?.code;
      setExamError(true);
      setExamMessage(code==='55000'?(language==='en'?'Finish your active test before removing its exam.':'जारी टेस्ट पूरा करने के बाद उसकी परीक्षा हटाएँ।'):code==='40001'?(language==='en'?'Profile changed. Cancel, refresh and reopen the editor.':'प्रोफाइल बदल गई है। रद्द करके रिफ्रेश करें और दोबारा खोलें।'):(language==='en'?'Could not confirm the update. Refresh your profile before retrying.':'बदलाव की पुष्टि नहीं हुई। दोबारा प्रयास से पहले प्रोफाइल रिफ्रेश करें।'));
      if(code==='40001')await refreshProfile().catch(()=>{});
    }finally{setExamBusy(false);}
  };

  const bookmarkTest = async (test: PublishedTestSummary, title: string) => {
    setSavingTest(test.id);
    try {
      await saveBookmark({ itemType: 'test', itemId: test.id, title, snapshot: { subject: test.subject, class_level: test.class_level } });
      setSavedTests(current => current.includes(test.id) ? current : [...current, test.id]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'बुकमार्क सेव नहीं हुआ।');
    } finally { setSavingTest(null); }
  };

  const dashboardRequest=useRef(false);
  const dashboardActive=useRef(false);
  const dashboardGeneration=useRef(0);
  const loadDashboard = async () => {
    if(dashboardRequest.current||!dashboardActive.current)return;
    dashboardRequest.current=true;
    const generation=++dashboardGeneration.current;
    const current=()=>dashboardActive.current&&dashboardGeneration.current===generation;
    setLoading(true); setError('');
    try {
      const [history, catalogue] = await Promise.all([getMyTestAttempts(), getPublishedTestSummaries()]);
      if(!current())return;
      setAttempts(history.filter(a=>a.student_id===ownerId)); setTests(catalogue);
      // Optional features load concurrently, without changing their existing authorization checks.
      const [saved,progress] = await Promise.all([
        getMyBookmarks().catch((bookmarkError) => {
          console.warn('Bookmarks are temporarily unavailable:', bookmarkError);
          return [] as Awaited<ReturnType<typeof getMyBookmarks>>;
        }),
        getMyLearningProgress().catch((progressError) => {
          console.warn('Learning progress is temporarily unavailable:', progressError);
          return null;
        })
      ]);
      if(!current())return;
      setSavedTests(saved.filter(item=>item.item_type==='test').map(item=>item.item_id));
      setProgressAvailable(progress!==null);
      setLearningProgress((progress??[]).filter(row=>row.student_id===ownerId));
    } catch (cause) {
      if(current())setError(cause instanceof Error ? cause.message : 'डैशबोर्ड डेटा लोड नहीं हो सका।');
    } finally {
      if(current()){dashboardRequest.current=false;setLoading(false);}
    }
  };
  useEffect(() => {
    dashboardActive.current=true;
    void loadDashboard();
    return()=>{dashboardActive.current=false;dashboardGeneration.current++;dashboardRequest.current=false;};
  }, []);

  const submitted = attempts.filter(x => x.status === 'submitted');
  const inProgress = attempts.filter(x => x.status === 'in_progress' && Number.isFinite(Date.parse(x.expires_at)) && Date.parse(x.expires_at)>Date.now());
  const isSchool=!!profile&&(!profile.learner_type||profile.learner_type==='school');
  const examTargets=[profile?.target_exam,...(profile?.additional_target_exams||[])].filter(Boolean).map(x=>String(x).trim().toLowerCase());
  const matchesCategory=(t:PublishedTestSummary)=>t.audience_type==='competitive'?profile?.learner_type==='competitive'&&!!t.target_exam&&examTargets.includes(t.target_exam.trim().toLowerCase()):isSchool&&t.class_level===String(profile?.class_level);
  const primaryTests=tests.filter(matchesCategory);
  const primaryIds=new Set(primaryTests.map(t=>t.id));
  const completed=submitted.filter(a=>primaryIds.has(a.test_id));
  const available=profile?[...primaryTests,...tests.filter(t=>!primaryIds.has(t.id))]:[];
  const schoolSubjects=Array.from(new Set(available.map(t=>t.subject).filter(Boolean))).sort((a,b)=>a.localeCompare(b));
  const visibleTests=available.filter(t=>(subjectFilter==='all'||t.subject===subjectFilter)&&(testAudience==='all'||(testAudience==='competitive'?t.audience_type==='competitive':t.audience_type!=='competitive'))&&[t.title.en,t.title.hi,t.subject,t.class_level,t.target_exam].filter(Boolean).join(' ').toLowerCase().includes(testSearch.trim().toLowerCase()));
  const schoolTabs=[{id:'overview',icon:LayoutDashboard,en:'Overview',hi:'होम'},{id:'study',icon:BookOpen,en:'Study',hi:'अध्ययन'},{id:'tests',icon:ClipboardCheck,en:'Tests',hi:'टेस्ट'},{id:'results',icon:Trophy,en:'Results',hi:'परिणाम'},{id:'updates',icon:Bell,en:'Updates',hi:'सूचनाएँ'}] as const;
  const average = completed.length ? Math.round(completed.reduce((s,x) => s + Number(x.percentage || 0),0) / completed.length) : 0;
  // Attempts are fetched newest-first; retain the newest status for each test.
  const weakestProgress = useMemo(() => learningProgress
    .filter((item) => item.progress_percent < 100)
    .sort((a, b) => a.progress_percent - b.progress_percent)[0] ?? null, [learningProgress]);
  const latestCompleted = completed[0] ?? null;
  const subjectPerformance=useMemo(()=>{
    const byTest=new Map(tests.map(t=>[t.id,t]));
    const buckets=new Map<string,{sum:number;count:number}>();
    for(const a of submitted){
      const subject=byTest.get(a.test_id)?.subject;
      if(!subject||a.percentage==null||!Number.isFinite(Number(a.percentage)))continue;
      const bucket=buckets.get(subject)||{sum:0,count:0};
      bucket.sum+=Math.max(0,Math.min(100,Number(a.percentage)));bucket.count++;buckets.set(subject,bucket);
    }
    return Array.from(buckets,([subject,b])=>({subject,score:Math.round(b.sum/b.count),count:b.count})).sort((a,b)=>a.score-b.score||a.subject.localeCompare(b.subject));
  },[attempts,tests]);
  const progressAverage=learningProgress.length?Math.round(learningProgress.reduce((sum,row)=>sum+Math.max(0,Math.min(100,Number(row.progress_percent)||0)),0)/learningProgress.length):null;
  const en=language==='en';
  const nextSmartAction = inProgress.length > 0
    ? { title: 'अपना अधूरा टेस्ट पूरा करें', detail: 'आपका एक टेस्ट अभी जारी है। उसी टेस्ट को खोलकर आगे बढ़ें।', href: `${import.meta.env.BASE_URL}online-tests/?testId=${encodeURIComponent(inProgress[0].test_id)}`, label: 'टेस्ट जारी रखें', icon: PlayCircle }
    : weakestProgress
      ? { title: 'कम प्रगति वाले अध्याय का रिवीजन करें', detail: `${weakestProgress.chapter_title} में आपकी प्रगति ${weakestProgress.progress_percent}% है। इसे पूरा करने का लक्ष्य रखें।`, href: `${import.meta.env.BASE_URL}study-materials/`, label: 'अध्ययन सामग्री खोलें', icon: BookOpen }
      : available.length > completed.length
        ? { title: 'अगला अभ्यास टेस्ट दें', detail: 'अपनी कक्षा या लक्षित परीक्षा के प्रकाशित टेस्ट में से एक नया टेस्ट चुनें।', href: `${import.meta.env.BASE_URL}online-tests/`, label: 'टेस्ट चुनें', icon: ClipboardCheck }
        : latestCompleted
          ? { title: 'अपना पिछला परिणाम देखें', detail: `पिछले टेस्ट में आपका स्कोर ${latestCompleted.percentage ?? 0}% रहा। अपनी प्रगति देखें।`, href: `${import.meta.env.BASE_URL}results/`, label: 'परिणाम देखें', icon: Trophy }
          : { title: 'अपनी पढ़ाई शुरू करें', detail: 'अध्ययन सामग्री और प्रकाशित टेस्ट से शुरुआत करें।', href: `${import.meta.env.BASE_URL}study-materials/`, label: 'पढ़ाई शुरू करें', icon: BookOpen };

  const attemptByTest = useMemo(() => {
    const latest = new Map<string, TestAttempt>();
    attempts.forEach((attempt) => {
      if (!latest.has(attempt.test_id)) latest.set(attempt.test_id, attempt);
    });
    return latest;
  }, [attempts]);

  return <section data-student-workspace="true" data-student-mode={night?'night':'day'} className="min-w-0 space-y-3 rounded-2xl p-2 sm:p-4" style={{'--student-nav':theme.nav,'--student-end':theme.end,'--student-accent':theme.accent,'--student-second':theme.second,'--student-hot':theme.hot,'--student-wash':theme.wash,'--student-night-accent':nightAccents[themeIndex],backgroundColor:night?'#0f172a':theme.surface,color:night?'#e2e8f0':undefined,colorScheme:night?'dark':'light'} as React.CSSProperties} aria-label="Student dashboard">
    <style>{`
      [data-student-workspace] .student-hero{background:radial-gradient(ellipse at 85% 0%,#ffffff22,transparent 50%),linear-gradient(115deg,var(--student-nav),var(--student-end));}
      [data-student-workspace] .student-nav-active{color:var(--student-accent);background:var(--student-wash);box-shadow:inset 0 -3px var(--student-accent);}
      [data-student-workspace] .student-accent{color:var(--student-accent)}
      [data-student-workspace] .student-action{background:linear-gradient(110deg,var(--student-nav),var(--student-accent));color:white;}
      [data-student-workspace] .student-action:hover{filter:brightness(1.12)}
      [data-student-workspace] .student-pane{border-top:2px solid var(--student-accent);background:#fff;padding:clamp(.65rem,2vw,1.1rem);min-width:0;}
      [data-student-workspace] .student-meter{background:linear-gradient(90deg,var(--student-accent),var(--student-second));}
      [data-student-workspace] .student-pane h4{color:var(--student-nav)}
      [data-student-workspace] .student-pane a.text-sky-800{color:var(--student-accent)}
      [data-student-workspace] :is(button,a,select,input):focus-visible{outline:2px solid var(--student-accent);outline-offset:2px;}
      [data-student-workspace] .student-hero :is(button,select):focus-visible{outline-color:#fff;}
      [data-student-workspace] :is(h3,h4,h5,dd){overflow-wrap:anywhere}
      [data-student-workspace] select{max-width:100%}
      [data-student-workspace] .student-toolbar{min-width:0}
      @media(max-width:639px){
        [data-student-workspace] .student-toolbar{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,.65fr) auto auto;gap:.375rem;width:100%}
        [data-student-workspace] .student-toolbar select{width:100%;max-width:none;min-width:0;min-height:40px;text-overflow:ellipsis}
        [data-student-workspace] .student-nav-active{box-shadow:inset 0 -2px var(--student-accent)}
        [data-student-workspace] .student-pane{padding:.625rem}
        [data-student-workspace] .student-test-search{min-width:0;flex-basis:100%}
        [data-student-workspace] .student-test-filter{min-width:0;max-width:100%;flex:1}
        [data-student-workspace] .student-test-filter select{width:100%;min-height:40px}
      }
      @media(max-width:359px){
        [data-student-workspace] .student-toolbar{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
        [data-student-workspace] .student-toolbar button{width:100%}
        [data-student-workspace] .student-progress-ring{width:4.75rem;height:4.75rem}
      }
      [data-student-mode="night"] .student-pane{background:#111827;border-top-color:var(--student-night-accent)}
      [data-student-mode="night"] .student-pane h4,[data-student-mode="night"] .student-pane a.text-sky-800,[data-student-mode="night"] .student-accent{color:var(--student-night-accent)}
      [data-student-mode="night"] .student-nav-active{background:#263349;color:var(--student-night-accent);box-shadow:inset 0 -3px var(--student-night-accent)}
      [data-student-mode="night"] :is(.bg-white,.bg-slate-50,.bg-slate-100,.bg-slate-200){background-color:#1e293b}
      [data-student-mode="night"] :is(.bg-indigo-50,.bg-indigo-100,.bg-sky-50,.bg-violet-50,.bg-teal-50,.bg-emerald-50,.bg-amber-50,.bg-rose-50,[class*="bg-indigo-50/"],[class="bg-[#effcf3]"],[class~="bg-[#effcf3]"]){background-color:#233148}
      [data-student-mode="night"] :is(.from-indigo-50,.from-sky-50,.to-sky-50,.to-indigo-50){background-image:none;background-color:#1e293b}
      [data-student-mode="night"] :is(.text-slate-900,.text-slate-800,.text-slate-700){color:#f1f5f9}
      [data-student-mode="night"] :is(.text-slate-600,.text-slate-500,.text-slate-400){color:#cbd5e1}
      [data-student-mode="night"] :is(.text-indigo-700,.text-indigo-800,.text-indigo-900,.text-violet-700,.text-sky-700,.text-sky-800,.text-sky-900){color:var(--student-night-accent)}
      [data-student-mode="night"] :is(.text-emerald-700,.text-emerald-800,.text-teal-800,.text-teal-900,[class~="text-[#075e36]"]){color:#86efac}
      [data-student-mode="night"] :is(.text-amber-700,.text-amber-800,.text-amber-900){color:#fde68a}
      [data-student-mode="night"] :is(.text-rose-700,.text-rose-800,.text-rose-900){color:#fda4af}
      [data-student-mode="night"] :is(.border-slate-100,.border-slate-200,.border-slate-300,.border-indigo-100,.border-indigo-200,.border-sky-200,.border-emerald-200,.border-amber-100,.border-rose-100,.border-rose-200){border-color:#475569}
      [data-student-mode="night"] :is(.divide-slate-100,.divide-slate-200)>:not([hidden])~:not([hidden]){border-color:#475569}
      [data-student-mode="night"] :is(input,select,textarea):not([type="checkbox"]):not([type="radio"]){background:#1e293b;color:#f8fafc;border-color:#64748b}
      [data-student-mode="night"] :is(button,a):is([class*="hover:bg-slate-"],[class*="hover:bg-rose-"]):hover{background-color:#334155}
      [data-student-mode="night"] :is(button,a,select,input):focus-visible{outline-color:var(--student-night-accent)}
      [data-student-mode="night"] :is([style*="color: var(--student-accent)"],[style*="color: var(--student-nav)"]):not([style*="background-color: var(--student-accent)"]){color:var(--student-night-accent)!important}

    `}</style>
    <div data-testid={isSchool?'ksol-school-dashboard-header':undefined} className="student-hero relative overflow-hidden rounded-2xl p-3 text-white sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.16em] text-white"><GraduationCap className="h-5 w-5" aria-hidden="true"/> KRISHAN SIR · LEARNING OS</p>
        <div className="student-toolbar flex flex-wrap items-center gap-1.5">
          <label className="sr-only" htmlFor="student-theme">{en?'Dashboard theme':'डैशबोर्ड थीम'}</label>
          <select id="student-theme" value={themeIndex} onChange={e=>selectTheme(Number(e.target.value))} className="max-w-[10rem] rounded-md border border-white/30 bg-white px-2 py-1.5 text-xs font-semibold text-slate-900">{studentThemes.map((item,index)=><option key={item.name} value={index}>{item.name}</option>)}</select>
          <label className="sr-only" htmlFor="student-display-mode">{en?'Display mode':'प्रदर्शन मोड'}</label><select id="student-display-mode" value={displayMode} onChange={e=>changeDisplayMode(e.target.value as StudentDisplayMode)} className="max-w-[7rem] rounded-md border border-white/30 bg-white px-2 py-1.5 text-xs font-semibold text-slate-900"><option value="day">{en?'Day':'दिन'}</option><option value="night">{en?'Night':'रात'}</option><option value="system">{en?'System':'सिस्टम'}</option></select>
          <button type="button" aria-label={(en?'Notifications':'सूचनाएँ')+(helpdeskUnread?` · ${helpdeskUnread} unread updates`:"")} onClick={()=>choosePanel('updates')} className="relative grid min-h-10 min-w-10 place-items-center rounded-lg bg-white/15"><Bell className="h-5 w-5" aria-hidden="true"/>{helpdeskUnread!==null&&helpdeskUnread>0&&<span className="absolute -right-1 -top-1 rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">{helpdeskUnread>99?"99+":helpdeskUnread}</span>}</button>
          <button type="button" aria-label={en?'Account settings':'खाता सेटिंग्स'} aria-controls="ksol-account-settings" aria-expanded={settingsOpen} onClick={()=>setSettingsOpen(v=>!v)} className="grid min-h-10 min-w-10 place-items-center rounded-lg bg-white/15"><Settings className="h-5 w-5" aria-hidden="true"/></button>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] font-semibold text-white/90" role="status">
       <span>{appearanceStatus==='loading'?(en?'Checking cloud appearance…':'क्लाउड थीम जाँच जारी…'):appearanceStatus==='saving'?(en?'Saving appearance…':'थीम सेव हो रही है…'):appearanceStatus==='saved'?(en?'Latest cloud preference confirmed':'नवीनतम क्लाउड सेटिंग सत्यापित'):appearanceStatus==='ready'?(en?'Cloud sync ready — save your choices':'क्लाउड सिंक तैयार — अपनी पसंद सेव करें'):appearanceStatus==='error'?(en?'Cloud sync unconfirmed; retry to save':'क्लाउड सिंक की पुष्टि नहीं हुई; फिर सेव करें'):(en?'Browser appearance only':'केवल ब्राउज़र की थीम')}</span>
       {appearanceEligible&&(appearanceStatus==='ready'||appearanceStatus==='error')&&<button type="button" onClick={()=>{saveAppearance('theme',String(themeIndex));saveAppearance('mode',displayMode);}} className="rounded border border-white/40 px-2 py-1">{en?'Sync choices':'पसंद सिंक करें'}</button>}
      </div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-xl font-extrabold leading-tight sm:text-3xl">{en?'Welcome, ':'नमस्ते, '}{profile?.student_name||(en?'Student':'विद्यार्थी')}</h3>
          <p className="mt-1 text-xs text-white/90">{en?'Your personal learning workspace':'आपका व्यक्तिगत डिजिटल अध्ययन केंद्र'}</p>
          {profile&&<p className="mt-2 break-words text-xs font-semibold text-white/90">{isSchool?(en?'Class ':'कक्षा ')+(profile.class_level||'—'):profile.target_exam?examTargetLabel(profile.target_exam):(profile.course||profile.learning_interest||profile.learner_type)}{!isSchool&&profile.additional_target_exams?.length?' · '+profile.additional_target_exams.map(examTargetLabel).join(' · '):''}</p>}
          {profile&&!isSchool&&<p className="mt-1 break-words text-xs text-white/90">{[profile.institution_name,profile.locality_name,profile.district,profile.state].filter(Boolean).join(' · ')}</p>}
        </div>
        <div className="student-progress-ring relative grid h-24 w-24 shrink-0 place-items-center sm:h-28 sm:w-28" aria-label={en?'Average recorded chapter progress':'दर्ज अध्यायों की औसत प्रगति'}>
          <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden="true"><circle cx="50" cy="50" r="44" stroke="white" strokeOpacity=".18" strokeDasharray="2 4" fill="none"/><circle cx="50" cy="50" r="37" stroke="white" strokeOpacity=".2" strokeWidth="8" fill="none"/>{!loading&&!error&&progressAverage!==null&&<circle cx="50" cy="50" r="37" stroke="#ffffff" strokeWidth="8" strokeLinecap="round" strokeDasharray={String(progressAverage*2.325)+' 232.5'} transform="rotate(-90 50 50)" fill="none"/>}</svg>
          <div className="z-10 text-center"><p className="text-xl font-extrabold">{loading||error||progressAverage===null?'—':progressAverage+'%'}</p><p className="text-[9px] font-semibold text-white/90">{en?'Study progress':'अध्ययन प्रगति'}</p></div>
        </div>
      </div>
    </div>
    <nav aria-label={en?'Student navigation':'विद्यार्थी नेविगेशन'} className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-white p-1 sm:grid-cols-6">{[...schoolTabs,{id:'profile',icon:UserRound,en:'Profile',hi:'प्रोफाइल'} as const].map(item=><button type="button" key={item.id} aria-current={schoolTab===item.id?'page':undefined} onClick={()=>choosePanel(item.id)} className={'flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-0.5 py-1.5 text-[11px] font-semibold leading-tight '+(schoolTab===item.id?'student-nav-active':'text-slate-700 hover:bg-slate-100')}><item.icon className="h-5 w-5 shrink-0" aria-hidden="true"/>{en?item.en:item.hi}</button>)}</nav>
    {schoolTab==='profile'&&profile&&profile.user_id===ownerId&&<section className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4" aria-label={language==='en'?'My profile':'मेरी प्रोफाइल'}><div className="mb-3 flex items-center gap-2"><UserRound className="h-5 w-5 text-teal-800"/><h4 className="font-bold text-slate-900">{language==='en'?'My Profile':'मेरी प्रोफाइल'}</h4></div><dl className="divide-y divide-slate-100 text-sm">{[
      [language==='en'?'Full name':'पूरा नाम',profile.student_name],
      [language==='en'?'Learning category':'अध्ययन श्रेणी',isSchool?(language==='en'?'School student':'स्कूली विद्यार्थी'):profile.learner_type],
      ...(isSchool?[[language==='en'?'Class':'कक्षा',profile.class_level],[language==='en'?'School':'विद्यालय',profile.school_name],[language==='en'?'Board':'बोर्ड',profile.education_board],[language==='en'?'Roll number':'रोल नंबर',profile.roll_no]]:[]),
      [language==='en'?'State':'राज्य',profile.state],[language==='en'?'District':'जिला',profile.district],
      [language==='en'?'Google verification':'Google सत्यापन',hasVerifiedGoogle(user)?(language==='en'?'Verified':'सत्यापित'):(language==='en'?'Not verified':'सत्यापित नहीं')]
      ].map(([label,value])=><div key={label} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2 py-2"><dt className="text-slate-500">{label}</dt><dd className="break-words font-semibold text-slate-900">{value||'—'}</dd></div>)}</dl>{!isSchool&&<button type="button" onClick={()=>choosePanel('overview')} className="mt-3 rounded-lg border px-3 py-2 text-sm">{language==='en'?'Back to dashboard':'डैशबोर्ड पर वापस'}</button>}</section>}
    {settingsOpen&&<section id="ksol-account-settings" aria-label={language==='en'?'Account settings':'खाता सेटिंग्स'} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="flex items-center justify-between gap-2"><h4 className="flex items-center gap-2 font-bold text-slate-900"><Settings className="h-4 w-4 text-teal-800" aria-hidden="true"/>{language==='en'?'Account Settings':'खाता सेटिंग्स'}</h4><button type="button" onClick={()=>setSettingsOpen(false)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold">{language==='en'?'Close':'बंद करें'}</button></div>
      {!isAdmin&&profile?.approval_status==='approved'&&profile.account_status==='active'&&!profile.deleted_at&&hasVerifiedGoogle(user)&&user?.email_confirmed_at&&user?.email&&!user.email.toLowerCase().endsWith('@login.krishansir.online')&&import.meta.env.VITE_GOOGLE_STUDENT_REGISTRATION_ENABLED==='true'&&<section className="space-y-2 rounded-xl border border-teal-200 bg-white p-3">
        <h5 className="font-bold text-slate-900">{en?'Login & security':'लॉगिन और सुरक्षा'}</h5>
        <p className="break-all text-sm text-slate-600">{user.email}</p>
        <p className="text-xs text-slate-600">{en?'Create or change your independent KSOL password after Google sign-in. Your Google password is not affected.':'Google लॉगिन के बाद अपना अलग KSOL पासवर्ड बनाएँ या बदलें। Google पासवर्ड पर कोई प्रभाव नहीं पड़ेगा।'}</p>
        <button type="button" disabled={passwordSetupBusy} onClick={()=>void openPasswordSetup()} className="rounded-lg bg-teal-800 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">{passwordSetupBusy?(en?'Opening Google…':'Google खुल रहा है…'):(en?'Set or change website password':'वेबसाइट पासवर्ड बनाएँ या बदलें')}</button>
        {passwordSetupError&&<p role="alert" className="text-xs text-rose-700">{passwordSetupError}</p>}
      </section>}
      {!isAdmin&&user&&profile?.user_id===user.id&&profile.approval_status==='approved'&&profile.account_status==='active'&&!profile.deleted_at&&<RegistrationContactSettings key={user.id} owner={user.id} school={!profile.learner_type||profile.learner_type==='school'} en={en}/>}
      {!contact&&!consentPrompt&&!contactMessage&&<div className="rounded-xl border border-slate-200 bg-white p-3"><h5 className="text-sm font-semibold text-slate-900">{language==='en'?'WhatsApp update preferences':'WhatsApp अपडेट की सहमति'}</h5><p className="mt-1 text-xs text-slate-600">{language==='en'?'No active WhatsApp preference is shown. Educational contact settings are separate.':'कोई सक्रिय WhatsApp सहमति प्रदर्शित नहीं है। शैक्षणिक संपर्क अलग है।'}</p></div>}
    {consentPrompt&&!contact&&<section className="space-y-3 rounded-xl border border-emerald-200 bg-[#effcf3] p-4" aria-label={language==='en'?'Optional WhatsApp updates':'वैकल्पिक WhatsApp अपडेट'}>
      <div className="flex items-start gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#128c7e] text-white" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" className="h-7 w-7"><path d="M4 20l1.1-4.1A8.8 8.8 0 1 1 8.2 19L4 20Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/><path d="M8.2 7.9c.3-.3.8-.2 1 .2l1 2.1c.1.3 0 .5-.5 1 .7 1.4 1.6 2.3 3.2 2.9.4-.5.7-.9 1-.8l2.1 1c.4.2.4.6.2 1-.6 1.1-1.5 1.3-2.6 1-3.4-1-6.2-3.8-6.4-6.6 0-.8.3-1.4 1-1.8Z" fill="currentColor"/></svg></span><div><h4 className="font-bold text-[#075e36]">{language==='en'?'WhatsApp Study Group Updates':'WhatsApp अध्ययन समूह अपडेट'}</h4><p className="text-xs text-slate-700">{language==='en'?'Optional. Your Google verification and access are unchanged.':'वैकल्पिक। Google सत्यापन और डैशबोर्ड की सुविधा यथावत है।'}</p></div></div>
      {consentForm&&<><p className="text-xs text-slate-700">{language==='en'?'An adult learner or parent/guardian may enter their own number. Do not enter a child’s number. Group members may see numbers; joining is separate and optional.':'वयस्क विद्यार्थी या अभिभावक अपना नंबर दर्ज करें। बच्चे का नंबर न दें। समूह में नंबर दिख सकते हैं; जुड़ना अलग और वैकल्पिक है।'}</p><div className="grid gap-2 sm:grid-cols-2"><label className="text-sm font-semibold">{language==='en'?'Contact owner':'नंबर का स्वामी'}<select disabled={contactBusy} value={consentKind} onChange={e=>{setConsentKind(e.target.value as typeof consentKind);setConsentAccepted(false);}} className="mt-1 block w-full rounded-lg border border-emerald-200 bg-white p-2"><option value="">{language==='en'?'Choose owner':'चुनें'}</option><option value="guardian">{language==='en'?'Parent / guardian':'अभिभावक'}</option>{!schoolContact&&<option value="adult_self">{language==='en'?'My own number (18+)':'मेरा नंबर (18+)'}</option>}</select></label><label className="text-sm font-semibold">{language==='en'?'Adult number (+91)':'वयस्क का नंबर (+91)'}<input type="tel" disabled={contactBusy} inputMode="numeric" autoComplete="off" maxLength={10} value={consentMobile} onChange={e=>{setConsentMobile(e.target.value.replace(/\D/g,'').slice(0,10));setConsentAccepted(false);}} className="mt-1 block w-full rounded-lg border border-emerald-200 bg-white p-2 text-base" placeholder="10 digits"/></label></div><label className="flex items-start gap-2 text-sm"><input type="checkbox" disabled={contactBusy} checked={consentAccepted} onChange={e=>setConsentAccepted(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-700"/>{language==='en'?'I am the adult owner of this number and consent to educational WhatsApp invitations.':'मैं इस नंबर का वयस्क स्वामी हूँ और शैक्षणिक WhatsApp आमंत्रण की सहमति देता/देती हूँ।'}</label></>}
      <div className="flex flex-wrap gap-2">{consentForm?<button type="button" disabled={contactBusy||!consentValid} onClick={()=>void finishConsentPrompt(true)} className="rounded-lg bg-teal-800 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">{language==='en'?'Save consent':'सहमति सेव करें'}</button>:<button type="button" disabled={contactBusy} onClick={()=>setConsentForm(true)} className="rounded-lg border border-emerald-300 bg-white px-3 py-2 text-sm font-semibold text-teal-800">{language==='en'?'Manage optional consent':'वैकल्पिक सहमति'}</button>}<button type="button" disabled={contactBusy} onClick={()=>void finishConsentPrompt(false)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700">{language==='en'?'No thanks':'नहीं, धन्यवाद'}</button></div>
      {consentError&&<p role="alert" className="text-xs text-rose-800">{consentError}</p>}
    </section>}
    {(contact||contactMessage)&&<section className="rounded-xl border border-slate-200 bg-white p-4 space-y-2"><h4 className="font-bold text-slate-900">{language==='en'?'WhatsApp update preferences':'WhatsApp अपडेट की सहमति'}</h4>{contact&&<div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-slate-600">{contact.masked_mobile} · {contact.contact_kind==='guardian'?(language==='en'?'Guardian':'अभिभावक'):(language==='en'?'Adult contact':'वयस्क संपर्क')}</p><button type="button" disabled={contactBusy} onClick={()=>void withdrawContact()} className="rounded-lg border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-800">{contactBusy?(language==='en'?'Removing…':'हटा रहे हैं…'):(language==='en'?'Withdraw consent':'सहमति वापस लें')}</button></div>}{contact?.opted_in&&invitationTopics.length>0&&<div className="rounded-lg border border-teal-100 bg-teal-50 p-3"><p className="text-sm font-bold text-teal-900">{language==='en'?'Educational invitations available':'शैक्षणिक आमंत्रण उपलब्ध हैं'}</p><div className="mt-2 flex flex-wrap gap-1.5">{invitationTopics.map(scope=><span key={scope} className="rounded-md bg-white px-2 py-1 text-xs font-medium text-teal-900">{scope.startsWith('class:')?(language==='en'?'Class ':'कक्षा ')+scope.slice(6):scope.startsWith('exam:')?scope.slice(5):scope==='higher'?(language==='en'?'College / University':'कॉलेज / विश्वविद्यालय'):(language==='en'?'General learning':'सामान्य अध्ययन')}</span>)}</div><p className="mt-2 text-xs leading-relaxed text-slate-700">{language==='en'?'An adult learner or parent/guardian may contact school support for an invitation after independent verification. Joining is optional; group members may see contact numbers.':'वयस्क विद्यार्थी या अभिभावक अलग सत्यापन के बाद सहायता केंद्र से आमंत्रण प्राप्त कर सकते हैं। जुड़ना वैकल्पिक है; समूह में नंबर दिखाई दे सकते हैं।'}</p></div>}{contactMessage&&<p role="status" className="text-sm text-slate-700">{contactMessage}</p>}</section>}
    </section>}
    {profile?.learner_type==='competitive'&&profile.approval_status==='approved'&&profile.account_status==='active'&&!profile.deleted_at&&<section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3" aria-label={language==='en'?'My exam preferences':'मेरी लक्षित परीक्षाएँ'}>
      <div className="flex flex-wrap items-center justify-between gap-2"><div><h4 className="font-bold text-slate-900">{language==='en'?'My Target Exams':'मेरी लक्षित परीक्षाएँ'}</h4><p className="text-xs text-slate-600">{language==='en'?'Add or remove exams without changing your account.':'खाता बदले बिना परीक्षाएँ जोड़ें या हटाएँ।'}</p></div>{!examEditor&&<button type="button" onClick={openExamEditor} className="rounded-lg border border-teal-700 px-3 py-2 text-sm font-bold text-teal-800">{language==='en'?'Edit Target Exams':'परीक्षाएँ बदलें'}</button>}</div>
      {!examEditor?<div className="flex flex-wrap gap-1.5">{[profile.target_exam,...(profile.additional_target_exams||[])].filter(Boolean).map((x,i)=><span key={String(x)} className="rounded-lg bg-teal-50 px-2.5 py-1.5 text-xs font-semibold text-teal-900">{examTargetLabel(String(x))}{i===0?' · '+(language==='en'?'Primary':'मुख्य'):''}</span>)}</div>:<>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">{examOptions.map(x=><label key={x} className={'flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-semibold text-slate-900 '+(examEditor.choices.includes(x)?'border-teal-600 bg-teal-50':'border-slate-200')}><input type="checkbox" disabled={examBusy} className="h-4 w-4 shrink-0 accent-teal-800" checked={examEditor.choices.includes(x)} onChange={e=>setExamEditor(current=>current?{...current,choices:e.target.checked?(current.choices.length<11?[...current.choices,x]:current.choices):current.choices.filter(item=>item!==x)}:null)}/>{examTargetLabel(x)}{!activeTargets.includes(x)&&<span className="text-[10px] text-slate-500">Existing</span>}</label>)}</div>
      <label className="block text-sm font-semibold text-slate-700">{language==='en'?'Primary exam':'मुख्य परीक्षा'}<select disabled={examBusy||!examEditor.choices.length} value={examEditor.choices[0]||''} onChange={e=>setExamEditor(current=>current?{...current,choices:[e.target.value,...current.choices.filter(x=>x!==e.target.value)]}:null)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base">{!examEditor.choices.length&&<option value="">—</option>}{examEditor.choices.map(x=><option key={x} value={x}>{examTargetLabel(x)}</option>)}</select></label>
      <div className="flex items-center justify-between gap-2"><span className="text-xs text-slate-600">{examEditor.choices.length} {language==='en'?'selected':'चयनित'}</span><div className="flex gap-2"><button type="button" disabled={examBusy} onClick={()=>{setExamEditor(null);setExamMessage('');}} className="rounded-lg border px-3 py-2 text-sm font-semibold">{language==='en'?'Cancel':'रद्द करें'}</button><button type="button" disabled={examBusy||!examEditor.choices.length} onClick={()=>void saveExamTargets()} className="rounded-lg bg-teal-800 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{examBusy?(language==='en'?'Saving…':'सेव हो रहा है…'):(language==='en'?'Save Exams':'परीक्षाएँ सेव करें')}</button></div></div></>}
      {examMessage&&<p role={examError?'alert':'status'} className={'text-sm '+(examError?'text-rose-800':'text-teal-800')}>{examMessage}</p>}
    </section>}
    {regionEligible&&(!isSchool||settingsOpen||schoolTab==='profile')&&<section className="space-y-2 rounded-xl border border-sky-200 bg-white p-3" aria-label={language==='en'?'Optional regional details':'वैकल्पिक क्षेत्रीय विवरण'}>
      <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><MapPin className="h-5 w-5 text-teal-800"/><div><h4 className="text-sm font-bold text-slate-900">{language==='en'?'State and district':'राज्य और जिला'}</h4><p className="text-xs text-slate-600">{[profile?.state,profile?.district].filter(Boolean).join(' · ')||(language==='en'?'Not provided (optional)':'दर्ज नहीं (वैकल्पिक)')}</p></div></div>{!regionEditor&&<button type="button" onClick={openRegionEditor} className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-bold text-sky-800">{language==='en'?'Edit regional details':'क्षेत्रीय विवरण बदलें'}</button>}</div>
      {regionEditor&&<><p className="text-xs text-slate-600">{language==='en'?'Optional. Choose only your state and district, not your address. Clear both fields to remove these details.':'वैकल्पिक। केवल राज्य और जिला चुनें, पूरा पता नहीं। विवरण हटाने के लिए दोनों खाली रखें।'}</p><div className="grid gap-2 sm:grid-cols-2">
      <label className="text-sm font-semibold">{language==='en'?'State / UT':'राज्य / केंद्रशासित प्रदेश'}<select disabled={regionBusy} value={regionEditor.state} onChange={e=>setRegionEditor({...regionEditor,state:e.target.value,district:'',other:false})} className="mt-1 block w-full rounded-lg border border-sky-200 bg-white p-2 text-base"><option value="">{language==='en'?'Select state':'राज्य चुनें'}</option>{Object.keys(indiaDistricts).map(x=><option key={x}>{x}</option>)}</select></label>
      <label className="text-sm font-semibold">{language==='en'?'District':'जिला'}<select disabled={regionBusy||!regionEditor.state} value={regionEditor.other?'__other':regionEditor.district} onChange={e=>setRegionEditor({...regionEditor,district:e.target.value==='__other'?'':e.target.value,other:e.target.value==='__other'})} className="mt-1 block w-full rounded-lg border border-sky-200 bg-white p-2 text-base"><option value="">{language==='en'?'Select district':'जिला चुनें'}</option>{(indiaDistricts[regionEditor.state]||[]).map(x=><option key={x}>{x}</option>)}<option value="__other">{language==='en'?'Other / not listed':'अन्य / सूची में नहीं'}</option></select>{regionEditor.other&&<input disabled={regionBusy||!regionEditor.state} value={regionEditor.district} onChange={e=>setRegionEditor({...regionEditor,district:e.target.value})} maxLength={80} className="mt-1 block w-full rounded-lg border border-sky-200 bg-white p-2 text-base" placeholder={language==='en'?'District name only':'केवल जिले का नाम'}/>}</label></div><div className="flex gap-2"><button type="button" disabled={regionBusy||!regionValid} onClick={()=>void saveRegion()} className="rounded-lg bg-teal-800 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">{language==='en'?'Save':'सेव करें'}</button><button type="button" disabled={regionBusy} onClick={()=>{setRegionEditor(null);setRegionMessage('');}} className="rounded-lg border px-3 py-2 text-sm">{language==='en'?'Cancel':'रद्द करें'}</button></div></>}
      {regionMessage&&<p role={regionError?'alert':'status'} className={'text-xs '+(regionError?'text-rose-700':'text-teal-800')}>{regionMessage}</p>}
    </section>}
    {profileLoading && <p role="status" className="sr-only">प्रोफाइल लोड हो रही है…</p>}
    {!profile && !profileLoading && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">विद्यार्थी प्रोफाइल उपलब्ध नहीं है। Admin से संपर्क करें।</p>}
    <div className={schoolTab!=='overview'?'hidden':'student-pane space-y-3'}>
      {schoolTab==='overview'&&!loading&&!error&&<StudentAchievements en={en} attempts={attempts} progress={learningProgress} progressAvailable={progressAvailable}/>}
    {error&&<p role="alert" className="rounded-lg bg-rose-50 p-3 text-xs text-rose-800">{error} <button type="button" onClick={()=>void loadDashboard()} disabled={loading} className="font-bold underline">{en?'Retry':'फिर प्रयास करें'}</button></p>}
    <div className="grid grid-cols-2 divide-x-0 gap-1 border-b border-slate-200 pb-3 sm:grid-cols-4 sm:divide-x sm:divide-slate-200">
      {[
        {label:'उपलब्ध टेस्ट',value:available.length,icon:BookOpen,tone:'text-sky-700 bg-sky-50'},
        {label:'मेरी श्रेणी के पूर्ण टेस्ट',value:completed.length,icon:ClipboardCheck,tone:'text-emerald-700 bg-emerald-50'},
        {label:'जारी टेस्ट',value:inProgress.length,icon:RefreshCw,tone:'text-amber-700 bg-amber-50'},
        {label:'मेरी श्रेणी का औसत',value:completed.length?average+'%':'—',icon:Trophy,tone:'text-violet-700 bg-violet-50'}
      ].map(item => <div key={item.label} className="min-w-0 px-2 py-1"><div className={'mb-1.5 flex h-8 w-8 items-center justify-center rounded-lg '+item.tone}><item.icon className="h-5 w-5"/></div><p className="text-2xl font-extrabold" style={{color:item.icon===Trophy?theme.hot:item.icon===ClipboardCheck?theme.second:theme.accent}}>{loading||error?"—":item.value}</p><p className="mt-1 text-xs font-medium text-slate-500">{item.label}</p></div>)}
    </div>
    <section className="border-b border-slate-200 pb-3" aria-labelledby="student-skill-heading">
      <div className="mb-3 flex items-center justify-between gap-2"><div><p className="student-accent text-[10px] font-bold uppercase tracking-widest">PERFORMANCE INTELLIGENCE</p><h4 id="student-skill-heading" className="font-extrabold text-slate-900">{en?'Skill Galaxy':'विषयवार प्रदर्शन'}</h4><p className="text-xs text-slate-600">{en?'Average scores from your submitted tests':'आपके जमा किए गए टेस्टों का विषयवार औसत'}</p></div><button type="button" onClick={()=>choosePanel('results')} className="student-accent text-xs font-bold">{en?'Results':'परिणाम'} →</button></div>
      {loading?<p role="status" className="sr-only">{en?'Loading performance':'प्रदर्शन लोड हो रहा है'}</p>:error?<p className="text-xs text-slate-600">{en?'Performance unavailable. Please retry.':'प्रदर्शन उपलब्ध नहीं है। पुनः प्रयास करें।'}</p>:subjectPerformance.length===0?<p className="rounded-lg border border-dashed border-slate-200 p-3 text-sm text-slate-600">{en?'Complete a test to see your subject performance.':'विषयवार प्रदर्शन देखने के लिए टेस्ट पूरा करें।'}</p>:<div className="grid gap-3 sm:grid-cols-2">{subjectPerformance.map(item=><div key={item.subject} className="min-w-0"><div className="flex items-baseline justify-between gap-2"><span className="break-words text-xs font-semibold text-slate-800">{item.subject} <span className="font-normal text-slate-500">· {item.count}</span></span><strong className="student-accent shrink-0 text-sm">{item.score}%</strong></div><div role="progressbar" aria-label={item.subject} aria-valuemin={0} aria-valuemax={100} aria-valuenow={item.score} className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className="student-meter h-full rounded-full" style={{width:item.score+'%'}}/></div></div>)}</div>}
    </section>
    <section className="border-b border-slate-200 pb-3" aria-labelledby="smart-actions-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-100 text-indigo-800"><Sparkles className="h-5 w-5"/></span>
          <div><p className="text-[10px] font-extrabold uppercase tracking-[.16em] text-indigo-700">SMART ACTIONS</p><h4 id="smart-actions-heading" className="text-lg font-extrabold text-slate-900">आपका अगला बेहतर कदम</h4></div>
        </div>
        <span className="rounded-full border border-indigo-100 bg-white px-3 py-1 text-[10px] font-bold text-indigo-700">आपकी वास्तविक प्रगति पर आधारित</span>
      </div>
      <div className="mt-3 border-l-4 bg-slate-50 p-3" style={{borderColor:theme.accent}}>
        <div className="flex items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-sky-50 text-sky-800"><nextSmartAction.icon className="h-5 w-5"/></span>
          <div className="min-w-0 flex-1"><h5 className="font-extrabold text-slate-900">{nextSmartAction.title}</h5><p className="mt-1 text-sm leading-6 text-slate-600">{nextSmartAction.detail}</p>
            <a href={nextSmartAction.href} className="student-action mt-3 inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold">{nextSmartAction.label}<ArrowRight className="h-4 w-4"/></a>
          </div>
        </div>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <a href={`${import.meta.env.BASE_URL}online-tests/`} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 text-xs font-bold text-slate-700 hover:border-sky-300"><Target className="h-4 w-4 text-sky-700"/>अभ्यास टेस्ट</a>
        <a href={`${import.meta.env.BASE_URL}study-materials/`} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 text-xs font-bold text-slate-700 hover:border-sky-300"><Bookmark className="h-4 w-4 text-sky-700"/>अध्ययन सामग्री</a>
        <a href={`${import.meta.env.BASE_URL}results/`} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 text-xs font-bold text-slate-700 hover:border-sky-300"><Brain className="h-4 w-4 text-sky-700"/>मेरे परिणाम</a>
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-[10px] text-slate-500"><CalendarCheck className="h-3.5 w-3.5"/>सुझाव उपलब्ध टेस्ट, आपके टेस्ट प्रयास और सेव की गई अध्ययन प्रगति से बनता है।</p>
    </section>
</div>
    <div className={schoolTab!=='study'?'hidden':'student-pane space-y-3'}>
    {schoolTab==='study'&&<StudentDailyPlanner ownerId={ownerId} en={en} cloudEnabled={appearanceEligible}/>}
    {schoolTab==='study'&&profile&&!profileLoading&&<section className="space-y-2" aria-label={language==='en'?'Study materials':'अध्ययन सामग्री'}>
      <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="text-lg font-extrabold text-slate-900">{language==='en'?'Study materials for my class':'मेरी कक्षा की अध्ययन सामग्री'}</h4><a href={`${import.meta.env.BASE_URL}study-materials/`} className="text-xs font-bold text-sky-800 hover:underline">{language==='en'?'All study materials':'सभी अध्ययन सामग्री'} ›</a></div>
      <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">{language==='en'?'Browse class':'कक्षा चुनें'}<select value={activeBrowseClass} onChange={e=>setBrowseClass(e.target.value)} className="rounded-lg border border-slate-200 bg-white p-2">{['6','7','8','9','10','11','12'].map(level=><option key={level} value={level}>{language==='en'?'Class ':'कक्षा '}{level}</option>)}</select></label>
      <a className="inline-block text-xs font-bold text-sky-800 hover:underline" href={import.meta.env.BASE_URL+'all-exams/'}>{language==='en'?'Competitive exam resources':'प्रतियोगी परीक्षा की अध्ययन सामग्री'} ›</a>
      <PresentationLibrary key={activeBrowseClass} classLevel={activeBrowseClass} subject="all" search="" language={language} studentOwnerId={ownerId} studentProgress={progressAvailable&&!loading&&!error?learningProgress:null} onProgressSaved={()=>{void getMyLearningProgress().then(rows=>{if(dashboardActive.current){setLearningProgress(rows.filter(row=>row.student_id===ownerId));setProgressAvailable(true);}}).catch(()=>{});}}/>
    </section>}
{schoolTab==='study'&&<StudentProLearningTools classLevel={isSchool?profile?.class_level:undefined}/>}
    {!isSchool&&profile&&<section className="rounded-2xl border bg-white p-4 space-y-3"><h4 className="font-extrabold">{language==='en'?'Your learning resources':'आपके अध्ययन संसाधन'}</h4><p className="text-sm text-slate-600">{language==='en'?'Explore available public resources. Find your published exam-specific tests below.':'उपलब्ध सार्वजनिक अध्ययन संसाधन देखें। अपनी परीक्षा के प्रकाशित ऑनलाइन टेस्ट नीचे देखें।'}</p><div className="flex flex-wrap gap-2">{[['all-exams/','Explore exams','परीक्षाएँ देखें'],['current-affairs/','Current affairs','समसामयिकी'],['constitution/','Constitution','संविधान'],['study-materials/','Study materials','अध्ययन सामग्री']].map(([href,en,hi])=><a key={href} href={import.meta.env.BASE_URL+href} className="rounded-lg bg-sky-50 px-3 py-2 text-sm font-bold text-sky-800">{language==='en'?en:hi}</a>)}</div></section>}
</div>
    <div className={schoolTab!=='tests'?'hidden':'student-pane space-y-3'}>
    <div className="flex items-center justify-between gap-3"><div><h4 className="text-lg font-extrabold text-slate-900">सभी उपलब्ध टेस्ट</h4><p className="text-xs text-slate-500">सभी कक्षाओं और परीक्षाओं के प्रकाशित टेस्ट</p></div><button type="button" onClick={()=>void loadDashboard()} disabled={loading} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-sky-800 disabled:opacity-50">↻ रिफ्रेश</button></div>
    <div className="flex flex-wrap items-center gap-2"><label className="student-test-search min-w-[12rem] flex-1 text-xs font-semibold text-slate-700">{en?'Find a test':'टेस्ट खोजें'}<input type="search" value={testSearch} onChange={e=>setTestSearch(e.target.value)} placeholder={en?'Test, topic or subject':'टेस्ट, विषय या टॉपिक'} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"/></label><label className="student-test-filter text-xs font-semibold text-slate-700">{en?'Category':'श्रेणी'}<select value={testAudience} onChange={e=>setTestAudience(e.target.value as typeof testAudience)} className="mt-1 block rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm"><option value="all">{en?'All':'सभी'}</option><option value="school">{en?'School':'स्कूल'}</option><option value="competitive">{en?'Competitive':'प्रतियोगी'}</option></select></label></div>
    {schoolSubjects.length>0&&<label className="student-test-filter flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-700">{language==='en'?'Subject':'विषय'}<select value={subjectFilter} onChange={e=>setSubjectFilter(e.target.value)} className="min-h-10 flex-1 rounded-lg border border-slate-200 bg-white px-2 text-sm"><option value="all">{language==='en'?'All subjects':'सभी विषय'}</option>{schoolSubjects.map(x=><option key={x} value={x}>{x}</option>)}</select></label>}
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    {loading ? <p role="status" className="sr-only">टेस्ट लोड हो रहे हैं…</p> : error && tests.length === 0 ? <p role="status" className="rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">टेस्ट सूची अभी उपलब्ध नहीं है। ऊपर रिफ्रेश दबाकर फिर प्रयास करें। / Tests unavailable. Please retry.</p> : visibleTests.length === 0 ? <p className="rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-600">{en?'No matching published tests.':'चयन से मेल खाता कोई प्रकाशित टेस्ट नहीं है।'}</p> :
      <div className="divide-y divide-slate-200">{visibleTests.map(test => {
        const attempt=attemptByTest.get(test.id); const title=test.title.hi || test.title.en;
        return <article key={test.id} className="grid min-w-0 gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
          <div className="min-w-0"><div className="flex items-start justify-between gap-2"><span className="rounded-full bg-sky-50 px-2.5 py-1 text-[10px] font-bold text-sky-800">{test.audience_type==='competitive'?examTargetLabel(test.target_exam||'Competitive'):'कक्षा '+test.class_level}</span>{attempt?.status==='submitted' && <span className="text-xs font-bold text-emerald-700">पूर्ण</span>}</div>
          <h5 className="mt-1.5 break-words font-extrabold text-slate-900">{title}</h5><p className="mt-1 text-xs text-slate-500">{test.subject} · {test.question_count} प्रश्न · {test.total_marks} अंक · {test.duration_minutes} मिनट</p></div>
          <div className="flex flex-col justify-center gap-1.5"><button type="button" onClick={() => void bookmarkTest(test,title)} disabled={savingTest===test.id || savedTests.includes(test.id)} className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-2.5 text-xs font-bold text-indigo-800 disabled:opacity-60"><Bookmark className="h-4 w-4"/>{savedTests.includes(test.id) ? 'बुकमार्क सेव है' : savingTest===test.id ? 'सेव हो रहा है…' : 'टेस्ट सेव करें'}</button>
          <a href={`${import.meta.env.BASE_URL}online-tests/?testId=${encodeURIComponent(test.id)}`} className="student-action inline-flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-bold"><PlayCircle className="h-4 w-4"/>{attempt&&inProgress.some(a=>a.id===attempt.id)?'टेस्ट जारी रखें':attempt?.status==='submitted'?'टेस्ट विवरण देखें':attempt?.status==='in_progress'||attempt?.status==='expired'?'टेस्ट की स्थिति देखें':'टेस्ट शुरू करें'}</a></div>
        </article>;
      })}</div>}
    {profile&&<section className="space-y-2"><label className="flex items-center gap-2 text-xs font-semibold text-slate-700">{language==='en'?'Mock series class':'मॉक टेस्ट की कक्षा'}<select value={activeBrowseClass} onChange={e=>setBrowseClass(e.target.value)} className="rounded-lg border border-slate-200 bg-white p-2">{['6','7','8','9','10','11','12'].map(level=><option key={level} value={level}>{language==='en'?'Class ':'कक्षा '}{level}</option>)}</select></label><StudentMockTestSeries classLevel={activeBrowseClass}/></section>}
</div>
    <div className={schoolTab!=='results'?'hidden':'student-pane space-y-3'}>
    {schoolTab==='results'&&<StudentCompleteTestReview/>}
      {<a href={import.meta.env.BASE_URL+'results/'} className="flex items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm font-bold text-sky-900"><span className="flex items-center gap-2"><Trophy className="h-4 w-4"/>{language==='en'?'Results & Report Cards':'परिणाम एवं रिपोर्ट कार्ड'}</span><ArrowRight className="h-4 w-4"/></a>}
    <div><h4 className="mb-3 text-lg font-extrabold text-slate-900">मेरे टेस्ट परिणाम</h4>{loading?<p role="status" className="sr-only">परिणाम लोड हो रहे हैं…</p>:attempts.length===0?<p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">अभी कोई टेस्ट प्रयास उपलब्ध नहीं है।</p>:<div className="space-y-2">{[...attempts].sort((a,b)=>Number(primaryIds.has(b.test_id))-Number(primaryIds.has(a.test_id))).map(attempt=><div key={attempt.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3"><div className="min-w-0"><p className="truncate text-sm font-bold text-slate-800">{tests.find(t=>t.id===attempt.test_id)?.title.hi || attempt.test_id}</p><p className="text-xs text-slate-500">{primaryIds.has(attempt.test_id)?'मेरी श्रेणी':'अन्य श्रेणी'} · {new Date(attempt.started_at).toLocaleDateString('hi-IN')} · प्रयास {attempt.attempt_number}</p></div><div className="shrink-0 text-right"><p className="font-extrabold text-slate-900">{attempt.status==='submitted'?`${attempt.score??0}/${attempt.total_marks??0}`:attempt.status==='in_progress'?'जारी':'समाप्त'}</p><p className="text-[11px] text-slate-500">{attempt.status==='submitted'?`${attempt.percentage??0}%`:attempt.status==='in_progress'?'अधूरा':'समय समाप्त'}</p></div></div>)}</div>}</div>
    <div><div className="mb-3"><h4 className="text-lg font-extrabold text-slate-900">मेरी पढ़ाई की प्रगति</h4><p className="text-xs text-slate-500">अध्याय पढ़ते समय आपकी स्थिति अपने आप सेव होती है।</p></div>{loading?<p role="status" className="sr-only">प्रगति लोड हो रही है…</p>:learningProgress.length===0?<p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">अभी पढ़ाई की प्रगति उपलब्ध नहीं है। अध्ययन सामग्री खोलने पर आपकी प्रगति यहां दिखाई देगी।</p>:<div className="grid gap-3 md:grid-cols-2">{learningProgress.slice(0,6).map(item=><article key={item.id} className="rounded-xl border border-slate-200 bg-white p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="font-bold text-slate-800">{item.chapter_title}</p><p className="mt-1 text-xs text-slate-500">कक्षा {item.class_level} · {item.subject}</p></div><span className="shrink-0 text-sm font-extrabold text-sky-800">{item.progress_percent}%</span></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100"><div className="student-meter h-full rounded-full" style={{width:item.progress_percent+'%'}}/></div><p className="mt-2 text-[11px] text-slate-500">अंतिम बार खोला: {new Date(item.last_opened_at).toLocaleDateString('hi-IN')}</p></article>)}</div>}</div>
</div>
    <div className={schoolTab!=='updates'?'hidden':'student-pane space-y-3'}>
    <StudentNotificationCenter />
</div>
    <div className="border-t border-slate-200 px-2 py-3 text-xs text-slate-600"><Clock3 className="mr-1 inline h-4 w-4"/>आपकी प्रगति और परिणाम आपके सुरक्षित विद्यार्थी खाते से जुड़े हैं।</div>
  </section>;
};
