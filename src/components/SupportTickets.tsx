import React,{useEffect,useState} from 'react';
import {requireSupabase} from '../lib/supabase';
import {useAuth} from '../context/AuthContext';

type Ticket={id:string;category:string;subject:string;message:string;status:string;priority:string;reply:string;created_at:string;updated_at:string};
const fields='id,category,subject,message,status,priority,reply,created_at,updated_at';
const categories=['academic','exam','account','technical','other'];
const statuses=['open','in_progress','resolved'];
const priorities=['normal','high','urgent'];
const input='w-full rounded-lg border border-slate-300 p-2 text-sm';
const btn='rounded-lg bg-sky-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50';
const panel='rounded-2xl border border-slate-200 bg-white p-4 space-y-3';
const label=(value:string)=>value.replaceAll('_',' ');

function TicketWorkspace({admin}:{admin:boolean}){
 const [tickets,setTickets]=useState<Ticket[]>([]);
 const [ready,setReady]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const [filter,setFilter]=useState('all');
 const [category,setCategory]=useState('academic');
 const [subject,setSubject]=useState('');
 const [message,setMessage]=useState('');
 const [selected,setSelected]=useState<Ticket|null>(null);
 const [refresh,setRefresh]=useState(0);
 useEffect(()=>{
  let cancelled=false;
  setBusy(true);setError('');setReady(false);setTickets([]);setSelected(null);
  void(async()=>{
   try{
    const result=await requireSupabase().from('support_tickets').select(fields).order('created_at',{ascending:false}).limit(100);
    if(result.error)throw result.error;
    if(!cancelled){setTickets(result.data??[]);setReady(true);}
   }catch{if(!cancelled)setError('Ticket service unavailable or not activated. Email support remains available.');}
   finally{if(!cancelled)setBusy(false);}
  })();
  return()=>{cancelled=true;};
 },[refresh]);
 const submit=async(e:React.FormEvent)=>{
  e.preventDefault();if(busy||!ready)return;
  setBusy(true);setError('');setNotice('');
  try{
   const result=await requireSupabase().from('support_tickets').insert({category,subject:subject.trim(),message:message.trim()}).select(fields).single();
   if(result.error||!result.data)throw Error('Ticket not confirmed');
   setSubject('');setMessage('');setNotice('Ticket saved. Reference: '+result.data.id);setRefresh(x=>x+1);
  }catch{setError('Ticket not confirmed. Try again or use email support.');}
  finally{setBusy(false);}
 };
 const save=async(e:React.FormEvent)=>{
  e.preventDefault();if(!selected||!admin||busy||!ready)return;
  setBusy(true);setError('');setNotice('');
  try{
   const result=await requireSupabase().from('support_tickets').update({status:selected.status,priority:selected.priority,reply:selected.reply.trim()}).eq('id',selected.id).eq('updated_at',selected.updated_at).select(fields).single();
   if(result.error||!result.data)throw Error('Update not confirmed');
   setNotice('Ticket updated.');setRefresh(x=>x+1);
  }catch{setError('Update not confirmed. Refresh to check whether the ticket has changed.');}
  finally{setBusy(false);}
 };
 return <section className={panel} aria-label={admin?'Help desk ticket management':'My support tickets'}>
  <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold text-slate-900">{admin?'Support Ticket Inbox':'My Support Tickets'}</h3><button className={btn} disabled={busy} onClick={()=>{setNotice('');setRefresh(x=>x+1);}}>Refresh</button></div>
  {busy&&<p role="status" className="text-sm">Loading or saving…</p>}
  {error&&<p role="alert" className="text-sm text-rose-700">{error}</p>}
  {notice&&<p role="status" className="break-all text-sm text-emerald-700">{notice}</p>}
  {ready&&<>
   {!admin&&<form onSubmit={submit} className="space-y-2"><p className="text-xs text-slate-600">Your request and the latest reply are stored with your account and visible to authorized support administrators. Do not include passwords, OTPs, home addresses or private documents. For children, ask a parent or guardian to assist.</p><label className="block text-xs font-semibold">Category<select className={input} value={category} onChange={e=>setCategory(e.target.value)}>{categories.map(x=><option key={x}>{x}</option>)}</select></label><label className="block text-xs font-semibold">Subject<input className={input} required minLength={3} maxLength={120} value={subject} onChange={e=>setSubject(e.target.value)}/></label><label className="block text-xs font-semibold">Message<textarea className={input} required minLength={5} maxLength={2000} rows={3} value={message} onChange={e=>setMessage(e.target.value)}/></label><button className={btn} disabled={busy}>Submit ticket</button></form>}
   {admin&&<label className="block text-xs font-semibold">Filter latest 100 tickets<select className={input} value={filter} onChange={e=>setFilter(e.target.value)}>{['all',...statuses].map(x=><option value={x} key={x}>{label(x)}</option>)}</select></label>}
   <p className="text-xs text-slate-500">Latest {tickets.length} accessible tickets (maximum 100).</p>
   {tickets.filter(t=>filter==='all'||t.status===filter).map(t=><article key={t.id} className="rounded-lg border border-slate-200 p-3 space-y-2"><div className="flex flex-wrap justify-between gap-2"><strong className="break-words text-sm">{t.subject}</strong><span className="text-xs font-semibold">{label(t.status)} · {t.priority}</span></div><p className="text-xs text-slate-500">{t.category} · {new Date(t.created_at).toLocaleString()}</p><p className="whitespace-pre-wrap break-words text-sm">{t.message}</p>{t.reply&&<p className="whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-2 text-sm"><strong>Latest reply: </strong>{t.reply}</p>}{admin&&<button className={btn} disabled={busy} onClick={()=>setSelected({...t})}>Manage ticket</button>}</article>)}
   {tickets.filter(t=>filter==='all'||t.status===filter).length===0&&<p className="text-sm text-slate-600">No matching tickets.</p>}
   {admin&&selected&&<form onSubmit={save} className="space-y-2 rounded-lg border border-sky-200 p-3"><h4 className="font-bold">Manage: {selected.subject}</h4><label className="block text-xs font-semibold">Status<select className={input} value={selected.status} onChange={e=>setSelected({...selected,status:e.target.value})}>{statuses.map(x=><option key={x} value={x}>{label(x)}</option>)}</select></label><label className="block text-xs font-semibold">Priority<select className={input} value={selected.priority} onChange={e=>setSelected({...selected,priority:e.target.value})}>{priorities.map(x=><option key={x}>{x}</option>)}</select></label><label className="block text-xs font-semibold">Latest reply visible to requester<textarea rows={3} maxLength={2000} className={input} value={selected.reply} onChange={e=>setSelected({...selected,reply:e.target.value})}/></label><div className="flex gap-2"><button className={btn} disabled={busy}>Save ticket</button><button type="button" className="px-3 text-sm" onClick={()=>setSelected(null)}>Cancel</button></div></form>}
  </>}
 </section>;
}
export function SupportTickets({admin=false}:{admin?:boolean}){
 const {user,isAdmin,loading,adminLoading}=useAuth();
 if(loading||(admin&&adminLoading))return null;
 if(!user||admin&&!isAdmin)return <p className="text-sm text-slate-600">Sign in to access support tickets. Email support is available without signing in.</p>;
 return <TicketWorkspace key={user.id+String(admin)} admin={admin}/>;
}
