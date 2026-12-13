import React,{useEffect,useRef,useState} from 'react';
import {Bell,Headphones,Users,Megaphone,RefreshCw,X,MailWarning} from 'lucide-react';
import {requireSupabase} from '../lib/supabase';
type Target='helpdesk'|'students'|'communication'|'notifications';
type Counts={newSupport:number|null;tickets:number|null;pending:number|null;recent:number|null;drafts:number|null;newStudents:number|null;newNotices:number|null;newNotifications:number|null;otpFailures:number|null};
const empty:Counts={newSupport:null,tickets:null,pending:null,recent:null,drafts:null,newStudents:null,newNotices:null,newNotifications:null,otpFailures:null};
const readSeen=(id?:string)=>{try{const raw=id?localStorage.getItem('ksol-admin-bell-seen:'+id):null;if(raw&&Number.isFinite(Date.parse(raw))&&Date.parse(raw)<=Date.now())return raw;}catch{}return new Date(Date.now()-86400000).toISOString();};
export function AdminNotificationBell({demoMode,userId,onNavigate}:{demoMode:boolean;userId?:string;onNavigate:(target:Target)=>void}){
 const [open,setOpen]=useState(false);
 const [counts,setCounts]=useState<Counts>(empty);
 const [busy,setBusy]=useState(false);
 const [checked,setChecked]=useState('');
 const [refresh,setRefresh]=useState(0);
 const [seenAt,setSeenAt]=useState(()=>readSeen(userId));
 const [snapshotAt,setSnapshotAt]=useState('');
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
    const until=new Date().toISOString();
    const queries=[
     db.from('support_tickets').select('id',{count:'exact',head:true}).in('status',['open','in_progress']).abortSignal(signal),
     db.from('student_profiles').select('user_id',{count:'exact',head:true}).eq('approval_status','pending').neq('account_status','deleted').abortSignal(signal),
     db.from('student_profiles').select('user_id',{count:'exact',head:true}).gte('created_at',since).neq('account_status','deleted').abortSignal(signal),
     db.from('site_notices').select('id',{count:'exact',head:true}).eq('is_published',false).abortSignal(signal),
     db.from('student_profiles').select('user_id',{count:'exact',head:true}).gt('created_at',seenAt).lte('created_at',until).neq('account_status','deleted').abortSignal(signal),
     db.from('site_notices').select('id',{count:'exact',head:true}).eq('is_published',true).gt('published_at',seenAt).lte('published_at',until).abortSignal(signal),
     db.from('student_notifications').select('id',{count:'exact',head:true}).gt('created_at',seenAt).lte('created_at',until).abortSignal(signal),
     db.from('support_ticket_messages').select('id,support_ticket_message_reads(message_id)',{count:'exact',head:true}).neq('sender_id',userId).is('support_ticket_message_reads',null).abortSignal(signal),
    ];
    const [results,mail]=await Promise.all([Promise.allSettled(queries.map(q=>Promise.resolve(q))),Promise.resolve(db.rpc('ksol_mail_control',{p:null}).abortSignal(signal)).catch(()=>null)]);
    const otpFailures=mail&&!mail.error&&Number.isInteger(mail.data?.failed)&&mail.data.failed>=0?Number(mail.data.failed):null;
    const count=(i:number)=>{const result=results[i];return result.status==='fulfilled'&&!result.value.error?result.value.count??null:null;};
    if(active){setCounts({tickets:count(0),pending:count(1),recent:count(2),drafts:count(3),newStudents:count(4),newNotices:count(5),newNotifications:count(6),newSupport:count(7),otpFailures});setSnapshotAt(until);setChecked(new Date().toLocaleTimeString());}
   }catch{if(active)setCounts(empty);}
   finally{window.clearTimeout(timeout);running=false;if(active)setBusy(false);}
  };
  // Optional badge metrics must not compete with the initial dashboard load.
  const startup=window.setTimeout(()=>void load(),refresh>0?0:2000);
  const timer=window.setInterval(()=>void load(),60000);
  const resume=()=>{if(document.visibilityState==='visible')void load();};
  document.addEventListener('visibilitychange',resume);window.addEventListener('ksol-support-read',resume);
  return()=>{active=false;controller?.abort();window.clearTimeout(startup);window.clearInterval(timer);document.removeEventListener('visibilitychange',resume);window.removeEventListener('ksol-support-read',resume);};
 },[demoMode,userId,refresh,seenAt]);
 const pendingTotal=(counts.tickets??0)+(counts.pending??0);
 const total=(counts.newStudents??0)+(counts.newNotices??0)+(counts.newNotifications??0)+(counts.newSupport??0);
 const incomplete=[counts.newStudents,counts.newNotices,counts.newNotifications,counts.newSupport].some(n=>n===null);
 const healthFailures=counts.otpFailures??0;
 const badgeTotal=total+healthFailures;
 const markSeen=()=>{if(!userId||!snapshotAt||incomplete||busy||demoMode)return;try{localStorage.setItem('ksol-admin-bell-seen:'+userId,snapshotAt);}catch{}setSeenAt(snapshotAt);setCounts(c=>({...c,newStudents:0,newNotices:0,newNotifications:0}));};
 const rows=[
  {title:'OTP delivery failures',description:'Rolling 24 hours · Student Management → Email OTP; historical failures may remain after recovery',count:counts.otpFailures,target:'students' as const,Icon:MailWarning},
  {title:'Unread support messages',description:'Open conversations to mark messages read',count:counts.newSupport,target:'helpdesk' as const,Icon:Headphones},
  {title:'New student registrations',description:'Since last marked seen',count:counts.newStudents,target:'students' as const,Icon:Users},
  {title:'New published announcements',description:'Since last marked seen',count:counts.newNotices,target:'communication' as const,Icon:Megaphone},
  {title:'New student notification records',description:'Manual + automatic · since last marked seen',count:counts.newNotifications,target:'notifications' as const,Icon:Bell},
  {title:'Unresolved support tickets',description:'Open and in-progress Help Desk requests',count:counts.tickets,target:'helpdesk' as const,Icon:Headphones},
  {title:'Pending student approvals',description:'Accounts awaiting approval',count:counts.pending,target:'students' as const,Icon:Users},
  {title:'New registrations',description:'Last 24 hours',count:counts.recent,target:'students' as const,Icon:Users},
  {title:'Unpublished notices',description:'Communication drafts',count:counts.drafts,target:'communication' as const,Icon:Megaphone},
 ];
 return <div ref={root} className="shrink-0 sm:relative">
  <button ref={trigger} type="button" aria-label={badgeTotal>0?'Notifications: '+total+' new updates and '+healthFailures+' OTP failures in 24h'+(incomplete?' (partial count)':''):'Notifications'} aria-expanded={open} aria-controls="admin-notification-panel" className="relative rounded-xl p-2 text-slate-600 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-sky-600" onClick={()=>{setOpen(v=>!v);if(!open)setRefresh(v=>v+1);}}><Bell className="h-5 w-5"/>{!demoMode&&badgeTotal>0&&<span className="absolute -right-1 -top-1 flex h-[19px] min-w-[19px] items-center justify-center rounded-full border-2 border-white bg-red-600 px-0.5 text-[10px] font-extrabold leading-none text-white shadow-sm">{badgeTotal>99?'99+':badgeTotal}</span>}</button>
  {open&&<section id="admin-notification-panel" aria-label="Admin notifications" className="absolute right-3 top-full z-50 mt-2 w-[min(340px,calc(100vw-24px))] sm:right-0 max-h-[75vh] overflow-y-auto border border-blue-200 bg-white p-2 shadow-xl">
   <div className="flex items-center justify-between gap-2"><div><h2 className="text-sm font-extrabold text-slate-900">Notifications</h2><p className="text-[11px] text-slate-500">प्रशासनिक सूचनाएँ</p></div><div className="flex gap-1"><button aria-label="Refresh notifications" type="button" disabled={busy||demoMode} onClick={()=>setRefresh(v=>v+1)} className="rounded-lg p-2 hover:bg-slate-100 disabled:opacity-50"><RefreshCw className={'h-4 w-4 '+(busy?'animate-spin':'')}/></button><button aria-label="Close notifications" type="button" onClick={()=>{setOpen(false);trigger.current?.focus();}} className="rounded-lg p-2 hover:bg-slate-100"><X className="h-4 w-4"/></button></div></div>
   {demoMode?<p className="mt-3 text-xs text-slate-600">Design demo · no live notifications.</p>:<><p role="status" className="my-2 text-xs text-slate-600">{busy?'Checking…':incomplete?'Some update counts unavailable · '+total+' known':total===0?'No new updates':total+' new updates'}</p><div className="mb-1 flex items-center justify-between border-y border-blue-200 bg-blue-50 px-2 py-1 text-[11px]"><span>{pendingTotal} known pending tickets / approvals</span><button type="button" disabled={busy||incomplete||total-(counts.newSupport??0)===0} onClick={markSeen} className="font-bold text-blue-800 disabled:opacity-40">Mark other updates seen</button></div>{rows.map(({title,description,count,target,Icon})=><button key={title} type="button" onClick={()=>{setOpen(false);onNavigate(target);}} className="flex w-full items-center gap-2 border-b border-blue-100 px-2 py-1.5 text-left hover:bg-blue-50"><Icon className={'h-4 w-4 shrink-0 '+(title==='OTP delivery failures'&&(count??0)>0?'text-rose-700':'text-sky-800')}/><span className="min-w-0 flex-1"><strong className="block text-xs text-slate-800">{title}</strong><span className="block text-[10px] text-slate-500">{description}</span></span><span className="text-xs font-bold text-slate-800">{count===null?'—':count}</span></button>)}<p className="mt-2 text-[10px] text-slate-500">Badge includes unread support messages, new registration, announcement and notification records since marked seen (initially 24h), plus OTP failures in the rolling 24-hour window. OTP failures remain visible until they age out; they do not prove a current outage. Categories may refer to the same publication. Seen state is per admin in this browser, not student read status. Updates every minute while visible.{checked?' Last checked: '+checked:''}</p></>}
  </section>}
 </div>;
}
