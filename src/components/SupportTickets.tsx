import {downloadPrivateFile} from '../services/driveFiles';
import React,{useEffect,useState} from 'react';
import {Headphones,Paperclip,Send} from 'lucide-react';
import {requireSupabase} from '../lib/supabase';
import {useAuth} from '../context/AuthContext';

type Ticket={id:string;category:string;subject:string;message:string;status:string;priority:string;reply:string;created_at:string;updated_at:string};
const fields='id,category,subject,message,status,priority,reply,created_at,updated_at';
const categories=['academic','exam','account','technical','other'];
const statuses=['open','in_progress','resolved'];
const priorities=['normal','high','urgent'];
const input='w-full min-w-0 rounded-lg border border-slate-300 p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500';
const btn='rounded-lg bg-violet-800 hover:bg-violet-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50';
const panel='rounded-2xl border border-violet-200 bg-white p-4 space-y-3';
const label=(value:string)=>value.replaceAll('_',' ');

function TicketScreenshots({ticket,admin}:{ticket:Ticket;admin:boolean}){
 const [files,setFiles]=useState<string[]>([]);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [preview,setPreview]=useState('');
 const [version,setVersion]=useState(0);
 useEffect(()=>{let active=true;void(async()=>{try{const r=await requireSupabase().storage.from('support-screenshots').list(ticket.id,{limit:100});if(r.error)throw r.error;if(active)setFiles((r.data??[]).filter(f=>f.id).map(f=>f.name));}catch{if(active)setError('Attachments unavailable.');}})();return()=>{active=false;};},[ticket.id,version]);
 useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview);},[preview]);
 async function validImage(file:Blob,ext:string){const b=new Uint8Array(await file.slice(0,12).arrayBuffer());return ext==='png'?b.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v):ext==='jpg'?b[0]===255&&b[1]===216&&b[2]===255:ext==='webp'&&b.length>=12&&String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP';}
 async function upload(file:File){if(busy)return;const ext=({'image/png':'png','image/jpeg':'jpg','image/webp':'webp'} as Record<string,string>)[file.type];if(!ext||file.size>2097152||!file.size){setError('Choose PNG, JPG or WebP up to 2 MB.');return;}setBusy(true);setError('');try{if(!await validImage(file,ext)){setError('Invalid image content. Choose a genuine screenshot.');return;}const r=await requireSupabase().storage.from('support-screenshots').upload(ticket.id+'/'+crypto.randomUUID()+'.'+ext,file,{contentType:file.type,upsert:false});if(r.error)throw r.error;setVersion(v=>v+1);}catch{setError('Upload not confirmed.');}finally{setBusy(false);}}
 async function view(name:string){if(busy)return;setBusy(true);setError('');try{const r=await downloadPrivateFile('support-screenshots',ticket.id+'/'+name,name.endsWith('.jpg')?'image/jpeg':name.endsWith('.webp')?'image/webp':'image/png');if(r.error||!r.data)throw Error('Unavailable');const ext=name.split('.').pop()??'';if(!await validImage(r.data,ext))throw Error('Invalid image');setPreview(URL.createObjectURL(r.data));}catch{setError('Preview unavailable.');}finally{setBusy(false);}}
 return <section className="space-y-2 rounded-lg border border-violet-200 p-3"><strong className="flex items-center gap-2 text-sm text-violet-900"><Paperclip className="h-4 w-4"/> Private screenshots</strong><p className="text-xs text-slate-600">Do not upload passwords, OTPs or personal documents. PNG/JPG/WebP · 2 MB maximum.</p>{(admin||ticket.status!=='resolved')&&<label className="block text-xs">Attach screenshot<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void upload(f);}}/></label>}{busy&&<p role="status" className="text-xs">Processing attachment…</p>}{error&&<p role="alert" className="text-xs text-rose-700">{error}</p>}{files.map((f,i)=><button key={f} type="button" disabled={busy} className="mr-2 text-xs underline text-violet-800" onClick={()=>void view(f)}>Screenshot {i+1}</button>)}{preview&&<div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-3 bg-slate-950/95 p-4" role="dialog" aria-modal="true" aria-label="Screenshot preview" onKeyDown={e=>{if(e.key==="Escape")setPreview("");}}><button autoFocus type="button" className={btn} onClick={()=>setPreview("")}>Close preview ×</button><img src={preview} alt="Private ticket screenshot" className="max-h-[80vh] max-w-full object-contain"/></div>}</section>;
}
function TicketConversation({ticket,admin,userId}:{ticket:Ticket;admin:boolean;userId:string}){
 const [limit,setLimit]=useState(50);
 const [rows,setRows]=useState<{id:string;sender_id:string;body:string;created_at:string}[]>([]);
 const [body,setBody]=useState('');
 const [busy,setBusy]=useState(false);
 const [ready,setReady]=useState(false);
 const [error,setError]=useState('');
 const [version,setVersion]=useState(0);
 useEffect(()=>{let active=true;setReady(false);setError('');
 void(async()=>{try{const r=await requireSupabase().from('support_ticket_messages').select('id,sender_id,body,created_at').eq('ticket_id',ticket.id).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(limit);if(r.error)throw r.error;if(active){setRows((r.data??[]).reverse());setReady(true);const ids=(r.data??[]).filter(m=>m.sender_id!==userId).map(m=>({message_id:m.id}));if(ids.length){const receipt=await requireSupabase().from('support_ticket_message_reads').upsert(ids,{onConflict:'message_id,reader_id',ignoreDuplicates:true});if(active&&receipt.error)setError('Messages loaded, but read status could not be saved.');else if(active)window.dispatchEvent(new Event('ksol-support-read'));}}}catch{if(active)setError('Conversation unavailable. Refresh to retry.');}})();
 return()=>{active=false;};},[ticket.id,version,limit,userId]);
 async function send(){if(busy||!ready||!body.trim()||(!admin&&ticket.status==='resolved'))return;setBusy(true);setError('');
 try{const r=await requireSupabase().from('support_ticket_messages').insert({ticket_id:ticket.id,body:body.trim()}).select('id').single();if(r.error||!r.data)throw Error('Not confirmed');setBody('');setVersion(v=>v+1);}catch{setError('Message not confirmed. Refresh before retrying.');}finally{setBusy(false);}}
 return <div className="space-y-2 rounded-lg border border-violet-200 p-3"><TicketScreenshots key={ticket.id} ticket={ticket} admin={admin}/><div className="flex items-center justify-between"><strong className="text-sm text-violet-900">Conversation</strong><button type="button" className="text-xs text-violet-800 underline" disabled={busy} onClick={()=>setVersion(v=>v+1)}>Refresh</button></div>{error&&<p role="alert" className="text-xs text-rose-700">{error}</p>}{!ready&&!error&&<p role="status" className="text-xs">Loading conversation…</p>}{ready&&<><p className="text-xs text-slate-500">Recent messages · Do not share passwords or private documents.</p>{rows.length===limit&&<button type="button" className="text-xs font-semibold text-violet-800 underline" onClick={()=>setLimit(n=>n+50)}>Load older messages</button>}<div className="max-h-[45vh] space-y-3 overflow-auto rounded-xl bg-slate-50 p-3">{rows.map(m=><div key={m.id} className={'rounded-lg p-2 text-sm '+(m.sender_id===userId?'ml-8 bg-violet-100 border border-violet-200':'mr-8 bg-white border border-slate-200')}><p className="text-xs font-semibold">{m.sender_id===userId?'You':admin?'Participant':'Support'} · {new Date(m.created_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</p><p className="whitespace-pre-wrap break-words">{m.body}</p></div>)}{!rows.length&&<p className="text-xs text-slate-500">No follow-up messages yet.</p>}</div>{(admin||ticket.status!=='resolved')&&<><textarea aria-label="Follow-up message" placeholder="Write your message…" className={input} maxLength={2000} rows={2} value={body} onChange={e=>setBody(e.target.value)}/><button type="button" className={btn+" inline-flex items-center gap-2"} disabled={busy||!body.trim()} onClick={()=>void send()}><Send className="h-4 w-4"/> Send message</button></>}</>}</div>;
}
function TicketWorkspace({admin}:{admin:boolean}){
 const {user}=useAuth();
 const [thread,setThread]=useState<string|null>(null);
 const [tickets,setTickets]=useState<Ticket[]>([]);
 const [ticketLimit,setTicketLimit]=useState(100);
 const [ready,setReady]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const [filter,setFilter]=useState('all');
 const [query,setQuery]=useState('');
 const [priorityFilter,setPriorityFilter]=useState('all');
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
    const result=await requireSupabase().from('support_tickets').select(fields).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(ticketLimit);
    if(result.error)throw result.error;
    if(!cancelled){setTickets(result.data??[]);setReady(true);}
   }catch{if(!cancelled)setError('Ticket service unavailable or not activated. Email support remains available.');}
   finally{if(!cancelled)setBusy(false);}
  })();
  return()=>{cancelled=true;};
 },[refresh,ticketLimit]);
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
 const reopen=async(t:Ticket)=>{
 if(busy||!ready||admin||t.status!=='resolved'||!window.confirm('Reopen this ticket?'))return;
 setBusy(true);setError('');setNotice('');
 try{const result=await requireSupabase().rpc('support_reopen_ticket',{p_ticket_id:t.id});if(result.error||result.data!==true)throw Error('Not confirmed');setNotice('Ticket reopened. You can send a follow-up message.');setFilter('all');setRefresh(x=>x+1);}
 catch{setError('Reopen not confirmed. Refresh and try again.');}finally{setBusy(false);}
 };
 const visible=tickets.filter(t=>(filter==='all'||t.status===filter)&&(!admin||((priorityFilter==='all'||t.priority===priorityFilter)&&[t.id,t.subject,t.category,t.message].join(' ').toLowerCase().includes(query.trim().toLowerCase()))));
 return <section className={admin?'min-w-0 space-y-3 rounded-xl border border-violet-200 bg-white p-3':panel} aria-label={admin?'Help desk ticket management':'My support tickets'}>
  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-gradient-to-r from-violet-950 to-violet-700 p-3 text-white"><div className="flex items-center gap-3"><Headphones className="h-7 w-7 shrink-0"/><div><h3 className="font-bold">{admin?'KSOL Support Operations Center':'Smart Support Center'}</h3><p className="text-xs text-violet-100">Krishan Sir Online Learning</p></div></div><button className={btn} disabled={busy} onClick={()=>{setNotice('');setRefresh(x=>x+1);}}>Refresh</button></div>
  {busy&&<p role="status" className="text-sm">Loading or saving…</p>}
  {error&&<p role="alert" className="text-sm text-rose-700">{error}</p>}
  {notice&&<p role="status" className="break-all text-sm text-emerald-700">{notice}</p>}
  {ready&&<>
   {!admin&&<div className="grid grid-cols-3 gap-2">{[["Loaded",tickets.length],["Active",tickets.filter(t=>t.status!=="resolved").length],["Resolved",tickets.filter(t=>t.status==="resolved").length]].map(([name,count])=><div key={name} className="rounded-xl border border-violet-100 bg-violet-50 p-3 text-center"><p className="text-xl font-extrabold text-violet-900">{count}</p><p className="text-xs text-slate-600">{name}</p></div>)}</div>}
   {!admin&&<form onSubmit={submit} className="space-y-2"><p className="text-xs text-slate-600">Your request and the latest reply are stored with your account and visible to authorized support administrators. Do not include passwords, OTPs, home addresses or private documents. For children, ask a parent or guardian to assist.</p><label className="block text-xs font-semibold">Category<select className={input} value={category} onChange={e=>setCategory(e.target.value)}>{categories.map(x=><option key={x}>{x}</option>)}</select></label><label className="block text-xs font-semibold">Subject<input className={input} required minLength={3} maxLength={120} value={subject} onChange={e=>setSubject(e.target.value)}/></label><label className="block text-xs font-semibold">Message<textarea className={input} required minLength={5} maxLength={2000} rows={3} value={message} onChange={e=>setMessage(e.target.value)}/></label><button className={btn} disabled={busy}>Submit ticket</button></form>}
   {admin&&<><div className="grid grid-cols-2 gap-2 rounded-xl bg-violet-900 p-2 lg:grid-cols-4">{[['Loaded',tickets.length],...statuses.map(x=>[label(x),tickets.filter(t=>t.status===x).length])].map(([name,count])=><div key={name} className="px-2 py-1.5"><p className="text-[10px] uppercase text-violet-100">{name}</p><p className="text-xl font-bold text-white">{count}</p></div>)}</div><div className="flex flex-wrap gap-1 bg-violet-50 p-2"><input className={input+' max-w-xs'} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search tickets…" aria-label="Search tickets"/><select className={input+' max-w-[150px]'} value={filter} onChange={e=>setFilter(e.target.value)} aria-label="Filter ticket status">{['all',...statuses].map(x=><option value={x} key={x}>{label(x)}</option>)}</select><select className={input+' max-w-[150px]'} value={priorityFilter} onChange={e=>setPriorityFilter(e.target.value)} aria-label="Filter ticket priority">{['all',...priorities].map(x=><option value={x} key={x}>{label(x)}</option>)}</select></div><p className="text-[10px] text-slate-500">{visible.length} matching / {tickets.length} loaded · Latest accessible records</p><div className="max-h-[48vh] overflow-auto border border-violet-200"><table className="w-full min-w-[460px] text-left text-xs"><thead><tr className="bg-violet-900 text-white">{['Subject','Category','Status / Priority','Received','Action'].map(x=><th key={x} className="px-2 py-1.5">{x}</th>)}</tr></thead><tbody className="divide-y divide-violet-100">{visible.map(t=><tr key={t.id} className={selected?.id===t.id?'bg-violet-100':'even:bg-violet-50/50'}><td className="max-w-[230px] break-words px-2 font-bold text-violet-950">{t.subject}</td><td className="px-2">{t.category}</td><td className="px-2">{label(t.status)} · {t.priority}</td><td className="px-2">{new Date(t.created_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</td><td className="px-2"><button type="button" className="border border-violet-200 px-2 py-1 font-bold text-violet-900" disabled={busy} onClick={()=>{if(selected&&selected.id!==t.id&&!window.confirm('Switch ticket? Unsaved changes will be discarded.'))return;setSelected({...t});}}>Manage ›</button></td></tr>)}</tbody></table>{!visible.length&&<p className="p-3 text-xs text-slate-500">No matching tickets.</p>}</div></>}
   {!admin&&<> <label className="block text-xs font-semibold">Filter my tickets<select className={input} value={filter} onChange={e=>setFilter(e.target.value)}>{['all',...statuses].map(x=><option key={x} value={x}>{label(x)}</option>)}</select></label> <p className="text-xs text-slate-500">Latest {tickets.length} accessible tickets.</p>
   {visible.map(t=><article key={t.id} className="rounded-xl border border-violet-100 bg-white p-3 space-y-2 shadow-sm"><div className="flex flex-wrap justify-between gap-2"><strong className="break-words text-sm">{t.subject}</strong><span className={"rounded-full px-2 py-1 text-xs font-semibold "+(t.status==="resolved"?"bg-emerald-100 text-emerald-800":t.status==="in_progress"?"bg-amber-100 text-amber-800":"bg-violet-100 text-violet-800")}>{label(t.status)} · {t.priority}</span></div><p className="text-xs text-slate-500">{t.category} · {new Date(t.created_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</p><p className="break-all text-xs text-violet-800">Reference: {t.id}</p><p className="whitespace-pre-wrap break-words text-sm">{t.message}</p>{t.reply&&<p className="whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-2 text-sm"><strong>Latest reply: </strong>{t.reply}</p>}<button type="button" className={btn} onClick={()=>setThread(thread===t.id?null:t.id)}>{thread===t.id?'Close conversation':'Open conversation'}</button>{t.status==='resolved'&&<button type="button" className="ml-2 rounded-lg border border-orange-300 px-3 py-2 text-sm font-semibold text-orange-900" disabled={busy} onClick={()=>void reopen(t)}>Reopen ticket</button>}{thread===t.id&&user&&<TicketConversation key={t.id} ticket={t} admin={false} userId={user.id}/>}</article>)}
   {visible.length===0&&<p className="text-sm text-slate-600">No matching tickets.</p>}
</>}
   {tickets.length===ticketLimit&&ticketLimit<1000&&<button type="button" className={btn} disabled={busy} onClick={()=>{if(selected&&!window.confirm('Load more tickets? Unsaved changes will be discarded.'))return;setTicketLimit(n=>n+100);}}>Load older tickets</button>}
   {admin&&selected&&user&&<TicketConversation key={selected.id} ticket={tickets.find(t=>t.id===selected.id)??selected} admin={true} userId={user.id}/>}
   {admin&&selected&&<form onSubmit={save} className="space-y-2 border border-violet-200 p-2"><h4 className="-mx-2 -mt-2 bg-violet-900 px-2 py-2 text-xs font-bold text-white">Manage: {selected.subject}</h4><p className="whitespace-pre-wrap break-words bg-violet-50 p-2 text-xs">{selected.message}</p><label className="block text-xs font-semibold">Status<select className={input} value={selected.status} onChange={e=>setSelected({...selected,status:e.target.value})}>{statuses.map(x=><option key={x} value={x}>{label(x)}</option>)}</select></label><label className="block text-xs font-semibold">Priority<select className={input} value={selected.priority} onChange={e=>setSelected({...selected,priority:e.target.value})}>{priorities.map(x=><option key={x}>{x}</option>)}</select></label><label className="block text-xs font-semibold">Latest reply visible to requester<textarea rows={3} maxLength={2000} className={input} value={selected.reply} onChange={e=>setSelected({...selected,reply:e.target.value})}/></label><div className="flex gap-2"><button className={btn} disabled={busy}>Save ticket</button><button type="button" className="px-3 text-sm" onClick={()=>setSelected(null)}>Cancel</button></div></form>}
  </>}
 </section>;
}
export function SupportTickets({admin=false}:{admin?:boolean}){
 const {user,isAdmin,loading,adminLoading}=useAuth();
 if(loading||(admin&&adminLoading))return null;
 if(!user||admin&&!isAdmin)return <p className="text-sm text-slate-600">Sign in to access support tickets. Email support is available without signing in.</p>;
 return <TicketWorkspace key={user.id+String(admin)} admin={admin}/>;
}
