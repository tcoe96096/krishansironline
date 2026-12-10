import React,{useEffect,useRef,useState} from 'react';
import {Bell,Headphones,Users,Megaphone,RefreshCw,X} from 'lucide-react';
import {requireSupabase} from '../lib/supabase';
type Target='helpdesk'|'students'|'communication';
type Counts={tickets:number|null;pending:number|null;recent:number|null;drafts:number|null};
const empty:Counts={tickets:null,pending:null,recent:null,drafts:null};
export function AdminNotificationBell({demoMode,userId,onNavigate}:{demoMode:boolean;userId?:string;onNavigate:(target:Target)=>void}){
 const [open,setOpen]=useState(false);
 const [counts,setCounts]=useState<Counts>(empty);
 const [busy,setBusy]=useState(false);
 const [checked,setChecked]=useState('');
 const [refresh,setRefresh]=useState(0);
 const root=useRef<HTMLDivElement>(null);
 const trigger=useRef<HTMLButtonElement>(null);
 useEffect(()=>{
  if(!open)return;
  const outside=(event:PointerEvent)=>{if(!root.current?.contains(event.target as Node))setOpen(false);};
  const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'){setOpen(false);trigger.current?.focus();}};
  document.addEventListener('pointerdown',outside);
  document.addEventListener('keydown',escape);
  return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
 },[open]);
 useEffect(()=>{
  if(demoMode||!userId)return;
  let active=true;
  let running=false;
  let controller:AbortController|null=null;
  const load=async()=>{
   if(!active||running||document.visibilityState!=='visible')return;
   running=true;setBusy(true);
   controller=new AbortController();
   const signal=controller.signal;
   const timeout=window.setTimeout(()=>controller?.abort(),12000);
   try{
    const db=requireSupabase();
    const since=new Date(Date.now()-86400000).toISOString();
    const queries=[
     db.from('support_tickets').select('id',{count:'exact',head:true}).in('status',['open','in_progress']).abortSignal(signal),
     db.from('student_profiles').select('user_id',{count:'exact',head:true}).eq('approval_status','pending').neq('account_status','deleted').abortSignal(signal),
     db.from('student_profiles').select('user_id',{count:'exact',head:true}).gte('created_at',since).neq('account_status','deleted').abortSignal(signal),
     db.from('site_notices').select('id',{count:'exact',head:true}).eq('is_published',false).abortSignal(signal),
    ];
    const results=await Promise.allSettled(queries.map(q=>Promise.resolve(q)));
    const count=(i:number)=>{const result=results[i];return result.status==='fulfilled'&&!result.value.error?result.value.count??null:null;};
    if(active){setCounts({tickets:count(0),pending:count(1),recent:count(2),drafts:count(3)});setChecked(new Date().toLocaleTimeString());}
   }catch{if(active)setCounts(empty);}
   finally{window.clearTimeout(timeout);running=false;if(active)setBusy(false);}
  };
  // Optional badge metrics must not compete with the initial dashboard load.
  const startup=window.setTimeout(()=>void load(),refresh>0?0:2000);
  const timer=window.setInterval(()=>void load(),60000);
  const resume=()=>{if(document.visibilityState==='visible')void load();};
  document.addEventListener('visibilitychange',resume);
  return()=>{active=false;controller?.abort();window.clearTimeout(startup);window.clearInterval(timer);document.removeEventListener('visibilitychange',resume);};
 },[demoMode,userId,refresh]);
 const total=(counts.tickets??0)+(counts.pending??0);
 const incomplete=counts.tickets===null||counts.pending===null;
 const rows=[
  {title:'Unresolved support tickets',description:'Open and in-progress Help Desk requests',count:counts.tickets,target:'helpdesk' as const,Icon:Headphones},
  {title:'Pending student approvals',description:'Accounts awaiting approval',count:counts.pending,target:'students' as const,Icon:Users},
  {title:'New registrations',description:'Last 24 hours',count:counts.recent,target:'students' as const,Icon:Users},
  {title:'Unpublished notices',description:'Communication drafts',count:counts.drafts,target:'communication' as const,Icon:Megaphone},
 ];
 return <div ref={root} className="shrink-0 sm:relative">
  <button ref={trigger} type="button" aria-label={total>0?'Notifications: '+total+' known pending items':'Notifications'} aria-expanded={open} aria-controls="admin-notification-panel" className="relative rounded-xl p-2 text-slate-600 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-sky-600" onClick={()=>{setOpen(v=>!v);if(!open)setRefresh(v=>v+1);}}><Bell className="h-5 w-5"/>{!demoMode&&total>0&&<span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-rose-700 px-1 text-center text-[10px] font-bold leading-4 text-white">{total>99?'99+':total}</span>}</button>
  {open&&<section id="admin-notification-panel" aria-label="Admin notifications" className="absolute right-3 top-full z-50 mt-2 w-[min(340px,calc(100vw-24px))] sm:right-0 max-h-[75vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
   <div className="flex items-center justify-between gap-2"><div><h2 className="text-sm font-extrabold text-slate-900">Notifications</h2><p className="text-[11px] text-slate-500">प्रशासनिक सूचनाएँ</p></div><div className="flex gap-1"><button aria-label="Refresh notifications" type="button" disabled={busy||demoMode} onClick={()=>setRefresh(v=>v+1)} className="rounded-lg p-2 hover:bg-slate-100 disabled:opacity-50"><RefreshCw className={'h-4 w-4 '+(busy?'animate-spin':'')}/></button><button aria-label="Close notifications" type="button" onClick={()=>{setOpen(false);trigger.current?.focus();}} className="rounded-lg p-2 hover:bg-slate-100"><X className="h-4 w-4"/></button></div></div>
   {demoMode?<p className="mt-3 text-xs text-slate-600">Design demo · no live notifications.</p>:<><p role="status" className="my-2 text-xs text-slate-600">{busy?'Checking…':incomplete?'Some counts unavailable':total===0?'No pending tickets or approvals':total+' pending items require attention'}</p>{rows.map(({title,description,count,target,Icon})=><button key={title} type="button" onClick={()=>{setOpen(false);onNavigate(target);}} className="mb-1 flex w-full items-center gap-3 rounded-xl border border-slate-100 p-3 text-left hover:bg-slate-50"><Icon className="h-4 w-4 shrink-0 text-sky-800"/><span className="min-w-0 flex-1"><strong className="block text-xs text-slate-800">{title}</strong><span className="block text-[10px] text-slate-500">{description}</span></span><span className="text-xs font-bold text-slate-800">{count===null?'—':count}</span></button>)}<p className="mt-2 text-[10px] text-slate-500">Badge counts unresolved tickets + pending approvals, not unread messages. Updates every minute while visible.{checked?' Last checked: '+checked:''}</p></>}
  </section>}
 </div>;
}
